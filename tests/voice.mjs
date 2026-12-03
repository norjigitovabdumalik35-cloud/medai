import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { createVoiceController } from '../public/voice.js';
import { recordTurn, playCloud } from '../public/voice-cloud.js';
import { speechLanguage, speechSpan } from '../public/speech-language.js';

const tick = () => new Promise(resolve => setImmediate(resolve));
const timeoutLabel = name => name + ' must be released';

function device() {
  let now = 0, nextId = 1, activeTracks = 0, activeContexts = 0, packets = 0;
  const timers = new Map(), frames = new Map(), sockets = [], nodes = new Set();
  const callbacks = { states: [], errors: [], captions: [], turns: [] };
  const document = new EventTarget();
  let worklet;
  class Node {
    constructor() { nodes.add(this); }
    connect() {}
    disconnect() { nodes.delete(this); }
    getFloatTimeDomainData(data) { data.fill(0.04); }
  }
  class Audio {
    destination = {};
    currentTime = 0;
    audioWorklet = { addModule: async () => {} };
    constructor() { activeContexts++; }
    resume = async () => {};
    suspend = async () => {};
    close = async () => { activeContexts--; };
    createAnalyser = () => new Node();
    createMediaStreamSource = () => new Node();
    createBuffer = (_, size, rate) => ({ duration: size / rate, getChannelData: () => new Float32Array(size) });
    createBufferSource = () => Object.assign(new Node(), { start() {}, stop() {} });
  }
  class Socket {
    readyState = 0; bufferedAmount = 0; events = [];
    constructor(url) { assert.equal(url, 'ws://localhost/api/live'); sockets.push(this); }
    send(raw) {
      const event = JSON.parse(raw);
      if (event.type === 'audio') {
        assert.equal(Buffer.from(event.data, 'base64').length, 2560);
        packets++;
      } else this.events.push(event);
    }
    close() { this.readyState = 3; }
    open() { this.readyState = 1; this.onopen(); this.incoming({ type: 'ready' }); }
    incoming(event) { this.onmessage({ data: JSON.stringify(event) }); }
    disconnect() { this.readyState = 3; this.onclose({ code: 1006 }); }
  }
  function makeTrack() {
    activeTracks++;
    let alive = true;
    return { enabled: true, stop() { if (alive) { activeTracks--; alive = false; } } };
  }
  const platform = Object.assign(new EventTarget(), {
    document, performance: { now: () => now }, navigator: { mediaDevices: { getUserMedia: async () => {
      const track = makeTrack();
      return { getAudioTracks: () => [track], getTracks: () => [track] };
    } } }, crypto, fetch: () => { throw Error('unexpected HTTP'); }, btoa, atob,
    location: { href: 'http://localhost/chat' }, WebSocket: Socket, AudioContext: Audio,
    AudioWorkletNode: class extends Node {
      constructor() { super(); this.port = { close() {} }; worklet = this; }
    },
    setTimeout(fn, delay) { const id = nextId++; timers.set(id, { fn, at: now + delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    requestAnimationFrame(fn) { const id = nextId++; frames.set(id, fn); return id; },
    cancelAnimationFrame(id) { frames.delete(id); }
  });
  const controller = createVoiceController({
    getContext: () => ({ mode: 'patient', lang: 'uz', sessionId: 'case-1' }), platform,
    onState: state => callbacks.states.push(state.phase),
    onLiveTranscript: (text, options) => { if (options.final) callbacks.captions.push([options.role, text]); },
    onLiveTurn: msg => callbacks.turns.push(msg), onError: text => callbacks.errors.push(text)
  });
  function advance(ms) {
    now += ms;
    for (const [id, { fn, at }] of [...timers]) {
      if (at <= now) { timers.delete(id); fn(); }
    }
    const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(now));
  }
  function audio(rms) { worklet.port.onmessage({ data: { pcm: new ArrayBuffer(2560), rms } }); }
  function assertClosed() {
    assert.equal(activeTracks, 0, timeoutLabel('capture tracks'));
    assert.equal(activeContexts, 0, timeoutLabel('audio contexts'));
    assert.equal(nodes.size, 0, timeoutLabel('audio nodes'));
    assert.equal(timers.size + frames.size, 0, timeoutLabel('timers and animation frames'));
    assert.ok(sockets.every(s => s.readyState === 3 && !s.onmessage && !s.onclose));
  }
  return { controller, platform, callbacks, sockets, audio, advance, assertClosed, packets: () => packets };
}

test('input worklet emits 16 kHz little-endian PCM at 48 and 44.1 kHz', async () => {
  const source = await readFile(new URL('../public/pcm-worklet.js', import.meta.url), 'utf8');
  for (const sampleRate of [44100, 48000]) {
    let Worklet, bytes = 0, packets = 0;
    const scope = {
      sampleRate, AudioWorkletProcessor: class {
        port = { postMessage({ pcm, rms }) {
          bytes += pcm.byteLength; packets++;
          assert.equal(new DataView(pcm).getInt16(0, true), 16384);
          assert.equal(rms, 0.5);
        } };
      }, registerProcessor(_, value) { Worklet = value; }
    };
    vm.runInNewContext(source, scope);
    const instance = new Worklet();
    for (let offset = 0; offset < sampleRate * 2; offset += 128) {
      const n = Math.min(128, sampleRate * 2 - offset);
      instance.process([[new Float32Array(n).fill(0.5)]]);
    }
    assert.equal(bytes, 64000);
    assert.equal(packets, 25);
  }
});

test('30 virtual minutes of duplex media with mute, pause, interruption, captions and reconnection', async () => {
  const d = device();
  d.controller.toggleConversation(); await tick();
  let ws = d.sockets.at(-1);
  ws.open();
  assert.deepEqual(ws.events[0], { type: 'start', mode: 'patient', lang: 'uz', sessionId: 'case-1' });
  ws.incoming({ type: 'resume', handle: 'scoped-resumption-id' });
  const frameCount = (30 * 60 * 1000) / 80;
  const before = process.cpuUsage();
  const elapsedStart = performance.now();
  for (let i = 0; i < frameCount; i++) {
    d.advance(80); d.audio(i % 100 < 25 ? 0.15 : 0);
    if (i && i % 1000 === 0) {
      ws.incoming({ type: 'transcript', role: 'user', text: 'Savol' });
      ws.incoming({ type: 'transcript', role: 'assistant', text: 'Javob' });
      ws.incoming({ type: 'audio', data: Buffer.alloc(480).toString('base64') });
      assert.equal(d.controller.state.phase, 'speaking');
      d.controller.togglePause(); assert.equal(d.controller.state.phase, 'paused');
      d.controller.togglePause();
      ws.incoming({ type: 'interrupted' });
      const turn = { type: 'turnComplete', turnId: 'turn-' + i, userText: 'Savol', assistantText: 'Javob' };
      ws.incoming(turn); ws.incoming(turn);
    }
    if (i === 5000) {
      d.controller.toggleMic(); assert.ok(d.controller.state.muted);
      const count = d.packets(); d.audio(.2); assert.equal(d.packets(), count);
      d.controller.toggleMic(); assert.equal(d.controller.state.muted, false);
      ws.disconnect(); assert.equal(d.controller.state.phase, 'reconnecting');
      d.advance(351); ws = d.sockets.at(-1); ws.open();
      assert.equal(ws.events[0].resumeHandle, 'scoped-resumption-id');
    }
  }
  const cpu = process.cpuUsage(before);
  console.log(JSON.stringify({ virtualMinutes: 30, packets: d.packets(), elapsedMs: Math.round(performance.now() - elapsedStart), processCpuMs: Math.round((cpu.user + cpu.system) / 1000) }));
  assert.equal(d.packets(), frameCount);
  assert.equal(d.callbacks.captions.length, 44);
  assert.equal(d.callbacks.turns.length, 22);
  assert.deepEqual(d.callbacks.errors, []);
  d.controller.stop(); d.controller.destroy(); d.assertClosed();
});

test('100 microphone permission races and 100 voice starts/stops release all media', async () => {
  const d = device();
  for (let i = 0; i < 100; i++) {
    d.controller.toggleConversation();
    d.controller.stop(); await tick();
    d.assertClosed();
    d.controller.toggleConversation(); await tick(); d.sockets.at(-1).open();
    d.controller.toggleConversation();
    d.assertClosed();
  }
  d.controller.destroy();
});

test('a hidden tab releases capture, playback and reconnection resources', async () => {
  const d = device();
  d.controller.toggleConversation(); await tick();
  d.sockets[0].open();
  d.sockets[0].incoming({ type: 'audio', data: Buffer.alloc(480).toString('base64') });
  d.platform.document.hidden = true;
  d.platform.document.dispatchEvent(new Event('visibilitychange'));
  d.assertClosed();
  d.controller.destroy();
});

test('single-turn cloud dictation releases microphone before upload and returns one transcript', async () => {
  const d = device(), platform = d.platform, states = [], texts = [], calls = [];
  platform.MediaRecorder = class {
    static isTypeSupported(type) { return type === 'audio/webm;codecs=opus'; }
    state = 'inactive';
    start() { this.state = 'recording'; }
    stop() {
      this.state = 'inactive';
      queueMicrotask(() => {
        this.ondataavailable?.({ data: new Blob(['synthetic microphone fixture']) });
        this.onstop?.();
      });
    }
  };
  platform.fetch = async (url, options) => {
    assert.equal(url, '/api/voice/transcribe');
    const body = JSON.parse(options.body);
    assert.equal(body.mimeType, 'audio/webm'); assert.equal(body.lang, 'uz');
    assert.equal(Buffer.from(body.audio, 'base64').toString(), 'synthetic microphone fixture');
    assert.equal(options.headers['Idempotency-Key'], body.requestId);
    calls.push(body.requestId); return Response.json({ text: 'Transkript' });
  };
  const rec = recordTurn(platform, () => ({ lang: 'uz' }), {
    state: s => states.push(s), fail: assert.fail, text: s => texts.push(s)
  });
  await rec.start(); rec.finish(); rec.finish(); await tick();
  assert.deepEqual(texts, ['Transkript']); assert.equal(calls.length, 1);
  assert.ok(states.includes('listening') && states.includes('waiting'));
  rec.close(); d.assertClosed();
});

test('cloud read-aloud pauses, cancels in-flight fetch and releases its playback graph', async () => {
  const d = device(), platform = d.platform, Base = platform.AudioContext, states = [];
  let received, signal, ends = 0;
  platform.AudioContext = class extends Base {
    decodeAudioData = async () => ({ duration: 1 });
  };
  platform.fetch = async (url, options) => {
    assert.equal(url, '/api/voice/speak'); received = JSON.parse(options.body); signal = options.signal;
    return new Response(new Uint8Array(8));
  };
  const play = playCloud(platform, () => ({ lang: 'ru', mode: 'patient', voice: 'female' }), 'Your blood pressure is high.', {
    state: s => states.push(s), level() {}, fail: assert.fail, end: () => ends++
  });
  await play.start();
  assert.equal(received.voice, 'female'); assert.equal(received.lang, 'en');
  play.togglePause(); play.togglePause();
  assert.deepEqual(states, ['waiting', 'speaking', 'paused', 'speaking']);
  play.close(); assert.ok(signal.aborted); assert.equal(ends, 0); d.assertClosed();
  let resolveFetch;
  platform.fetch = (_, opts) => {
    signal = opts.signal;
    return new Promise(resolve => { resolveFetch = resolve; });
  };
  const loading = playCloud(platform, () => ({ lang: 'en' }), 'Second turn', {
    state: s => states.push(s), level() {}, fail: assert.fail, end: () => ends++
  });
  const done = loading.start(); await tick();
  loading.close(); assert.ok(signal.aborted);
  resolveFetch(new Response(new Uint8Array(8))); await done;
  assert.equal(ends, 0); d.assertClosed();
});

test('reply language uses the clinical sentence and preserves ambiguous terms', () => {
  const checks = [
    ['Please check your blood pressure and pulse.', 'uz', 'en'],
    ['У меня болит голова, когда я встаю.', 'en', 'ru'],
    ['Ko‘kragimda og‘riq bor. Nima qilishim kerak?', 'ru', 'uz'],
    ['Қон босимини ўлчанг. Сизда нафас қисиши борми?', 'ru', 'uz'],
    ['Бемор билан суҳбат учун саволлар тайёрланг.', 'en', 'uz'],
    ['Check your blood pressure (артериальное давление).', 'ru', 'en'],
    ['EKG / ECG 120/80 mmHg', 'ru', 'ru'],
    ['NaCl', 'en', 'en']
  ];
  for (const [sentence, fallback, lang] of checks) assert.equal(speechLanguage(sentence, fallback), lang, sentence);
  const mixed = 'Сначала измерьте давление. Qon bosimini tekshiring. Your blood pressure is normal.';
  const parts = []; let offset = 0;
  while (offset < mixed.length) {
    const span = speechSpan(mixed.slice(offset), 'uz');
    assert.ok(span.text.length); parts.push(span); offset += span.text.length;
  }
  assert.deepEqual(parts.map(x => x.lang), ['ru', 'uz', 'en']);
  assert.equal(parts.map(x => x.text).join(''), mixed);
});

test('native fallback switches installed voices across languages inside one reply', () => {
  const platform = Object.assign(new EventTarget(), { document: new EventTarget(), setTimeout, clearTimeout });
  const voices = ['ru-RU','uz-UZ','en-US'].map(lang => ({lang, localService: true}));
  const emitted = [];
  platform.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  platform.speechSynthesis = { getVoices: () => voices, speak: u => emitted.push(u), cancel() {} };
  const voice = createVoiceController({ platform, getLanguage: () => 'ru', onError: assert.fail });
  voice.speak('Your blood pressure is normal. Қон босимини ўлчанг.');
  assert.equal(emitted[0].voice.lang, 'en-US'); assert.equal(emitted[0].lang, 'en-US');
  emitted[0].onend();
  assert.equal(emitted[1].lang, 'uz-UZ'); assert.equal(emitted[1].voice.lang, 'uz-UZ');
  emitted[1].onend(); assert.equal(voice.state.phase, 'idle');
  voice.destroy();
});
