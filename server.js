import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { ROOT_DIR, PRODUCT_NAME, PRODUCT_VERSION, DEVELOPER_NAME, SCORE_LIMITS, getPort, getApiKey, getApiTimeoutMs, getConfiguredModel, getMainSiteUrl, normalizeLang } from './backend/config.js';
import { createRequestGuard, fault } from './backend/rateLimiter.js';
import { getUsageSummary, recordRateLimited } from './backend/usageMonitor.js';
import { loadKnowledgeBase } from './backend/knowledgeBase.js';
import { CLINICAL_CATEGORIES, CLINICAL_CASES, EXAMINATION_TYPES, getCategoryById, getCaseById, pickRandomCase } from './backend/data/clinicalCatalog.js';
import { ASSISTANT_INTRO_MESSAGES, getPatientOpeningMessage, buildExamReportSystemInstruction, buildEvaluatorSystemInstruction } from './backend/promptBuilder.js';
import { callGeminiGenerate, callGeminiStream } from './backend/geminiClient.js';
import { createStorage } from './backend/storage.js';
import { attachVoice, handleVoiceHttp } from './backend/voice.js';
import { headers, authenticate, establish, readJson, json as sendJson, serve, page, event } from './backend/http.js';
import { updateClinicalRecord } from './backend/clinicalState.js';
import { chat } from './backend/chat.js';
function clampScore(val, max) {
  const num = Math.round(Number(val));
  if (Number.isNaN(num) || num < 0) return 0;
  return Math.min(max, num);
}

function safeJsonParse(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  try { const obj=JSON.parse(cleaned); if(!obj || typeof obj!=='object' || Array.isArray(obj)) throw Error(); return obj; } catch { throw fault(502,'UPSTREAM_FORMAT','AI returned an incomplete report. Please try again.'); }
}

function normalizeStringArray(arr) {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, 12);
}

function getPublicPatientCard(caseData, lang = 'uz', revealCaseId = true) {
  const l = normalizeLang(lang);
  const cat = getCategoryById(caseData.categoryId);
  return {
    ...(revealCaseId ? {caseId: caseData.id} : {}),
    categoryId: caseData.categoryId,
    categoryName: cat.names[l],
    title: caseData.title[l],
    difficulty: caseData.difficulty[l],
    avatar: caseData.avatar,
    patientName: caseData.patientName,
    age: caseData.age,
    gender: caseData.gender[l],
    chiefComplaintBrief: caseData.chiefComplaintBrief[l],
    vitalsSummary: caseData.vitalsSummary
  };
}

function createInitialEvaluation(lang = 'uz') {
  const comments = {
    uz: 'Suhbat boshlandi. Imlo xatolari baholanmaydi — faqat klinik fikrlash va tibbiy mazmun baholanadi.',
    ru: 'Консультация началась. Орфография не оценивается — оцениваются только клинические компетенции.',
    en: 'Consultation started. Spelling and grammar are not penalized — only clinical competencies are evaluated.'
  };
  return {
    umumiy_ball: 0,
    mezonlar: {
      tibbiy_togrilik: 0,
      savol_orinliligi: 0,
      klinik_fikrlash: 0,
      muloqot_madaniyati: 0,
      muhim_malumotlar: 0
    },
    oxirgi_izoh: comments[normalizeLang(lang)],
    xavfli_xulosa: false,
    xavf_ogohlantirishi: '',
    togri_vazifalar: [],
    otkazib_yuborilganlar: [],
    aniqlangan_xatolar: [],
    tavsiyalar: [],
    baholash_tarixi: []
  };
}

// Keep ordinary consultations complete. For exceptionally large transcripts,
// include both ends and the latest saved review; do not infer omissions.
function formatTranscript(messages, examinations = [], evaluation = null) {
  const limit = 128000;
  const first = [];
  const recent = [];
  let total = 0;
  let firstLength = 0;
  let recentLength = 0;
  for (let index = 0; index < messages.length; index++) {
    const message = messages[index];
    const who = message.role === 'doctor' ? 'DOCTOR' : 'PATIENT';
    const line = (index + 1) + '. [' + who + ']: ' + message.text;
    total += line.length + 1;
    if (firstLength < 16000) {
      first.push(line);
      firstLength += line.length + 1;
    } else {
      recent.push(line);
      recentLength += line.length + 1;
      // Compact in batches to avoid shifting an array for every old turn.
      if (recentLength > limit + 16000) {
        let count = 0;
        while (count < recent.length && recentLength > limit - firstLength) recentLength -= recent[count++].length + 1;
        recent.splice(0, count);
      }
    }
  }
  const lines = [...first];
  if (total > firstLength + recentLength) {
    lines.push('[Earlier turns omitted from this excerpt. Do not deduct for unobserved steps. Latest saved clinical review: ' + JSON.stringify(evaluation || {}) + ']');
  }
  lines.push(...recent);
  if (examinations.length) {
    lines.push('--- ORDERED EXAMINATIONS ---');
    for (const exam of examinations) lines.push('- ' + exam.examName + ': ' + (exam.report?.conclusion || 'Completed'));
  }
  return lines.join('\n') || '(No messages yet)';
}

async function runDoctorEvaluation(session, latestDoctorMessage, provider, signal) {
  const kb = loadKnowledgeBase();
  const lang = normalizeLang(session.language);
  const doctorCount = session.messages.filter((m) => m.role === 'doctor').length;
  const transcript = formatTranscript(session.messages, session.examinations, session.evaluation);

  const prompt = [
    `Doctor messages count: ${doctorCount}`,
    `Ordered exams count: ${session.examinations.length}`,
    `Latest doctor message: "${latestDoctorMessage}"`,
    'NOTE: IGNORE ALL SPELLING, TYPOS, PUNCTUATION, AND GRAMMAR ERRORS. Evaluate ONLY medical substance.',
    '',
    'Conversation & Examinations:',
    transcript,
    '',
    'Return strictly valid JSON with these exact keys (all text values in the required language):',
    JSON.stringify({
      tibbiy_togrilik: 'integer 0..25',
      savol_orinliligi: 'integer 0..20',
      klinik_fikrlash: 'integer 0..25',
      muloqot_madaniyati: 'integer 0..15',
      muhim_malumotlar: 'integer 0..15',
      oxirgi_izoh: '1-2 sentence clinical feedback on the latest step',
      xavfli_xulosa: false,
      xavf_ogohlantirishi: 'safety alert if dangerous clinical error, else empty string',
      togri_vazifalar: ['correctly performed clinical steps'],
      otkazib_yuborilganlar: ['important missed clinical steps so far'],
      aniqlangan_xatolar: ['clinical errors only (never spelling/grammar)'],
      tavsiyalar: ['practical clinical recommendations']
    })
  ].join('\n');

  const raw = await provider.generate({signal,
    mode: 'virtual_patient',
    operation: 'evaluate_turn',
    lang,
    systemInstruction: buildEvaluatorSystemInstruction(session.caseData, lang, kb.files),
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    jsonMode: true,
    maxOutputTokens: 1400
  });

  const parsed = safeJsonParse(raw);
  const mezonlar = {
    tibbiy_togrilik: clampScore(parsed.tibbiy_togrilik, SCORE_LIMITS.tibbiy_togrilik),
    savol_orinliligi: clampScore(parsed.savol_orinliligi, SCORE_LIMITS.savol_orinliligi),
    klinik_fikrlash: clampScore(parsed.klinik_fikrlash, SCORE_LIMITS.klinik_fikrlash),
    muloqot_madaniyati: clampScore(parsed.muloqot_madaniyati, SCORE_LIMITS.muloqot_madaniyati),
    muhim_malumotlar: clampScore(parsed.muhim_malumotlar, SCORE_LIMITS.muhim_malumotlar)
  };
  const umumiy_ball =
    mezonlar.tibbiy_togrilik +
    mezonlar.savol_orinliligi +
    mezonlar.klinik_fikrlash +
    mezonlar.muloqot_madaniyati +
    mezonlar.muhim_malumotlar;

  const updated = {
    umumiy_ball,
    mezonlar,
    oxirgi_izoh: typeof parsed.oxirgi_izoh === 'string' && parsed.oxirgi_izoh.trim() ? parsed.oxirgi_izoh.trim() : '',
    xavfli_xulosa: Boolean(parsed.xavfli_xulosa),
    xavf_ogohlantirishi: typeof parsed.xavf_ogohlantirishi === 'string' ? parsed.xavf_ogohlantirishi.trim() : '',
    togri_vazifalar: normalizeStringArray(parsed.togri_vazifalar),
    otkazib_yuborilganlar: normalizeStringArray(parsed.otkazib_yuborilganlar),
    aniqlangan_xatolar: normalizeStringArray(parsed.aniqlangan_xatolar),
    tavsiyalar: normalizeStringArray(parsed.tavsiyalar),
    baholash_tarixi: [
      ...(session.evaluation?.baholash_tarixi || []),
      { turn: doctorCount, umumiy_ball, timestamp: new Date().toISOString() }
    ].slice(-30)
  };


  return updated;
}

async function runFinalSessionReport(session, studentDiagnosis, provider, signal) {
  const kb = loadKnowledgeBase();
  const lang = normalizeLang(session.language);
  const doctorMessages = session.messages.filter((m) => m.role === 'doctor');

  if (doctorMessages.length === 0) {
    const emptyTexts = {
      uz: { err: 'Bemor bilan suhbat olib borilmadi.', rec: 'Anamnez yig‘ishni asosiy shikoyat va SOCRATES savollaridan boshlang.' },
      ru: { err: 'Консультация с пациентом не проведена.', rec: 'Начните сбор анамнеза с основной жалобы и вопросов по SOCRATES.' },
      en: { err: 'No consultation messages were sent.', rec: 'Start history-taking with the chief complaint and SOCRATES questions.' }
    }[lang];
    return {
      umumiy_ball: 0,
      tibbiy_togrilik: 0,
      savollarning_orinliligi: 0,
      klinik_fikrlash: 0,
      muloqot_madaniyati: 0,
      muhim_malumotlarni_aniqlash: 0,
      togri_bajarilgan_vazifalar: [],
      otkazib_yuborilgan_muhim_bosqichlar: session.caseData.criticalCheckpoints,
      aniqlangan_xatolar: [emptyTexts.err],
      tavsiyalar: [emptyTexts.rec],
      talaba_tashxisi: studentDiagnosis || '',
      klinik_holat_tashxisi: session.caseData.diseaseNames?.[lang] || session.caseData.trueDiagnosis
    };
  }

  const transcript = formatTranscript(session.messages, session.examinations, session.evaluation);
  const prompt = [
    `Simulation completed. Doctor messages: ${doctorMessages.length}. Examinations ordered: ${session.examinations.length}.`,
    `Student submitted final diagnosis: "${studentDiagnosis || '(Not specified)'}"`,
    'STRICT RULE: Do NOT deduct points for spelling, typos, or grammar. Do NOT penalize for text-only imaging reports.',
    '',
    'Full transcript & exams:',
    transcript,
    '',
    'Return strictly valid JSON in the required language:',
    JSON.stringify({
      tibbiy_togrilik: 'integer 0..25',
      savollarning_orinliligi: 'integer 0..20',
      klinik_fikrlash: 'integer 0..25',
      muloqot_madaniyati: 'integer 0..15',
      muhim_malumotlarni_aniqlash: 'integer 0..15',
      togri_bajarilgan_vazifalar: ['correctly completed clinical tasks'],
      otkazib_yuborilgan_muhim_bosqichlar: ['missed important clinical stages'],
      aniqlangan_xatolar: ['clinical errors (never spelling/grammar)'],
      tavsiyalar: ['actionable evidence-based clinical recommendations']
    })
  ].join('\n');

  const raw = await provider.generate({signal,
    mode: 'virtual_patient',
    operation: 'final_report',
    lang,
    systemInstruction: buildEvaluatorSystemInstruction(session.caseData, lang, kb.files),
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    jsonMode: true,
    maxOutputTokens: 2048
  });

  const parsed = safeJsonParse(raw);
  const tibbiy_togrilik = clampScore(parsed.tibbiy_togrilik, SCORE_LIMITS.tibbiy_togrilik);
  const savollarning_orinliligi = clampScore(parsed.savollarning_orinliligi, SCORE_LIMITS.savol_orinliligi);
  const klinik_fikrlash = clampScore(parsed.klinik_fikrlash, SCORE_LIMITS.klinik_fikrlash);
  const muloqot_madaniyati = clampScore(parsed.muloqot_madaniyati, SCORE_LIMITS.muloqot_madaniyati);
  const muhim_malumotlarni_aniqlash = clampScore(parsed.muhim_malumotlarni_aniqlash, SCORE_LIMITS.muhim_malumotlar);

  return {
    umumiy_ball:
      tibbiy_togrilik +
      savollarning_orinliligi +
      klinik_fikrlash +
      muloqot_madaniyati +
      muhim_malumotlarni_aniqlash,
    tibbiy_togrilik,
    savollarning_orinliligi,
    klinik_fikrlash,
    muloqot_madaniyati,
    muhim_malumotlarni_aniqlash,
    togri_bajarilgan_vazifalar: normalizeStringArray(parsed.togri_bajarilgan_vazifalar),
    otkazib_yuborilgan_muhim_bosqichlar: normalizeStringArray(parsed.otkazib_yuborilgan_muhim_bosqichlar),
    aniqlangan_xatolar: normalizeStringArray(parsed.aniqlangan_xatolar),
    tavsiyalar: normalizeStringArray(parsed.tavsiyalar),
    talaba_tashxisi: studentDiagnosis || '',
    klinik_holat_tashxisi: session.caseData.diseaseNames?.[lang] || session.caseData.trueDiagnosis
  };
}

// ============================================================================

async function handleRequest(req, res, ctx, signal) {
  headers(res);
  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  const pathname = parsedUrl.pathname;
  const {method} = req;
  if (!pathname.startsWith('/api/')) {
    if (method==='GET' || method==='HEAD') {
      if(pathname==='/' || pathname==='/index.html') establish(req,res);
      return serve(req,res,pathname);
    }
    return sendJson(res,405,{error:'Method not allowed.'});
  }
  if (req.headers.origin) {
    let sameOrigin=false;
    try {const origin=new URL(req.headers.origin); sameOrigin=['http:','https:'].includes(origin.protocol) && origin.host===req.headers.host;} catch {}
    if (!sameOrigin) throw fault(403,'ORIGIN_DENIED','Cross-origin requests are disabled.');
  }
  const ip=req.socket.remoteAddress || 'local';
  const userId=establish(req,res);
  const endpoint=pathname.replace(/[0-9a-f-]{32,}/gi,':id');
  const isVoice=pathname==='/api/voice/transcribe' || pathname==='/api/voice/speak';
  const isAi=isVoice || /\/(message|evaluate|finish|examine)$/.test(pathname);
  const {guard,provider}=ctx;
  try {guard.check({ip,userId,endpoint,ai:isAi});}
  catch(err){if(isAi) recordRateLimited(pathname.startsWith('/api/assistant')?'ai_assistant':'virtual_patient'); throw err;}
  const store=await ctx.ready;
  const old=req.headers['x-user-id'];
  if (old && (pathname==='/api/health' || !authenticate(req))) await store.claimLegacy(old,userId);
  const supplied=req.headers['idempotency-key'] || req.headers['x-request-id'];
  if (supplied && !/^[A-Za-z0-9_-]{8,96}$/.test(supplied)) throw fault(400,'BAD_REQUEST_ID','Invalid request ID.');
  const requestId=supplied || crypto.randomUUID();
  res.setHeader('X-Request-Id',requestId);
  if (isVoice && method==='POST') {
    const release=guard.lease({userId,ip,endpoint,requestId});
    let success=false;
    try {await handleVoiceHttp(req,res,{userId,signal,storage:store,...ctx.voice});success=res.statusCode<400;}
    finally {release(success);}
    return;
  }
  const body=method==='POST'?await readJson(req):{};
  signal.throwIfAborted();
  if (method==='POST' && (pathname==='/api/vp/message' || pathname==='/api/assistant/message')) {
    return chat({req,res,body,userId,patient:pathname.startsWith('/api/vp/'),store,provider,guard,signal,ip,requestId});
  }
  const modifying=method==='POST' || method==='DELETE';
  const scope=pathname==='/api/vp/evaluate' ? 'evaluation:'+body.sessionId : (body.sessionId || (method==='DELETE'?pathname.split('/').at(-1):null));
  const release=modifying?guard.lease({userId,ip,scope,endpoint,requestId}):null;
  try {
    if (method === 'GET' && pathname === '/api/health') {
      const kb = loadKnowledgeBase();
      return sendJson(res, 200, {
        status: kb.loaded && Boolean(getApiKey()) ? 'ok' : 'degraded',
        product: `${PRODUCT_NAME} ${PRODUCT_VERSION}`,
        developer: DEVELOPER_NAME,
        apiConfigured: Boolean(getApiKey()),
        configured: Boolean(getApiKey()),
        model: getConfiguredModel(),
        mainSiteUrl: getMainSiteUrl(),
        knowledgeBase: {
          loaded: kb.loaded,
          filesLoaded: Object.keys(kb.files).length,
          categoriesCount: CLINICAL_CATEGORIES.length,
          casesCount: CLINICAL_CASES.length,
          examTypesCount: EXAMINATION_TYPES.length
        },
        storage: {backend:(await store.getStorageStats()).backend},
        timestamp: new Date().toISOString()
      });
    }

    if (method === 'GET' && pathname === '/api/monitoring/usage') {
      return sendJson(res, 200, getUsageSummary());
    }

    // ------------------------------------------------------------------
    // MODE 1: MEDQR VIRTUAL BEMOR — KATALOG, SESSIYA, SUHBAT, TEKSHIRUV, BAHOLASH, TARIX
    // ------------------------------------------------------------------
    if (method === 'GET' && pathname === '/api/vp/catalog') {
      const lang = normalizeLang(parsedUrl.searchParams.get('lang'));
      const categories = CLINICAL_CATEGORIES.map((cat) => ({
        id: cat.id,
        icon: cat.icon,
        name: cat.names[lang],
        cases: CLINICAL_CASES.filter((c) => c.categoryId === cat.id).map((c) => ({...getPublicPatientCard(c, lang), diseaseName: c.diseaseNames?.[lang] || c.title[lang]}))
      }));
      const exams = EXAMINATION_TYPES.map((e) => ({
        id: e.id,
        category: e.category,
        name: e.names[lang],
        hasImaging: e.hasImaging
      }));
      return sendJson(res, 200, { lang, categories, exams, totalCases: CLINICAL_CASES.length });
    }

    if (method === 'POST' && pathname === '/api/vp/session/start') {
      const lang = normalizeLang(body.lang);
      const selectionMode = body.mode === 'manual' || (body.mode !== 'random' && body.caseId) ? 'manual' : 'random';
      const categoryId = typeof body.categoryId === 'string' && body.categoryId.trim() ? body.categoryId.trim() : null;
      const requestedCaseId = typeof body.caseId === 'string' && body.caseId.trim() ? body.caseId.trim() : null;

      if(categoryId && !CLINICAL_CATEGORIES.some(c=>c.id===categoryId)) throw fault(400,'UNKNOWN_CATEGORY','Unknown category.');
      let selectedCase = null;
      if (requestedCaseId) {
        selectedCase = getCaseById(requestedCaseId);
        if (!selectedCase) throw fault(400,'UNKNOWN_CASE','Unknown clinical case.');
      }
      if (!selectedCase) {
        const recentIds = await store.getVpRecentCaseIds(userId, 12);
        selectedCase = pickRandomCase({ categoryId, excludeIds: recentIds });
      }

      const cat = getCategoryById(selectedCase.categoryId);
      const sessionId = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const openingMsg = {
        id: crypto.randomUUID(),
        role: 'patient',
        text: getPatientOpeningMessage(selectedCase, lang),
        timestamp: nowIso
      };

      const session = {
        sessionId,
        userId,
        language: lang,
        selectionMode,
        categoryName: cat.names[lang],
        caseData: JSON.parse(JSON.stringify(selectedCase)),
        messages: [openingMsg],
        examinations: [],
        evaluation: createInitialEvaluation(lang),
        studentDiagnosis: '',
        finished: false,
        finalReport: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        completedAt: null
      };

      await store.saveVpSession(session);
      return sendJson(res, 201, {
        sessionId,
        language: lang,
        selectionMode,
        patientCard: getPublicPatientCard(session.caseData, lang, selectionMode === 'manual'),
        openingMessage: openingMsg,
        evaluation: session.evaluation,
        examinations: []
      });
    }

    if (method === 'POST' && pathname === '/api/vp/examine') {
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
      const examTypeId = typeof body.examType === 'string' ? body.examType.trim() : '';
      const session = await store.getVpSession(sessionId, userId);
      if (!session) return sendJson(res, 404, { error: 'Clinical session not found.' });

      const examMeta = EXAMINATION_TYPES.find((e) => e.id === examTypeId);
      if (!examMeta) return sendJson(res, 400, { error: 'Unknown examination type.' });

      const lang = body.lang ? normalizeLang(body.lang) : normalizeLang(session.language);
      if(session.finished) throw fault(409,'SESSION_FINISHED','The simulation has finished.');
      session.language = lang;

      // Agar shu tekshiruv oldin o’tkazilgan bo’lsa qayta qaytarish (API sarfini tejash)
      const existing = session.examinations.find((e) => e.examType === examTypeId && e.language === lang);
      if (existing) {
        return sendJson(res, 200, { examination: existing, cached: true });
      }

      const raw = await provider.generate({signal,
        mode: 'virtual_patient',
        operation: `exam_${examTypeId}`,
        lang,
        systemInstruction: buildExamReportSystemInstruction(session.caseData, examMeta, lang),
        contents: [{ role: 'user', parts: [{ text: `Generate clinical ${examMeta.names[lang]} report in ${lang}.` }] }],
        jsonMode: true,
        maxOutputTokens: 1800
      });

      signal.throwIfAborted();
      const parsed = safeJsonParse(raw);
      const examRecord = {
        id: crypto.randomUUID(),
        examType: examMeta.id,
        examName: parsed.examName || examMeta.names[lang],
        category: examMeta.category,
        language: lang,
        createdAt: new Date().toISOString(),
        report: {
          examName: parsed.examName || examMeta.names[lang],
          patientInfo: parsed.patientInfo || `${session.caseData.patientName}, ${session.caseData.age}`,
          date: new Date().toISOString(),
          simulationDisclaimer: parsed.simulationDisclaimer || 'Educational Clinical Simulation Report',
          rows: Array.isArray(parsed.rows) ? parsed.rows : [],
          findingsSummary: typeof parsed.findingsSummary === 'string' ? parsed.findingsSummary : '',
          conclusion: typeof parsed.conclusion === 'string' ? parsed.conclusion : '',
          imagingNote: typeof parsed.imagingNote === 'string' ? parsed.imagingNote : '',
          referenceLinks: Array.isArray(parsed.referenceLinks) ? parsed.referenceLinks.filter((r) => r && /^https:\/\//.test(r.url || '')) : []
        }
      };

      await updateClinicalRecord(store, session, current => ({
        ...current, language:lang, updatedAt:examRecord.createdAt,
        examinations:[...current.examinations, examRecord]
      }));
      return sendJson(res, 201, { examination: examRecord });
    }

    if (method === 'POST' && pathname === '/api/vp/evaluate') {
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
      const session = await store.getVpSession(sessionId, userId);
      if (!session) return sendJson(res, 404, { error: 'Clinical session not found.' });
      const doctorMessages = session.messages.filter((m) => m.role === 'doctor');
      if (!doctorMessages.length) return sendJson(res, 400, { error: 'No doctor message to evaluate.' });

      const latest = typeof body.message === 'string' && body.message.trim()
        ? body.message.trim()
        : doctorMessages[doctorMessages.length - 1].text;

      if(session.finished) throw fault(409,'SESSION_FINISHED','The simulation has finished.');
      const evaluationKey=crypto.createHash('sha256').update(JSON.stringify([doctorMessages.at(-1).id,latest,session.examinations.length,session.language])).digest('hex');
      if (session.lastEvaluationKey===evaluationKey) return sendJson(res,200,{evaluation:session.evaluation,cached:true});
      const evaluation = await runDoctorEvaluation(session, latest, provider, signal);
      signal.throwIfAborted();
      const applied = await updateClinicalRecord(store, session, current => {
        if (current.finished || current.messages.at(-1)?.id !== session.messages.at(-1)?.id
          || current.examinations.length !== session.examinations.length) return null;
        return { ...current, evaluation, lastEvaluationKey:evaluationKey };
      });
      return sendJson(res, 200, { evaluation, stale:!applied });
    }

    if (method === 'POST' && pathname === '/api/vp/finish') {
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
      const studentDiagnosis = typeof body.diagnosis === 'string' ? body.diagnosis.trim().slice(0, 300) : '';
      const session = await store.getVpSession(sessionId, userId);
      if (!session) return sendJson(res, 404, { error: 'Clinical session not found.' });

      if (session.finished && session.finalReport) {
        return sendJson(res, 200, { report: session.finalReport, finished: true });
      }

      session.studentDiagnosis = studentDiagnosis;
      const report = await runFinalSessionReport(session, studentDiagnosis, provider, signal);
      signal.throwIfAborted();
      const completedAt = new Date().toISOString();
      await updateClinicalRecord(store, session, current => ({
        ...current, finished:true, finalReport:report, studentDiagnosis, completedAt, updatedAt:completedAt
      }));
      return sendJson(res, 200, { report, finished: true });
    }

    if (method === 'GET' && pathname === '/api/vp/history') {
      const history = (await store.listVpHistory(userId)).map(item => {
        if (item.finished || item.selectionMode === 'manual') return item;
        const {caseId, ...visible} = item;
        return visible;
      });
      return sendJson(res, 200, {history});
    }

    const vpDetailMatch = pathname.match(/^\/api\/vp\/history\/([a-zA-Z0-9-]+)$/);
    if (method === 'GET' && vpDetailMatch) {
      const session = await store.getVpSession(vpDetailMatch[1], userId);
      if (!session) return sendJson(res, 404, { error: 'Simulation record not found.' });
      const {messages,startIndex,totalMessages}=page(session.messages,parsedUrl.searchParams);
      return sendJson(res, 200, {startIndex,totalMessages,
        session: {
          sessionId: session.sessionId,
          language: session.language,
          selectionMode: session.selectionMode,
          categoryName: session.categoryName,
          patientCard: getPublicPatientCard(session.caseData, session.language, session.finished || session.selectionMode === 'manual'),
          messages,
          examinations: session.examinations,
          evaluation: session.evaluation,
          studentDiagnosis: session.studentDiagnosis,
          trueDiagnosis: session.finished ? (session.caseData.diseaseNames?.[session.language] || session.caseData.trueDiagnosis) : null,
          finished: session.finished,
          finalReport: session.finalReport,
          createdAt: session.createdAt,
          completedAt: session.completedAt
        }
      });
    }

    // ------------------------------------------------------------------
    // MODE 2: MEDQR AI YORDAMCHI — MUTLAQO MUSTAQIL CHAT VA TARIX
    // ------------------------------------------------------------------
    if (method === 'GET' && pathname === '/api/assistant/conversations') {
      return sendJson(res, 200, { conversations: await store.listAssistantConversations(userId) });
    }

    if (method === 'POST' && pathname === '/api/assistant/conversations') {
      const lang = normalizeLang(body.lang);
      const nowIso = new Date().toISOString();
      const defaultTitles = {
        uz: 'Yangi tibbiy suhbat',
        ru: 'Новый медицинский чат',
        en: 'New Medical Chat'
      };
      const conv = {
        id: crypto.randomUUID(),
        userId,
        title: defaultTitles[lang],
        language: lang,
        createdAt: nowIso,
        updatedAt: nowIso,
        messages: [
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            text: ASSISTANT_INTRO_MESSAGES[lang],
            isIntro: true,
            timestamp: nowIso
          }
        ]
      };
      await store.saveAssistantConversation(conv);
      const {userId:owner,...safe}=conv;
      return sendJson(res,201,{conversation:safe});
    }

    const convMatch = pathname.match(/^\/api\/assistant\/conversations\/([a-zA-Z0-9-]+)$/);
    if (convMatch) {
      const convId = convMatch[1];
      if (method === 'GET') {
        const conv = await store.getAssistantConversation(convId, userId);
        if (!conv) return sendJson(res, 404, { error: 'Conversation not found.' });
        const {messages,startIndex,totalMessages}=page(conv.messages,parsedUrl.searchParams);
        const {userId:owner,...safe}=conv;
        return sendJson(res,200,{conversation:{...safe,messages},startIndex,totalMessages});
      }
      if (method === 'DELETE') {
        const ok = await store.deleteAssistantConversation(convId, userId);
        if (!ok) return sendJson(res, 404, { error: 'Conversation not found.' });
        return sendJson(res, 200, { deleted: true });
      }
    }


    return sendJson(res,404,{error:'API endpoint not found.'});
  } finally { release?.(res.writableEnded && res.statusCode<400); }
}

export function createServer(options={}) {
  const ctx={
    ready:createStorage(options.dataDir, options.storageOptions),
    guard:createRequestGuard(options.limits),
    provider:options.provider || {generate:callGeminiGenerate,stream:callGeminiStream},
    voice:options.voice || {}
  };
  const server=http.createServer({requestTimeout:45000,headersTimeout:15000,keepAliveTimeout:5000},async(req,res)=>{
    const controller=new AbortController();
    const disconnected=()=>{if(!res.writableEnded)controller.abort();};
    res.once('close',disconnected);
    const timer=setTimeout(()=>controller.abort(new Error('timeout')),getApiTimeoutMs()+1000);
    try { await handleRequest(req,res,ctx,controller.signal); }
    catch(err) {
      if(res.destroyed||res.writableEnded) return;
      const code=err.publicMessage?err.code:(controller.signal.aborted?'CANCELLED':'INTERNAL_ERROR');
      const error=err.publicMessage || (controller.signal.aborted?'Request cancelled.':'The request could not be completed.');
      const retry=err.retryAfterSec;
      if(!res.headersSent) {
        if(retry)res.setHeader('Retry-After',String(retry));
        sendJson(res,err.status || (controller.signal.aborted?499:500),{error,code,...(retry?{retryAfterSec:retry}:{})});
      } else {
        await event(res,'error',{error,code},controller.signal).catch(()=>{});
        res.end();
      }
    } finally {
      clearTimeout(timer);
      res.removeListener('close',disconnected);
    }
  });
  // The WebSocket handshake is synchronous; session storage is initialized lazily on its first operation.
  const storage=new Proxy({}, {get:(_,name)=>(...args)=>ctx.ready.then(s=>s[name](...args))});
  attachVoice(server,{authenticate,storage,guard:ctx.guard,provider:ctx.provider,...ctx.voice});
  server.once('close',()=>ctx.ready.then(s=>s.close()).catch(()=>{}));
  server.medqr={ready:ctx.ready,guard:ctx.guard};
  return server;
}
if (process.argv[1] && path.resolve(process.argv[1])===path.resolve(ROOT_DIR,'server.js')) {
  const port=getPort(), server=createServer();
  server.once('error', error => {
    process.exitCode=1;
    if (error.code === 'EADDRINUSE') {
      console.error('MedQR could not start: port '+port+' is already in use. If your MedQR server is already running, open http://localhost:'+port+'. Otherwise stop the other instance or choose an available PORT.');
    } else if (error.code === 'EACCES' || error.code === 'EPERM') {
      console.error('MedQR could not listen on port '+port+' because the operating system denied access ('+error.code+').');
    } else {
      console.error('MedQR could not open the configured listening address.');
    }
  });
  server.medqr.ready.then(()=>server.listen(port,process.env.HOST || '127.0.0.1',()=>{
    console.log(PRODUCT_NAME+' '+PRODUCT_VERSION+' — http://localhost:'+port);
    console.log('Gemini model '+getConfiguredModel()+'; server credential '+(getApiKey()?'configured':'unavailable'));
  })).catch(()=>{console.error('Could not open local conversation storage.');process.exitCode=1;});
}
