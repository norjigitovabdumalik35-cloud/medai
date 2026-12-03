import { GEMINI_API_BASE, getApiKey, getConfiguredModel, getApiTimeoutMs, normalizeLang } from './config.js';
import { reserveApiUsage, recordApiUsage } from './usageMonitor.js';

const labels = {
  en: ['AI service configuration is unavailable.', 'AI service could not be reached.', 'AI response timed out.', 'AI service returned no answer.', 'The daily AI request budget has been reached.', 'The request was cancelled.', 'Gemini rejected the request'],
  uz: ['AI xizmatining server sozlamalari mavjud emas.', 'AI xizmatiga ulanib bo‘lmadi.', 'AI javobi uchun vaqt tugadi.', 'AI javob qaytarmadi.', 'Kunlik AI so‘rovlar limiti tugadi.', 'So‘rov bekor qilindi.', 'Gemini so‘rovni rad etdi'],
  ru: ['Конфигурация сервиса ИИ недоступна.', 'Не удалось подключиться к сервису ИИ.', 'Время ожидания ответа истекло.', 'Сервис ИИ не вернул ответ.', 'Дневной лимит запросов исчерпан.', 'Запрос отменён.', 'Gemini отклонил запрос']
};
function problem(status, code, message) {
  return Object.assign(new Error(message), {status, code, publicMessage: message});
}
export function extractTextFromGeminiPayload(data) {
  return (data?.candidates?.[0]?.content?.parts || []).filter(p => typeof p.text === 'string' && !p.thought).map(p => p.text).join('');
}
// Google sends one SSE data event for each response part. Network chunks can
// split a UTF‑8 character, a line ending, or any part of a JSON event.
export async function* geminiEvents(body, signal) {
  const decoder = new TextDecoder();
  let partialLine = '';
  let dataLines = [];
  let eventSize = 0;
  function readLine(line) {
    if (!line) {
      const raw = dataLines.join('\n');
      dataLines = [];
      eventSize = 0;
      if (!raw || raw === '[DONE]') return null;
      try {
        return JSON.parse(raw);
      } catch {
        throw problem(502, 'UPSTREAM_FORMAT', 'AI service returned an invalid stream event.');
      }
    }
    if (line.startsWith('data:')) {
      const data = line.slice(5).replace(/^ /, '');
      eventSize += data.length;
      if (eventSize > 262144) throw problem(502, 'UPSTREAM_SIZE', 'AI service returned an oversized event.');
      dataLines.push(data);
    }
    return null;
  }
  for await (const bytes of body) {
    signal.throwIfAborted();
    partialLine += decoder.decode(bytes, { stream: true });
    let end;
    while ((end = partialLine.indexOf('\n')) >= 0) {
      const line = partialLine.slice(0, end).replace(/\r$/, '');
      partialLine = partialLine.slice(end + 1);
      const data = readLine(line);
      if (data) yield data;
    }
    if (partialLine.length > 262144) throw problem(502, 'UPSTREAM_SIZE', 'AI service returned an oversized event.');
  }
  partialLine += decoder.decode();
  if (partialLine) readLine(partialLine.replace(/\r$/, ''));
  const finalEvent = readLine('');
  if (finalEvent) yield finalEvent;
}
async function generate({mode, operation, lang, systemInstruction, contents, jsonMode=false, maxOutputTokens=2048, signal, onChunk}) {
  const t = labels[normalizeLang(lang)];
  const key = getApiKey();
  if (!key) throw problem(503,'MISSING_API_KEY', t[0]);
  if (!reserveApiUsage()) throw problem(429,'DAILY_BUDGET_EXCEEDED', t[4]);
  const started = Date.now();
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  signal?.addEventListener('abort', abort, {once:true});
  if (signal?.aborted) abort();
  const timer = setTimeout(() => controller.abort(new Error('timeout')),getApiTimeoutMs());
  const config = {maxOutputTokens};
  if (jsonMode) config.responseMimeType = 'application/json';
  const body = JSON.stringify({systemInstruction:{parts:[{text:systemInstruction}]},contents,generationConfig:config});
  const action = onChunk ? 'streamGenerateContent?alt=sse' : 'generateContent';
  let text = '', ok = false;
  try {
    const reply = await fetch(GEMINI_API_BASE+'/'+encodeURIComponent(getConfiguredModel())+':'+action,{
      method:'POST', redirect:'error', headers:{'content-type':'application/json','x-goog-api-key':key},body,signal:controller.signal
    });
    if (!reply.ok) {
      const detail = await reply.json().catch(()=>({}));
      const reason = detail?.error?.details?.find(x=> typeof x.reason === 'string')?.reason || detail?.error?.status;
      const safeReasons = ['API_KEY_INVALID','API_KEY_SERVICE_BLOCKED','API_KEY_HTTP_REFERRER_BLOCKED','API_KEY_IP_ADDRESS_BLOCKED','API_KEY_EXPIRED','CONSUMER_INVALID','PERMISSION_DENIED','RESOURCE_EXHAUSTED','UNAVAILABLE','INVALID_ARGUMENT','NOT_FOUND','UNAUTHENTICATED','FAILED_PRECONDITION','SERVICE_DISABLED','BILLING_DISABLED'];
      let code = safeReasons.includes(reason) ? reason : 'UPSTREAM_ERROR';
      const summary = String(detail?.error?.message || '');
      if (/reported as leaked|blocked.*leaked/i.test(summary)) code = 'API_KEY_REPORTED_LEAKED';
      else if (/user location is not supported/i.test(summary)) code = 'REGION_UNSUPPORTED';
      else if (/API key not valid/i.test(summary)) code = 'API_KEY_INVALID';
      throw problem(reply.status,code,t[6]+' (HTTP '+reply.status+', '+code+').');
    }
    if (onChunk) {
      for await (const event of geminiEvents(reply.body,controller.signal)) {
        if (event.error) throw problem(502,'UPSTREAM_STREAM_ERROR', t[1]);
        const delta = extractTextFromGeminiPayload(event);
        if (!delta) continue;
        text += delta;
        if (text.length > 128000) throw problem(502,'UPSTREAM_SIZE','AI response exceeded the maximum size.');
        await onChunk(delta);
      }
    } else {
      text = extractTextFromGeminiPayload(await reply.json());
    }
    controller.signal.throwIfAborted();
    if (!text.trim()) throw problem(502,'EMPTY_AI_RESPONSE', t[3]);
    ok = true;
    return text.trim();
  } catch (err) {
    if (signal?.aborted) throw problem(499,'CANCELLED',t[5]);
    if (controller.signal.aborted) throw problem(504,'API_TIMEOUT',t[2]);
    if (err.publicMessage) throw err;
    const cause = err.cause?.code;
    const diagnostic = ['EACCES','EPERM','ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT'].includes(cause) ? cause : 'NETWORK_ERROR';
    throw problem(503,diagnostic,t[1]);
  } finally {
    clearTimeout(timer);
    controller.abort();
    signal?.removeEventListener('abort',abort);
    recordApiUsage({mode,operation,ok,latencyMs:Date.now()-started,promptChars:body.length,responseChars:text.length});
  }
}
export const callGeminiGenerate = generate;
export const callGeminiStream = generate;

