import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { ROOT_DIR, getSupabaseConfig } from './config.js';

const revision = Symbol('MedQR record revision');
const kinds = ['virtualPatientSessions', 'assistantConversations'];
const keyOf = (kind, id) => kind + '/' + id;
const goodId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id);
const conflict = () => Object.assign(new Error('This conversation changed. Reopen it and try again.'), { status: 409, code: 'VERSION_CONFLICT' });

async function readJson(file) {
  return JSON.parse((await fs.readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
}

async function writeAtomic(file, value) {
  const temp = file + '.' + randomUUID() + '.tmp';
  let handle;
  try {
    handle = await fs.open(temp, 'wx', 0o600);
    await handle.writeFile(JSON.stringify(value));
    await handle.sync();
    await handle.close();
    handle = null;
    await fs.rename(temp, file);
  } finally {
    await handle?.close();
    await fs.rm(temp, { force: true });
  }
}

function preview(kind, record) {
  const m = record.messages || [];
  if (kind === 'assistantConversations') {
    return { id: record.id, title: record.title, language: record.language, createdAt: record.createdAt,
      updatedAt: record.updatedAt, messagesCount: m.length, preview: m.find(x => x.role === 'user')?.text?.slice(0, 80) || '' };
  }
  const c = record.caseData || {};
  return {
    sessionId: record.sessionId, caseId: c.id, diseaseName: c.title, categoryId: c.categoryId,
    categoryName: record.categoryName, patientName: c.patientName, avatar: c.avatar, language: record.language,
    selectionMode: record.selectionMode, createdAt: record.createdAt, updatedAt: record.updatedAt || record.createdAt,
    completedAt: record.completedAt || null, finished: Boolean(record.finished),
    totalScore: record.finalReport?.umumiy_ball ?? record.evaluation?.umumiy_ball ?? 0,
    studentDiagnosis: record.studentDiagnosis || '',
    trueDiagnosis: record.finished ? c.diseaseNames?.[record.language] || c.trueDiagnosis : null,
    messagesCount: m.length, examsCount: record.examinations?.length || 0
  };
}

// Only one local node server should own this data directory. Private transcripts
// stay on disk until an authenticated route asks for a specific conversation.
export async function createStorage(dataDir = process.env.MEDQR_DATA_DIR || path.join(ROOT_DIR, 'data'), options = {}) {
  const root = path.resolve(dataDir);
  const base = path.join(root, 'records-v2');
  const settings = options.supabase || getSupabaseConfig();
  const transport = options.fetch || fetch;
  const meta = new Map(), locks = new Map(), pending = new Set();
  let worker = null, wakeup = null, backoff = 1000, closed = false, syncError = '';
  const fileFor = key => path.join(base, ...key.split('/')) + '.json';
  await Promise.all(kinds.map(kind => fs.mkdir(path.join(base, kind), { recursive: true, mode: 0o700 })));

  // Serialize writes per record. Independent users may write concurrently.
  function locked(key, operation) {
    const next = (locks.get(key) || Promise.resolve()).catch(() => {}).then(operation);
    locks.set(key, next);
    return next.finally(() => { if (locks.get(key) === next) locks.delete(key); });
  }
  function index(key, envelope) {
    const kind = key.split('/')[0];
    meta.set(key, { rev: envelope.rev, owner: envelope.owner,
      mirrored: envelope.mirrored || 0,
      summary: envelope.record ? preview(kind, envelope.record) : null });
    if (envelope.pending || (settings.enabled && envelope.mirrored !== envelope.rev)) pending.add(key);
  }
  for (const kind of kinds) {
    for (const name of await fs.readdir(path.join(base, kind))) {
      if (!name.endsWith('.json')) continue;
      const key = keyOf(kind, name.slice(0, -5));
      // Surface a broken record without replacing it with an empty history.
      const envelope = await readJson(fileFor(key));
      if (!envelope.rev || !envelope.owner) throw new Error('Invalid local conversation record.');
      index(key, envelope);
    }
  }

  async function pushRemote(key) {
    const e = await readJson(fileFor(key));
    const [kind, id] = key.split('/');
    const url = new URL('/rest/v1/medqr_local_records', settings.url);
    const headers = { apikey: settings.serviceKey, Authorization: 'Bearer ' + settings.serviceKey,
      'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' };
    if (e.record) url.searchParams.set('on_conflict', 'kind,record_id');
    else {
      url.searchParams.set('kind', 'eq.' + kind);
      url.searchParams.set('record_id', 'eq.' + id);
    }
    const res = await transport(url, { headers, method: e.record ? 'POST' : 'DELETE',
      body: e.record ? JSON.stringify({ kind, record_id: id, owner_id: e.owner, revision: e.rev, payload: e.record }) : undefined,
      signal: AbortSignal.timeout(8000) });
    await res.body?.cancel();
    if (!res.ok) throw new Error('HTTP ' + res.status);
    await locked(key, async () => {
      if (meta.get(key)?.rev !== e.rev) return;
      if (!e.record) { await fs.rm(fileFor(key), { force: true }); meta.delete(key); }
      else {
        e.pending = false;
        e.mirrored = e.rev;
        await writeAtomic(fileFor(key), e);
        meta.get(key).mirrored = e.rev;
      }
      pending.delete(key);
    });
  }
  function scheduleSync() {
    if (!settings.enabled || closed || worker || wakeup || !pending.size) return;
    worker = (async () => {
      while (!closed && pending.size) {
        const key = pending.values().next().value;
        try { await pushRemote(key); syncError = ''; backoff = 1000; }
        catch (err) {
          syncError = /^HTTP \d{3}$/.test(err.message) ? err.message : 'connection unavailable';
          if (!closed) {
            wakeup = setTimeout(() => { wakeup = null; scheduleSync(); }, backoff);
            wakeup.unref?.();
            backoff = Math.min(60000, backoff * 2);
          }
          break;
        }
      }
    })().finally(() => { worker = null; if (!wakeup) scheduleSync(); });
  }
  function save(kind, value, { imported = false, claimOwner = null } = {}) {
    const id = kind === kinds[0] ? value.sessionId : value.id;
    if (!goodId(id) || !goodId(value.userId)) throw new TypeError('Invalid storage record identifier.');
    const key = keyOf(kind, id);
    return locked(key, async () => {
      const prev = meta.get(key);
      if (imported && prev) return;
      if (prev && ((prev.owner !== value.userId && prev.owner !== claimOwner) || !prev.summary || value[revision] !== prev.rev)) throw conflict();
      if (!prev && value[revision]) throw conflict();
      const e = { rev: (prev?.rev || 0) + 1, owner: value.userId,
        pending: Boolean(settings.enabled || prev?.mirrored || pending.has(key)),
        mirrored: prev?.mirrored || 0, record: { ...value, inFlight: false } };
      await writeAtomic(fileFor(key), e);
      value[revision] = e.rev;
      index(key, e);
      scheduleSync();
    });
  }
  async function get(kind, id, owner) {
    if (!goodId(id) || !goodId(owner)) return null;
    const key = keyOf(kind, id);
    if (meta.get(key)?.owner !== owner || !meta.get(key)?.summary) return null;
    return locked(key, async () => {
      if (meta.get(key)?.owner !== owner || !meta.get(key)?.summary) return null;
      const e = await readJson(fileFor(key));
      e.record[revision] = e.rev;
      return e.record;
    });
  }
  function list(kind, owner) {
    if (!goodId(owner)) return [];
    const items = [];
    for (const [key, item] of meta) if (item.summary && item.owner === owner && key.startsWith(kind + '/')) items.push(item.summary);
    return items.sort((a,b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
  }
  async function remove(kind, id, owner) {
    if (!goodId(id) || !goodId(owner)) return false;
    const key = keyOf(kind,id);
    return locked(key, async () => {
      const prev = meta.get(key);
      if (!prev?.summary || prev.owner !== owner) return false;
      if (settings.enabled || prev.mirrored || pending.has(key)) {
        const e = {rev: prev.rev + 1, owner, pending: true, record: null};
        await writeAtomic(fileFor(key), e);
        index(key,e);
        scheduleSync();
      } else { await fs.rm(fileFor(key)); meta.delete(key); }
      return true;
    });
  }
  const marker = path.join(base, 'imported-v1');
  let imported = true;
  try { await fs.access(marker); } catch (err) { if (err.code !== 'ENOENT') throw err; imported = false; }
  if (!imported) {
    let legacy;
    try { legacy = await readJson(path.join(root, 'medqr_store.json')); }
    catch (err) { if (err.code !== 'ENOENT') throw err; }
    if (legacy) {
      for (const kind of kinds) for (const record of Object.values(legacy[kind] || {})) await save(kind, record, {imported: true});
      // The original store remains intact as an offline recovery copy.
      await writeAtomic(marker, { importedAt: new Date().toISOString() });
    }
  }
  scheduleSync();

  async function claimLegacy(oldId, newOwner) {
    if (!/^stu_[a-z0-9]{16,18}$/.test(oldId) || !/^u-[A-Za-z0-9_-]{43}$/.test(newOwner)) return 0;
    return locked('claim/' + oldId, async () => {
      let count = 0;
      for (const [key, m] of meta) {
        if (m.owner !== oldId || !m.summary) continue;
        const [kind,id] = key.split('/');
        const record = await get(kind,id,oldId);
        if (!record) continue;
        record.userId = newOwner;
        await save(kind, record, { claimOwner:oldId });
        count++;
      }
      return count;
    });
  }
  return {
    getVpSession: (id,uid) => get(kinds[0],id,uid),
    saveVpSession: v => save(kinds[0],v),
    listVpHistory: uid => list(kinds[0],uid),
    getVpRecentCaseIds: (uid,limit = 10) => list(kinds[0],uid).slice(0,limit).map(x => x.caseId),
    getAssistantConversation: (id,uid) => get(kinds[1],id,uid),
    saveAssistantConversation: v => save(kinds[1],v),
    listAssistantConversations: uid => list(kinds[1],uid),
    deleteAssistantConversation: (id,uid) => remove(kinds[1],id,uid),
    getStorageStats: () => ({ backend: settings.enabled ? 'local+supabase' : 'local_json',
      vpSessionsCount: [...meta].filter(([k,v])=>v.summary && k.startsWith(kinds[0]+'/')).length,
      assistantConversationsCount: [...meta].filter(([k,v])=>v.summary && k.startsWith(kinds[1]+'/')).length,
      mirrorPending: pending.size, mirrorStatus: settings.enabled ? syncError || (pending.size ? 'syncing' : 'idle') : 'disabled' }),
    claimLegacy,
    async flush() { await Promise.all([...locks.values()]); },
    async close() { closed = true; clearTimeout(wakeup); await worker; await Promise.all([...locks.values()]); }
  };
}

// Keep existing import paths for local utilities and the server's default store.
let defaultStore;
const defaultMethod = name => async (...args) => {
  defaultStore ||= createStorage();
  return (await defaultStore)[name](...args);
};
export const getVpSession = defaultMethod('getVpSession');
export const saveVpSession = defaultMethod('saveVpSession');
export const listVpHistory = defaultMethod('listVpHistory');
export const getVpRecentCaseIds = defaultMethod('getVpRecentCaseIds');
export const getAssistantConversation = defaultMethod('getAssistantConversation');
export const saveAssistantConversation = defaultMethod('saveAssistantConversation');
export const listAssistantConversations = defaultMethod('listAssistantConversations');
export const deleteAssistantConversation = defaultMethod('deleteAssistantConversation');
export const getStorageStats = defaultMethod('getStorageStats');
export const claimLegacy = defaultMethod('claimLegacy');
