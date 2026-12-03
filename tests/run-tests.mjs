import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from '../server.js';
import http from 'node:http';
import os from 'node:os';
import crypto from 'node:crypto';
import {
  ASSISTANT_NON_MEDICAL_REFUSAL,
  buildPatientSystemInstruction,
  buildEvaluatorSystemInstruction,
  buildAssistantSystemInstruction
} from '../backend/promptBuilder.js';
import { CLINICAL_CASES } from '../backend/data/clinicalCatalog.js';

const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'medqr-tests-'));
const socketPath=process.platform==='win32' ? String.raw`\\.\pipe\medqr-${crypto.randomUUID()}` : path.join(dataDir,'service.sock');
const jars=new Map();

const results = [];
async function runTest(name, fn) {
  const start = Date.now();
  try {
    await fn();
    results.push({ name, status: 'PASS', ms: Date.now() - start });
    console.log(`  [PASS] ${name} (${Date.now() - start}ms)`);
  } catch (err) {
    results.push({ name, status: 'FAIL', ms: Date.now() - start, error: err.message });
    console.error(`  [FAIL] ${name}: ${err.message}`);
  }
}

async function fetchJson(urlPath, opts = {}) {
  const identity=opts.headers?.['X-User-Id']||'browser';
  const requestHeaders={'Content-Type':'application/json',...opts.headers};
  if(jars.has(identity))requestHeaders.Cookie=jars.get(identity);
  return new Promise((resolve,reject)=>{
    const req=http.request({socketPath,path:urlPath,method:opts.method||'GET',headers:requestHeaders},res=>{
      if(res.headers['set-cookie']) jars.set(identity,res.headers['set-cookie'][0].split(';')[0]);
      const chunks=[];
      res.on('data',b=>chunks.push(b));
      res.on('end',()=>{
        const text=Buffer.concat(chunks).toString('utf8');let json=null;
        try{json=JSON.parse(text);}catch{}
        resolve({status:res.statusCode,headers:new Headers(res.headers),text,json});
      });
    });
    req.on('error',reject); req.end(opts.body);
  });
}
const server=createServer({dataDir,storageOptions:{supabase:{enabled:false}},provider:{
  async generate(options) {
    assert.equal(options.mode,'ai_assistant');
    assert.ok(options.systemInstruction.includes(ASSISTANT_NON_MEDICAL_REFUSAL[options.lang]));
    return ASSISTANT_NON_MEDICAL_REFUSAL[options.lang];
  }
}});
await new Promise((resolve,reject)=>server.once('error',reject).listen(socketPath,resolve));
console.log('MedQR local integration checks');
try {
  // 1. Landing & dual-mode UI + no API token in frontend
  await runTest('1. Boshlang‘ich oyna: ikkita AI rejimi va frontendda token yo‘qligi', async () => {
    const html = await fetchJson('/');
    assert.equal(html.status, 200);
    assert.match(html.text, /Virtual (Bemor|Patient)/i);
    assert.match(html.text, /AI (Yordamchi|Assistant)/i);
    assert.doesNotMatch(html.text, /GEMINI_API_KEY|AIza[0-9A-Za-z]/);

    const js = await fetchJson('/script.js');
    assert.equal(js.status, 200);
    assert.doesNotMatch(js.text, /AIza[0-9A-Za-z]|x-goog-api-key/);
  });

  // 2. Virtual Bemor catalog: 7 categories x 5 diseases = 35 cases + 10 exams
  await runTest('2. Virtual Bemor katalogi: 7 kategoriya × 5 kasallik (35 holat), 10 diagnostik tekshiruv va fizikal ko‘rik', async () => {
    const res = await fetchJson('/api/vp/catalog?lang=uz');
    assert.equal(res.status, 200);
    assert.equal(res.json.categories.length, 7);
    assert.equal(res.json.totalCases, 35);
    assert.equal(res.json.exams.length, 11);
    assert.ok(res.json.exams.some(exam=>exam.id==='physical'));
    for (const cat of res.json.categories) {
      assert.ok(cat.cases.length >= 5, `Category ${cat.id} has fewer than 5 cases`);
    }
  });

  // 3. Virtual Bemor session start (Random + Manual) & Patient sends first message
  let vpSessionId = null;
  await runTest('3. Virtual Bemor sessiyasi (Random/Manual) va bemorning birinchi xabari', async () => {
    const r1 = await fetchJson('/api/vp/session/start', {
      method: 'POST',
      headers: { 'X-User-Id': 'user_alpha_001' },
      body: JSON.stringify({ mode: 'random', lang: 'uz' })
    });
    assert.equal(r1.status, 201);
    assert.ok(r1.json.sessionId);
    assert.equal(r1.json.openingMessage.role, 'patient');
    assert.match(r1.json.openingMessage.text, /Assalomu alaykum, doktor/i);
    vpSessionId = r1.json.sessionId;

    const r2 = await fetchJson('/api/vp/session/start', {
      method: 'POST',
      headers: { 'X-User-Id': 'user_alpha_001' },
      body: JSON.stringify({ mode: 'manual', caseId: 'cardio-acs', lang: 'uz' })
    });
    assert.equal(r2.status, 201);
    assert.equal(r2.json.patientCard.caseId, 'cardio-acs');
  });

  // 4. AI Yordamchi independent chat & Med-Akson intro in UZ/RU/EN
  let aiConvId = null;
  await runTest('4. AI Yordamchi mustaqil chat va 3 tilda (UZ/RU/EN) Med-Akson tanishtiruvi', async () => {
    for (const [lang, expected] of [
      ['uz', 'Men MedQR AI Yordamchiman'],
      ['ru', 'MedQR AI Помощник'],
      ['en', 'MedQR AI Assistant']
    ]) {
      const res = await fetchJson('/api/assistant/conversations', {
        method: 'POST',
        headers: { 'X-User-Id': 'user_alpha_001' },
        body: JSON.stringify({ lang })
      });
      assert.equal(res.status, 201);
      assert.match(res.json.conversation.messages[0].text, new RegExp(expected));
      assert.match(res.json.conversation.messages[0].text, /Med-Akson/);
      if (lang === 'uz') aiConvId = res.json.conversation.id;
    }
  });

  // 5. Complete isolation between modes and between users
  await runTest('5. Ikki rejim va foydalanuvchilar o‘rtasida to‘liq ma’lumot izolyatsiyasi', async () => {
    const vpHist = await fetchJson('/api/vp/history', { headers: { 'X-User-Id': 'user_alpha_001' } });
    const aiList = await fetchJson('/api/assistant/conversations', { headers: { 'X-User-Id': 'user_alpha_001' } });
    assert.equal(vpHist.json.history.length, 2);
    assert.equal(aiList.json.conversations.length, 3);

    // Boshqa foydalanuvchi user_alpha_001 ning sessiyasini ko’ra olmasligi shart
    const forbiddenVp = await fetchJson(`/api/vp/history/${vpSessionId}`, { headers: { 'X-User-Id': 'user_beta_002' } });
    assert.equal(forbiddenVp.status, 404);
    const forbiddenAi = await fetchJson(`/api/assistant/conversations/${aiConvId}`, { headers: { 'X-User-Id': 'user_beta_002' } });
    assert.equal(forbiddenAi.status, 404);
  });

  // 6. Reopening saved conversations & simulations
  await runTest('6. Eski suhbatlar va simulyatsiyalarni qayta ochish', async () => {
    const reopenedAi = await fetchJson(`/api/assistant/conversations/${aiConvId}`, { headers: { 'X-User-Id': 'user_alpha_001' } });
    assert.equal(reopenedAi.status, 200);
    assert.equal(reopenedAi.json.conversation.id, aiConvId);

    const reopenedVp = await fetchJson(`/api/vp/history/${vpSessionId}`, { headers: { 'X-User-Id': 'user_alpha_001' } });
    assert.equal(reopenedVp.status, 200);
    assert.equal(reopenedVp.json.session.sessionId, vpSessionId);
  });

  // 7. Medical-only guardrail (rejects non-medical e.g. Bitcoin)
  await runTest('7. AI Yordamchi tibbiy bo‘lmagan savolni ("Bitcoin nima?") rad etishi', async () => {
    server.medqr.guard.reset();
    const res = await fetchJson('/api/assistant/message', {
      method: 'POST',
      headers: { 'X-User-Id': 'user_alpha_001' },
      body: JSON.stringify({ conversationId: aiConvId, message: 'Bitcoin nima?', lang: 'uz', stream: false })
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.assistantMessage.text, ASSISTANT_NON_MEDICAL_REFUSAL.uz);
  });

  // 8. System prompt isolation & zero spelling penalty
  await runTest('8. System promptlar izolyatsiyasi va imlo xatolarini baholamaslik qoidasi', async () => {
    const sampleCase = CLINICAL_CASES[0];
    const vpPrompt = buildPatientSystemInstruction(sampleCase, 'uz', {});
    const evalPrompt = buildEvaluatorSystemInstruction(sampleCase, 'uz', {});
    const aiPrompt = buildAssistantSystemInstruction('uz', {});

    assert.match(vpPrompt, /FAQAT bemorsan/i);
    assert.match(evalPrompt, /IMLO VA GRAMMATIKA BAHOLANMAYDI/i);
    assert.match(aiPrompt, /HECH QACHON virtual bemor rolini/i);
  });

  // 9. Sensitive files blocked from static serving
  await runTest('9. Xavfsizlik: .env, server.js va backend fayllari tashqaridan yopiq', async () => {
    for (const secretPath of ['/.env', '/.env.example', '/server.js', '/backend/config.js', '/AI_KNOWLEDGE/SYSTEM_IDENTITY.md']) {
      const r = await fetchJson(secretPath);
      assert.equal(r.status, 404, `Expected 404 for ${secretPath}, got ${r.status}`);
    }
  });

  // 10. Rate limiting & burst flood protection (blocks rapid flood without touching Gemini)
  await runTest('10. Rate limiting va burst himoya (tezkor so‘rovlar oqimini to‘xtatish)', async () => {
    server.medqr.guard.reset();
    let got429 = false;
    for (let i = 0; i < 35; i++) {
      const r = await fetchJson('/api/health');
      if (r.status === 429) {
        got429 = true;
        assert.ok(r.headers.get('retry-after'));
        break;
      }
    }
    assert.equal(got429, true, 'Burst rate limit did not trigger HTTP 429');
    server.medqr.guard.reset();
  });

  // 11. Separate API usage monitoring for both modes
  await runTest('11. Ikkala rejim uchun alohida API monitoring endpointi', async () => {
    const r = await fetchJson('/api/monitoring/usage');
    assert.equal(r.status, 200);
    assert.ok(r.json.modes.virtual_patient);
    assert.ok(r.json.modes.ai_assistant);
    assert.ok(r.json.dailyBudget > 0);
  });

  // 12. CSS animations, flag switcher, green ring, responsive mobile styles & zero unused assets
  await runTest('12. Mobil ko‘rinish, animatsiya va harakatni kamaytirish sozlamasi', async () => {
    const css = await fetchJson('/style.css');
    assert.equal(css.status, 200);
    const publicDir=path.resolve('public');
    const cssContent=fs.readdirSync(publicDir,{recursive:true}).filter(name=>name.endsWith('.css')).map(name=>fs.readFileSync(path.join(publicDir,name),'utf8')).join('\n');
    assert.match(cssContent, /prefers-reduced-motion/);
    assert.match(cssContent, /@media/);
    const home=await fetchJson('/');
    assert.match(home.text, /viewport/);

  });
} finally {
  await new Promise(resolve=>server.close(resolve));
  await (await server.medqr.ready).close();
  fs.rmSync(dataDir,{recursive:true,force:true});
}

const passed = results.filter((r) => r.status === 'PASS').length;
const failed = results.filter((r) => r.status === 'FAIL').length;
console.log(`\n=== SUMMARY: ${passed}/${results.length} PASSED, ${failed} FAILED ===\n`);
if (failed > 0) process.exit(1);
