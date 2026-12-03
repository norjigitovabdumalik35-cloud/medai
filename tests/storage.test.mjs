import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import test from 'node:test';
import { createStorage } from '../backend/storage.js';
import { CLINICAL_CATEGORIES, CLINICAL_CASES, EXAMINATION_TYPES, getCaseById, pickRandomCase } from '../backend/data/clinicalCatalog.js';

const local = { supabase: { enabled: false } };
async function fixture(t, options = local) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'medqr-store-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = await createStorage(dir, options);
  t.after(() => store.close());
  return { dir, store };
}
const convo = (id, userId) => ({ id, userId, title: 'Test', language: 'uz', createdAt: '2026-01-04T00:00:00Z',
  updatedAt: '2026-01-04T00:00:00Z', messages: [{role:'user', text:'Test question'}] });

test('existing case material, localized catalog, physical exam and ten tests', () => {
  assert.equal(CLINICAL_CASES.length, 35);
  assert.equal(new Set(CLINICAL_CASES.map(x=>x.id)).size, 35);
  assert.equal(EXAMINATION_TYPES.length, 11);
  for (const cat of CLINICAL_CATEGORIES) {
    const cases = CLINICAL_CASES.filter(c=>c.categoryId === cat.id);
    assert.ok(cases.length >= 5);
    for (const c of cases) for (const lang of ['ru','uz','en']) {
      assert.ok(c.diseaseNames[lang] && c.title[lang] && c.gender[lang]);
    }
    const previous = cases.slice(0,-1).map(c=>c.id);
    assert.equal(pickRandomCase({categoryId:cat.id,excludeIds:previous}).id, cases.at(-1).id);
    assert.equal(pickRandomCase({categoryId:cat.id,excludeIds:cases.map(c=>c.id)}).id, cases.at(-1).id);
  }
  assert.equal(getCaseById('case-cardio-01'), getCaseById('cardio-acs'));
  assert.ok(getCaseById('cardio-acs').profile.kasallik_tarixi.length > 100);
  assert.equal(getCaseById('case-pedia-06').age, 5);
});

test('owner and mode isolation, concurrent edits, restart and private delete', async t => {
  const {dir,store} = await fixture(t);
  await Promise.all([store.saveAssistantConversation(convo('same','student-a')),store.saveVpSession({
    sessionId:'same',userId:'student-b',caseData:getCaseById('cardio-acs'),messages:[],examinations:[]})]);
  assert.equal(await store.getAssistantConversation('same','student-b'),null);
  assert.equal(await store.getVpSession('same','student-a'),null);
  assert.equal(await store.getAssistantConversation('same'),null);
  assert.equal(await store.deleteAssistantConversation('same','student-b'),false);
  const a = await store.getAssistantConversation('same','student-a');
  const b = await store.getAssistantConversation('same','student-a');
  await store.saveAssistantConversation({...a,title:'Committed'});
  await assert.rejects(store.saveAssistantConversation({...b,title:'Stale'}),err=>err.status===409);
  const restored = await createStorage(dir, local);
  assert.equal((await restored.getAssistantConversation('same','student-a')).title,'Committed');
  assert.equal(await restored.deleteAssistantConversation('same','student-a'),true);
  assert.equal(await restored.getAssistantConversation('same','student-a'),null);
  await restored.close();
});

test('legacy archive survives migration, generated ID can be claimed only once', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'medqr-legacy-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const oldId = 'stu_abcd1234mc001234', uid='u-'+'x'.repeat(43), other='u-'+'y'.repeat(43);
  const file = path.join(dir, 'medqr_store.json');
  const original = JSON.stringify({assistantConversations:{old:convo('old',oldId)},virtualPatientSessions:{}});
  await writeFile(file,original);
  const store = await createStorage(dir,local);
  assert.equal(await store.claimLegacy('local-student-default',uid),0);
  assert.equal(await store.claimLegacy(oldId,uid),1);
  assert.equal(await store.claimLegacy(oldId,other),0);
  assert.equal(await store.getAssistantConversation('old',oldId),null);
  assert.equal((await store.getAssistantConversation('old',uid)).title,'Test');
  assert.equal(await readFile(file,'utf8'),original);
  await store.deleteAssistantConversation('old',uid);
  const reopened = await createStorage(dir,local);
  assert.equal((await reopened.listAssistantConversations(oldId)).length,0);
  await reopened.close(); await store.close();
});

test('malformed old history is preserved and startup returns an actionable failure', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'medqr-corrupt-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(dir,{recursive:true});
  const file = path.join(dir,'medqr_store.json');
  await writeFile(file,'broken JSON');
  await assert.rejects(createStorage(dir,local));
  assert.equal(await readFile(file,'utf8'),'broken JSON');
});

test('optional mirror recovers a queued write after restart and propagates deletion', async t => {
  const calls = [], settings = {enabled:true,url:'https://example.invalid', serviceKey:'fixture-only'};
  const offline = async () => new Response(null,{status:503});
  const {dir,store} = await fixture(t,{supabase:settings,fetch:offline});
  await store.saveAssistantConversation(convo('s1','student-a'));
  await store.close();
  const recovered = await createStorage(dir,{supabase:settings,fetch:async (url, req) => {
    calls.push({url:String(url),method:req.method,data:req.body && JSON.parse(req.body)});
    return new Response(null,{status:204});
  }});
  t.after(()=>recovered.close());
  async function synced() {
    for(let i=0;i<100 && recovered.getStorageStats().mirrorPending;i++) await wait(20);
    assert.equal(recovered.getStorageStats().mirrorPending,0);
  }
  await synced();
  assert.equal(calls[0].data.payload.messages.length,1);
  assert.equal(calls[0].data.owner_id,'student-a');
  await recovered.deleteAssistantConversation('s1','student-a');
  await synced();
  assert.equal(calls.at(-1).method,'DELETE');
  assert.match(calls.at(-1).url,/record_id=eq.s1/);
});
