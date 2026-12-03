// The relay owns Gemini credentials, model choice, session ownership and turn
// persistence. Only user media and the current MedQR session ID leave this tab.
export function makeLiveSession(platform, context, hooks) {
  const Audio = platform.AudioContext || platform.webkitAudioContext;
  const audio = new Audio({ latencyHint: 'interactive' });
  const analyser = audio.createAnalyser();
  analyser.fftSize = 256;
  analyser.connect(audio.destination);
  const meter = new Float32Array(analyser.fftSize);
  const sources = new Set();
  const timeouts = new Set();
  const delivered = new Set();
  let ws, stream, mic, worklet, socketReady = false, disposed = false;
  let muted = false, paused = false, retry = 0, handle = '', resumePossible = false;
  let lastMeter = 0, frame = 0, nextStart = 0, lastSpeech = 0;
  let userText = '', assistantText = '';

  const later = (fn, ms) => {
    const id = platform.setTimeout(() => { timeouts.delete(id); if (!disposed) fn(); }, ms);
    timeouts.add(id);
    return id;
  };
  const clear = id => { platform.clearTimeout(id); timeouts.delete(id); };
  function publish(phase) { if (!disposed) hooks.state(phase, muted); }
  function idle() {
    publish(paused ? 'paused' : !socketReady || !stream ? 'starting' : muted ? 'muted' : 'listening');
  }
  function send(event) {
    if (ws?.readyState === 1) { ws.send(JSON.stringify(event)); return true; }
    return false;
  }
  function complete(msg) {
    const question = (msg.userText ?? userText).trim();
    const reply = (msg.assistantText ?? assistantText).trim();
    userText = assistantText = '';
    if (msg.turnId) {
      if (delivered.has(msg.turnId)) return;
      if (delivered.size >= 128) delivered.delete(delivered.values().next().value);
      delivered.add(msg.turnId);
    }
    if (question) hooks.caption(question, { role: 'user', final: true, conversation: true });
    if (reply) hooks.caption(reply, { role: 'assistant', final: true, conversation: true });
    hooks.turn(msg);
  }
  function mouth(now) {
    frame = 0;
    if (!sources.size || disposed || paused) { hooks.level(0); return; }
    if (now - lastMeter >= 48) {
      lastMeter = now;
      analyser.getFloatTimeDomainData(meter);
      let sum = 0;
      for (const sample of meter) sum += sample * sample;
      hooks.level(Math.min(1, Math.sqrt(sum / meter.length) * 6));
    }
    frame = platform.requestAnimationFrame(mouth);
  }
  function flushAudio() {
    for (const source of sources) {
      source.onended = null;
      try { source.stop(); } catch { /* already ended */ }
      source.disconnect();
    }
    sources.clear();
    nextStart = 0;
    if (frame) platform.cancelAnimationFrame(frame);
    frame = 0;
    hooks.level(0);
  }
  function enqueue(encoded) {
    if (typeof encoded !== 'string' || encoded.length > 1048576) throw Error();
    const raw = platform.atob(encoded);
    if (!raw.length || raw.length % 2 !== 0) throw Error();
    if (nextStart - audio.currentTime > 90 || sources.size >= 2400) throw Error();
    const buffer = audio.createBuffer(1, raw.length / 2, 24000);
    const out = buffer.getChannelData(0);
    for (let i = 0; i < out.length; i++) {
      const value = raw.charCodeAt(i * 2) | raw.charCodeAt(i * 2 + 1) << 8;
      out[i] = (value >= 32768 ? value - 65536 : value) / 32768;
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(analyser);
    const wasEmpty = sources.size === 0;
    sources.add(source);
    source.onended = () => {
      source.disconnect();
      sources.delete(source);
      if (!sources.size && !disposed) idle();
    };
    const at = Math.max(nextStart, audio.currentTime + 0.012);
    nextStart = at + buffer.duration;
    source.start(at);
    if (wasEmpty && !paused) publish('speaking');
    if (!frame && !paused) frame = platform.requestAnimationFrame(mouth);
  }
  function detachSocket() {
    if (ws) ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
    try { ws?.close(1000); } catch { /* already closed */ }
    ws = null;
    socketReady = false;
  }
  function reconnect() {
    detachSocket();
    flushAudio();
    // Partial turns cannot safely be replayed into a new upstream session.
    if (!resumePossible) { userText = assistantText = ''; }
    if (++retry > 4) { hooks.fail('network'); return; }
    publish('reconnecting');
    later(connect, [350, 800, 1500, 3000][retry - 1]);
  }
  function connect() {
    if (disposed) return;
    try {
      const endpoint = new URL('/api/live', platform.location.href);
      endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new platform.WebSocket(endpoint.href);
    } catch { hooks.fail('network'); return; }
    const current = ws;
    const deadline = later(() => { if (current === ws && !socketReady) reconnect(); }, 16000);
    ws.onopen = () => {
      if (current !== ws) return;
      const { mode, lang, conversationId, sessionId, userId } = context();
      send({ type: 'start', mode, lang, conversationId, sessionId, userId, resumeHandle: handle || undefined });
    };
    ws.onmessage = event => {
      if (disposed || current !== ws) return;
      try {
        const msg = JSON.parse(event.data);
        switch (msg.type) {
          case 'ready':
            clear(deadline);
            socketReady = true;
            later(() => { if (current === ws && socketReady) retry = 0; }, 12000);
            idle();
            break;
          case 'resume':
            handle = typeof msg.handle === 'string' ? msg.handle : '';
            resumePossible = !!handle;
            break;
          case 'audio': enqueue(msg.data); break;
          case 'transcript':
            if (typeof msg.text !== 'string') break;
            if (msg.role === 'user') userText += msg.text;
            else if (msg.role === 'assistant') assistantText += msg.text;
            else break;
            if (userText.length + assistantText.length > 65536) throw Error();
            hooks.caption(msg.role === 'user' ? userText : assistantText, { role: msg.role, final: false, conversation: true });
            break;
          case 'interrupted':
            flushAudio();
            idle();
            break;
          case 'turnComplete':
            complete(msg);
            if (!sources.size) idle();
            break;
          case 'reconnect': clear(deadline); reconnect(); break;
          case 'error':
            clear(deadline);
            if (msg.retryable) reconnect(); else hooks.fail('service');
            break;
        }
      } catch { hooks.fail('failure'); }
    };
    ws.onerror = () => {}; // onclose classifies the failure once.
    ws.onclose = event => {
      clear(deadline);
      if (current !== ws || disposed) return;
      if ([1008, 1009, 4001, 4003].includes(event.code)) hooks.fail('service'); else reconnect();
    };
  }
  async function start() {
    try {
      // Initiate context activation and microphone permission in the click turn.
      const resume = audio.resume();
      const capture = platform.navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false
      }).then(value => {
        if (disposed) { value.getTracks().forEach(t => t.stop()); return; }
        stream = value;
        stream.getAudioTracks().forEach(t => { t.enabled = !muted; });
      });
      await Promise.all([resume, capture, audio.audioWorklet.addModule(new URL('./pcm-worklet.js', import.meta.url))]);
      if (disposed) return;
      mic = audio.createMediaStreamSource(stream);
      worklet = new platform.AudioWorkletNode(audio, 'medqr-mic', { numberOfInputs: 1, numberOfOutputs: 0 });
      mic.connect(worklet);
      worklet.port.onmessage = ({ data }) => {
        if (disposed || !socketReady || muted || paused || ws?.readyState !== 1) return;
        if (ws.bufferedAmount > 256 * 1024) { reconnect(); return; }
        if (!sources.size && data.rms > 0.022) {
          if (!lastSpeech) publish('detecting');
          lastSpeech = platform.performance.now();
        } else if (lastSpeech && !sources.size && platform.performance.now() - lastSpeech > 650) {
          lastSpeech = 0; idle();
        }
        const bytes = new Uint8Array(data.pcm);
        send({ type: 'audio', data: platform.btoa(String.fromCharCode(...bytes)) });
      };
      stream.getAudioTracks().forEach(track => {
        track.onended = () => { if (!disposed) hooks.fail('microphone'); };
      });
      connect();
    } catch (error) {
      if (!disposed) hooks.fail(error.name === 'NotAllowedError' ? 'permission' : 'microphone');
    }
  }
  function toggleMute() {
    muted = !muted;
    stream?.getAudioTracks().forEach(t => { t.enabled = !muted; });
    if (muted && socketReady) send({ type: 'audioEnd' });
    if (sources.size && !paused) publish('speaking'); else idle();
    return muted;
  }
  function togglePause() {
    if (!sources.size) return;
    paused = !paused;
    if (paused) { if (socketReady) send({ type: 'audioEnd' }); hooks.level(0); }
    (paused ? audio.suspend() : audio.resume()).catch(() => { if (!disposed) hooks.fail('playback'); });
    publish(paused ? 'paused' : 'speaking');
    if (!paused && !frame) frame = platform.requestAnimationFrame(mouth);
  }
  function close() {
    if (disposed) return;
    disposed = true;
    for (const id of timeouts) platform.clearTimeout(id);
    timeouts.clear();
    try { send({ type: 'end' }); } catch { /* closed while sending */ }
    detachSocket();
    if (worklet) { worklet.port.onmessage = null; worklet.port.close(); worklet.disconnect(); }
    mic?.disconnect();
    stream?.getTracks().forEach(track => { track.onended = null; track.stop(); });
    flushAudio();
    analyser.disconnect();
    audio.close().catch(() => {});
    userText = assistantText = handle = '';
    delivered.clear();
  }
  return { start, close, toggleMute, togglePause };
}
