import { speechLanguage, speechSpan } from './speech-language.js';

const maxBytes = 3 * 1024 * 1024;

function post(platform, getContext, path, body, signal) {
  const requestId = platform.crypto.randomUUID();
  return platform.fetch(path, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', signal,
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': requestId, 'X-Request-Id': requestId, 'X-User-Id': getContext().userId || '' },
    body: JSON.stringify({ ...body, requestId })
  }).then(response => {
    if (!response.ok) throw Error('Speech service unavailable');
    return response;
  });
}

// The clock, permission request and HTTP upload all belong to this single turn.
export function recordTurn(platform, getContext, hooks) {
  let stream, recorder, audio, source, analyser, timer, frame, timeout, stopped = false;
  let heard = 0, lastSound = 0, lastPoll = 0, started = 0, total = 0, detecting = false;
  const abort = new AbortController();
  let chunks = [];
  function release() {
    platform.clearTimeout(timer);
    if (frame) platform.cancelAnimationFrame(frame);
    frame = 0;
    if (recorder) {
      recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
      if (recorder.state !== 'inactive') { try { recorder.stop(); } catch {} }
    }
    stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    source?.disconnect(); analyser?.disconnect();
    audio?.close().catch(() => {});
    stream = recorder = source = analyser = audio = null;
  }
  function close() {
    stopped = true; abort.abort(); platform.clearTimeout(timeout); release(); chunks = [];
  }
  function finish() {
    if (recorder?.state === 'recording') {
      recorder.stop();
      hooks.state('waiting');
    }
  }
  function poll(now) {
    if (stopped || !recorder || recorder.state !== 'recording') return;
    if (now - lastPoll >= 80) {
      lastPoll = now;
      analyser.getFloatTimeDomainData(samples);
      let energy = 0;
      for (const sample of samples) energy += sample * sample;
      const speech = energy / samples.length > 0.00026;
      if (speech) {
        heard++; lastSound = now;
        if (!detecting) { detecting = true; hooks.state('detecting'); }
      } else if (heard >= 2 && now - lastSound > 1050) { finish(); return; }
      else if (!heard && now - started > 12000) { hooks.fail('silence'); return; }
    }
    frame = platform.requestAnimationFrame(poll);
  }
  const samples = new Float32Array(512);
  async function start() {
    try {
      const Audio = platform.AudioContext || platform.webkitAudioContext;
      audio = new Audio({ latencyHint: 'interactive' });
      const ready = audio.resume();
      const capture = platform.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }).then(value => {
        if (stopped) value.getTracks().forEach(track => track.stop()); else stream = value;
      });
      await Promise.all([ready, capture]);
      if (stopped) return;
      const mime = ['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus'].find(type => platform.MediaRecorder.isTypeSupported(type));
      if (!mime) { hooks.fail('unsupported'); return; }
      recorder = new platform.MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 64000 });
      source = audio.createMediaStreamSource(stream);
      analyser = audio.createAnalyser(); analyser.fftSize = samples.length;
      source.connect(analyser);
      recorder.ondataavailable = event => {
        if (stopped) return;
        total += event.data.size;
        if (total > maxBytes) { hooks.fail('failure'); return; }
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => { if (!stopped) hooks.fail('microphone'); };
      recorder.onstop = async () => {
        if (stopped) return;
        const blob = new Blob(chunks, { type: mime });
        chunks = []; release();
        if (!blob.size) { hooks.fail('silence'); return; }
        hooks.state('waiting');
        try {
          const bytes = new Uint8Array(await blob.arrayBuffer());
          if (stopped) return;
          let binary = '';
          for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
          timeout = platform.setTimeout(() => abort.abort(), 45000);
          const res = await post(platform, getContext, '/api/voice/transcribe', { audio: platform.btoa(binary), mimeType: mime.split(';')[0], lang: getContext().lang }, abort.signal);
          const result = await res.json();
          if (!stopped) {
            if (typeof result.text === 'string' && result.text.trim()) hooks.text(result.text.trim());
            else hooks.fail('silence');
          }
        } catch { if (!stopped) hooks.fail('service'); }
        finally { platform.clearTimeout(timeout); }
      };
      recorder.start(400);
      hooks.state('listening');
      started = platform.performance.now();
      stream.getTracks().forEach(t => { t.onended = finish; });
      frame = platform.requestAnimationFrame(poll);
      timer = platform.setTimeout(finish, 45000);
    } catch (error) { if (!stopped) hooks.fail(error.name === 'NotAllowedError' ? 'permission' : 'microphone'); }
  }
  return { close, finish, start };
}

export function playCloud(platform, getContext, text, hooks) {
  const replyLang = speechLanguage(text, getContext().lang);
  const Audio = platform.AudioContext || platform.webkitAudioContext;
  const audio = new Audio({ latencyHint: 'interactive' });
  const analyser = audio.createAnalyser(); analyser.fftSize = 256;
  const samples = new Float32Array(256);
  analyser.connect(audio.destination);
  const abort = new AbortController();
  let cursor = 0, frame = 0, lastMeter = 0, deadline, source, paused = false, closed = false;
  function meter(now) {
    frame = 0;
    if (closed || !source || paused) { hooks.level(0); return; }
    if (now - lastMeter >= 48) {
      lastMeter = now;
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const s of samples) sum += s * s;
      hooks.level(Math.min(1, Math.sqrt(sum / samples.length) * 6));
    }
    frame = platform.requestAnimationFrame(meter);
  }
  async function next() {
    if (closed) return;
    if (cursor >= text.length) { hooks.end(); return; }
    try {
      await audio.resume();
      if (closed) return;
      const piece = text.slice(cursor, cursor + 1100);
      const boundary = piece.search(/[.!?](?=[^.!?]*$)/u) + 1;
      const length = cursor + piece.length < text.length ? (boundary > 200 ? boundary : Math.max(piece.lastIndexOf(' '), 1)) : piece.length;
      const span = speechSpan(piece.slice(0, length === 1 ? piece.length : length), replyLang);
      const chunkSize = span.text.length;
      const { voice, mode } = getContext();
      hooks.state('waiting');
      deadline = platform.setTimeout(() => abort.abort(), 45000);
      const res = await post(platform, getContext, '/api/voice/speak', { text: span.text, lang: span.lang, voice: voice || (mode === 'patient' ? 'male' : 'assistant') }, abort.signal);
      const data = await res.arrayBuffer();
      platform.clearTimeout(deadline);
      if (closed) return;
      const buffer = await audio.decodeAudioData(data);
      if (closed) return;
      source = audio.createBufferSource(); source.buffer = buffer; source.connect(analyser);
      source.onended = () => {
        if (closed) return;
        source.disconnect(); source = null; cursor += chunkSize;
        if (frame) platform.cancelAnimationFrame(frame);
        frame = 0; hooks.level(0);
        next();
      };
      source.start(); hooks.state('speaking');
      frame = platform.requestAnimationFrame(meter);
    } catch { if (!closed) hooks.fail(text.slice(cursor)); }
    finally { platform.clearTimeout(deadline); }
  }
  function togglePause() {
    if (closed || !source) return;
    paused = !paused;
    (paused ? audio.suspend() : audio.resume()).catch(() => { if (!closed) hooks.fail(text.slice(cursor)); });
    hooks.state(paused ? 'paused' : 'speaking');
    if (!paused && !frame) frame = platform.requestAnimationFrame(meter);
  }
  function close() {
    closed = true; abort.abort(); platform.clearTimeout(deadline);
    if (frame) platform.cancelAnimationFrame(frame);
    if (source) { source.onended = null; try { source.stop(); } catch {} source.disconnect(); }
    analyser.disconnect(); hooks.level(0); audio.close().catch(() => {});
  }
  return { start: next, togglePause, close };
}
