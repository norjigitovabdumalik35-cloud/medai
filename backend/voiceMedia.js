import { getApiKey, getConfiguredModel, getApiTimeoutMs, normalizeLang, GEMINI_API_BASE } from './config.js';
import { readJson, json } from './http.js';
import { reserveApiUsage, recordApiUsage } from './usageMonitor.js';

const audioTypes=new Set(['audio/wav','audio/x-wav','audio/wave','audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/flac']);
const voices={male:'Charon',female:'Kore',child:'Puck',assistant:'Aoede'};
function issue(status,code,message) { return Object.assign(new Error(message),{status,code,publicMessage:message}); }

function wav(pcm, rate) {
  const header=Buffer.alloc(44);
  header.write('RIFF'); header.writeUInt32LE(36+pcm.length,4); header.write('WAVEfmt ',8);
  header.writeUInt32LE(16,16); header.writeUInt16LE(1,20); header.writeUInt16LE(1,22);
  header.writeUInt32LE(rate,24); header.writeUInt32LE(rate*2,28); header.writeUInt16LE(2,32); header.writeUInt16LE(16,34);
  header.write('data',36); header.writeUInt32LE(pcm.length,40);
  return Buffer.concat([header,pcm]);
}

async function generate(model,body,signal,fetchImpl,limit) {
  const key=getApiKey();
  if(!key) throw issue(503,'MISSING_API_KEY','Gemini configuration unavailable.');
  if(!reserveApiUsage()) throw issue(429,'DAILY_BUDGET_EXCEEDED','Daily request limit reached.');
  const timer=AbortSignal.timeout(getApiTimeoutMs());
  let response;
  try {
    response=await fetchImpl(GEMINI_API_BASE+'/'+encodeURIComponent(model)+':generateContent',{
      method:'POST',headers:{'content-type':'application/json','x-goog-api-key':key},
      body:JSON.stringify(body),signal:signal?AbortSignal.any([signal,timer]):timer
    });
    if(!response.ok) {
      await response.body?.cancel();
      throw issue(response.status===429?429:502,'VOICE_PROVIDER_'+response.status,'Voice service rejected the request.');
    }
    const buffers=[];let bytes=0;
    for await(const chunk of response.body) {
      bytes+=chunk.length;
      if(bytes>limit) throw issue(502,'VOICE_TOO_LONG','Voice service response exceeded the size limit.');
      buffers.push(chunk);
    }
    return JSON.parse(Buffer.concat(buffers).toString('utf8')).candidates?.[0]?.content?.parts || [];
  } catch(err) {
    if(err.status) throw err;
    throw issue(timer.aborted?504:502,timer.aborted?'VOICE_TIMEOUT':'VOICE_UNAVAILABLE','Voice service could not be reached.');
  }
}

export async function handleVoiceHttp(req,res,{signal,fetchImpl=fetch}) {
  const tts=req.url.split('?')[0]==='/api/voice/speak';
  const body=await readJson(req,tts?32768:4*1024*1024+8192);
  const lang=normalizeLang(body.lang);
  let model,request;
  if(tts) {
    if(typeof body.text!=='string' || !body.text.trim() || body.text.length>4000) throw issue(400,'VOICE_TEXT_LIMIT','Provide up to 4,000 characters.');
    model=process.env.GEMINI_TTS_MODEL||'gemini-3.8-flash-lite-tts';
    const name=Object.hasOwn(voices,body.voice) ? voices[body.voice] : voices.assistant;
    const text=model.startsWith('gemini-3.8-') ? body.text : 'Read verbatim in '+({uz:'standard Uzbek',en:'English',ru:'Russian'})[lang]+':\n'+body.text;
    const speechConfig={voiceConfig:{prebuiltVoiceConfig:{voiceName:name}}};
    // Google lists en-US and ru-RU as explicit SpeechConfig locales. Its Uzbek
    // synthesis uses text-based detection; an unsupported hint would reject the request.
    if(lang==='en') speechConfig.languageCode='en-US';
    if(lang==='ru') speechConfig.languageCode='ru-RU';
    request={contents:[{role:'user',parts:[{text}]}],generationConfig:{responseModalities:['AUDIO'],speechConfig}};
  } else {
    const mimeType=String(body.mimeType||'').split(';')[0].toLowerCase();
    if(!audioTypes.has(mimeType) || typeof body.audio!=='string' || !body.audio.length || body.audio.length>4194304 ||
      body.audio.length%4!==0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.audio)) throw issue(400,'VOICE_AUDIO_FORMAT','Invalid recording format or size.');
    model=process.env.GEMINI_STT_MODEL || getConfiguredModel();
    request={systemInstruction:{parts:[{text:'Transcribe only the actual speech, retaining its language. Support Uzbek Latin script, Russian and English, with medical terminology and punctuation. Never answer or translate the utterance. Return an empty string for silence.'}]},
      contents:[{role:'user',parts:[{inlineData:{mimeType,data:body.audio}}]}],generationConfig:{maxOutputTokens:2048}};
  }
  const started=Date.now(); let ok=false;
  try {
    const parts=await generate(model.replace(/^models\//,''),request,signal,fetchImpl,tts?18*1024*1024:131072);
    if(tts) {
      const part=parts.find(p=>p.inlineData?.data)?.inlineData;
      if(!part || !/^audio\/(?:wav|x-wav|l16|pcm)/i.test(part.mimeType||'')) throw issue(502,'VOICE_AUDIO_MISSING','Voice service returned no usable audio.');
      const bytes=Buffer.from(part.data,'base64');
      const isWav=bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WAVE';
      if(!bytes.length || (!isWav && (bytes.length%2 || /wav/i.test(part.mimeType)))) throw issue(502,'VOICE_AUDIO_INVALID','Voice service returned invalid audio.');
      const rate=Number(/rate=(\d+)/i.exec(part.mimeType)?.[1])||24000;
      const data=isWav?bytes:wav(bytes,rate>=8000 && rate<=96000?rate:24000);
      res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':data.length,'Cache-Control':'no-store'});res.end(data);
    } else {
      const text=parts.filter(p=>typeof p.text==='string' && !p.thought).map(p=>p.text).join('').trim();
      json(res,200,{text});
    }
    ok=true;
  } finally {recordApiUsage({mode:body.voice==='assistant'||!tts?'ai_assistant':'virtual_patient',operation:tts?'speech':'transcribe',ok,latencyMs:Date.now()-started});}
}
