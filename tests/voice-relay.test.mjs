import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import WebSocket, { WebSocketServer } from '../vendor/ws/wrapper.mjs';
import { createServer } from '../server.js';

const local = 'http://localhost';
function channel() {
  return process.platform === 'win32' ? '\\\\.\\pipe\\medqr-' + randomUUID() : path.join(os.tmpdir(), randomUUID() + '.sock');
}
function httpJson(socketPath, url, cookie, body) {
  const raw = body && JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = http.request({
      agent: false, socketPath, path: url, method: raw ? 'POST' : 'GET',
      headers: { host: 'localhost', origin: local, ...(cookie ? { cookie } : {}),
        ...(raw ? { 'content-type': 'application/json', 'idempotency-key': randomUUID() } : {}) }
    }, async res => {
      try {
        const data = []; for await (const part of res) data.push(part);
        resolve({ status: res.statusCode, json: JSON.parse(Buffer.concat(data)), cookie: res.headers['set-cookie']?.[0].split(';')[0] });
      } catch (error) { reject(error); }
    });
    req.on('error', reject); req.end(raw);
  });
}
function dial(pipe, pathname, headers) {
  return new WebSocket('ws://localhost' + pathname, {
    createConnection: () => net.connect(pipe), headers: { origin: local, ...headers }
  });
}
function mailbox(ws) {
  const pending = [], messages = [];
  ws.on('message', raw => {
    const msg = JSON.parse(raw);
    const index = pending.findIndex(job => job.test(msg));
    if (index < 0) messages.push(msg); else pending.splice(index, 1)[0].resolve(msg);
  });
  return test => {
    const index = messages.findIndex(test);
    if (index >= 0) return Promise.resolve(messages.splice(index, 1)[0]);
    return new Promise((resolve, reject) => {
      const job = { test, resolve: value => { clearTimeout(timer); resolve(value); } };
      const timer = setTimeout(() => {
        const i = pending.indexOf(job); if (i >= 0) pending.splice(i, 1);
        reject(Error('Timed out waiting for WebSocket fixture event'));
      }, 3500);
      pending.push(job);
    });
  };
}
async function open(server, pipe) {
  const ready = once(server, 'listening'); server.listen(pipe); await ready;
}
async function close(server) {
  await new Promise(resolve => server.close(resolve));
}

test('Node WebSocket upgrade, scoped resumption, real bidirectional wire and persisted voice turns', { timeout: 25000 }, async t => {
  const localPipe = channel(), providerPipe = channel();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'medqr-relay-'));
  const gateway = http.createServer();
  const upstream = new WebSocketServer({ server: gateway });
  const setups = [], clients = new Set();
  let currentFixture, readFixture;
  upstream.on('connection', sock => {
    currentFixture = sock;
    readFixture = mailbox(sock);
    sock.on('message', raw => {
      const msg = JSON.parse(raw);
      if (msg.setup) { setups.push(msg.setup); sock.send(JSON.stringify({ setupComplete: {} })); }
    });
  });
  const server = createServer({
    dataDir: dir,
    storageOptions: { supabase: { enabled: false } },
    limits: { ipBurst: 200, userBurst: 100, endpointBurst: 80 },
    voice: { upstreamFactory: () => dial(providerPipe, '/gemini-live-fixture') }
  });
  await open(gateway, providerPipe);
  await open(server, localPipe);
  t.after(async () => {
    for (const socket of clients) socket.terminate();
    for (const socket of upstream.clients) socket.terminate();
    upstream.close();
    await Promise.all([close(gateway), close(server)]);
    await fs.rm(dir, { recursive: true, force: true });
  });
  const cookie = (await httpJson(localPipe, '/api/health')).cookie;
  const other = (await httpJson(localPipe, '/api/health')).cookie;
  assert.ok(cookie && other && cookie !== other);
  const createChat = async owner => {
    const created = await httpJson(localPipe, '/api/assistant/conversations', owner, { lang: 'en' });
    assert.equal(created.status, 201); return created.json.conversation.id;
  };
  const conversationId = await createChat(cookie), otherChat = await createChat(other);
  for (const headers of [{ cookie, origin: 'http://other.invalid' }, {}]) {
    const socket = dial(localPipe, '/api/live', headers);
    const [error] = await once(socket, 'error'); assert.match(error.message, /403/);
  }
  async function start(owner, args) {
    const socket = dial(localPipe, '/api/live', { cookie: owner });
    clients.add(socket); socket.on('close', () => clients.delete(socket));
    const read = mailbox(socket);
    await once(socket, 'open');
    socket.send(JSON.stringify({ type: 'start', ...args }));
    return { socket, read, send: msg => socket.send(JSON.stringify(msg)), event: type => read(msg => msg.type === type) };
  }
  async function end(channel) {
    const closed = once(channel.socket, 'close');
    channel.send({ type: 'end' });
    await closed;
    await new Promise(resolve => setTimeout(resolve, 15));
  }
  const denied = await start(other, { mode: 'assistant', conversationId });
  assert.equal((await denied.event('error')).code, 'VOICE_SESSION');
  assert.equal(setups.length, 0);
  const args = { mode: 'assistant', conversationId, lang: 'en' };
  const client = await start(cookie, args);
  await client.event('ready');
  assert.equal(setups[0].generationConfig.responseModalities[0], 'AUDIO');
  const sendProvider = msg => currentFixture.send(JSON.stringify(msg));
  const pcm = Buffer.alloc(2560, 3).toString('base64');
  client.send({ type: 'audio', data: pcm });
  const upstreamMessage = await readFixture(msg => !!msg.realtimeInput?.audio);
  assert.equal(upstreamMessage.realtimeInput.audio.data, pcm);
  assert.equal(upstreamMessage.realtimeInput.audio.mimeType, 'audio/pcm;rate=16000');
  client.send({ type: 'audioEnd' });
  await readFixture(msg => msg.realtimeInput?.audioStreamEnd === true);
  sendProvider({ serverContent: { inputTranscription: { text: 'Fixture question' }, outputTranscription: { text: 'Fixture response' },
    modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm } }] }, turnComplete: true } });
  assert.equal((await client.event('audio')).data, pcm);
  assert.equal((await client.event('transcript')).role, 'user');
  assert.equal((await client.event('transcript')).role, 'assistant');
  await client.event('turnComplete');
  const saved = await httpJson(localPipe, '/api/assistant/conversations/' + conversationId, cookie);
  assert.deepEqual(saved.json.conversation.messages.slice(-2).map(m => [m.role, m.text]), [['user','Fixture question'],['assistant','Fixture response']]);
  sendProvider({ sessionResumptionUpdate: { resumable: true, newHandle: 'provider-fixture-only' } });
  const relayHandle = (await client.event('resume')).handle;
  assert.notEqual(relayHandle, 'provider-fixture-only');
  sendProvider({ serverContent: { inputTranscription: { text: 'Next question' }, outputTranscription: { text: 'Partial' }, interrupted: true } });
  await client.event('interrupted'); assert.ok((await client.event('turnComplete')).interrupted);
  const dropped = once(client.socket, 'close');
  sendProvider({ goAway: { timeLeft: '1s' } });
  await client.event('reconnect'); await dropped;
  const resumed = await start(cookie, { ...args, resumeHandle: relayHandle });
  await resumed.event('ready'); assert.equal(setups.at(-1).sessionResumption.handle, 'provider-fixture-only'); await end(resumed);
  const foreign = await start(other, { mode: 'assistant', conversationId: otherChat, resumeHandle: relayHandle });
  await foreign.event('ready'); assert.equal(setups.at(-1).sessionResumption.handle, undefined); await end(foreign);
  const created = await httpJson(localPipe, '/api/vp/session/start', cookie, { mode: 'random', lang: 'en' });
  assert.ok(created.json.sessionId);
  const patient = await start(cookie, { mode: 'patient', sessionId: created.json.sessionId, resumeHandle: relayHandle });
  await patient.event('ready'); assert.equal(setups.at(-1).sessionResumption.handle, undefined);
  assert.notDeepEqual(setups.at(-1).systemInstruction, setups[0].systemInstruction);
  sendProvider({ serverContent: { inputTranscription: { text: 'How are you?' }, outputTranscription: { text: 'I feel unwell.' }, turnComplete: true } });
  await patient.event('turnComplete');
  await end(patient);
  const detail = await httpJson(localPipe, '/api/vp/history/' + created.json.sessionId, cookie);
  assert.deepEqual(detail.json.session.messages.slice(-2).map(m => m.role), ['doctor','patient']);
});
