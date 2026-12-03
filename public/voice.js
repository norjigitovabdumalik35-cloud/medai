import { makeLiveSession } from './voice-live.js';
import { recordTurn, playCloud } from './voice-cloud.js';
import { speechLanguage, speechSpan } from './speech-language.js';

const locales = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' };

const messages = {
  uz: {
    service: 'Ovoz xizmati hozir javob bermayapti. Matnli chatdan foydalanishingiz yoki qayta urinishingiz mumkin.',
    unsupported: 'Bu brauzer ovozni matnga aylantirishni qo‘llamaydi. Xabarni yozib yuborishingiz mumkin.',
    playback: 'O‘qib berish uchun qurilmangizda mos ovoz mavjudligini tekshiring.',
    permission: 'Mikrofondan foydalanish uchun brauzerda ruxsat bering.',
    microphone: 'Mikrofon topilmadi yoki boshqa dastur undan foydalanyapti.',
    network: 'Ovozni aniqlash xizmati bilan aloqa uzildi. Mikrofonni bosib qayta urining.',
    language: 'Ovozni aniqlash xizmati tanlangan tilni qo‘llamaydi.',
    silence: 'Ovoz aniqlanmadi. Qayta gapirish uchun mikrofonni bosing.',
    failure: 'Ovozni aniqlash to‘xtadi. Mikrofonni bosib qayta urining.'
  },
  ru: {
    service: 'Голосовой сервис недоступен. Можно продолжить в текстовом чате или попробовать ещё раз.',
    unsupported: 'Этот браузер не поддерживает распознавание речи. Можно отправить текст.',
    playback: 'Проверьте, установлен ли голос для выбранного языка.',
    permission: 'Разрешите браузеру использовать микрофон.',
    microphone: 'Микрофон недоступен или занят другим приложением.',
    network: 'Связь со службой распознавания речи потеряна. Нажмите микрофон для повтора.',
    language: 'Служба распознавания не поддерживает выбранный язык.',
    silence: 'Речь не обнаружена. Нажмите микрофон, чтобы повторить.',
    failure: 'Распознавание речи остановлено. Нажмите микрофон для повтора.'
  },
  en: {
    service: 'The voice service is unavailable. You can use text chat or try again.',
    unsupported: 'This browser does not support speech recognition. You can type your message.',
    playback: 'Check that a voice for the selected language is installed on your device.',
    permission: 'Allow microphone access in your browser to use voice input.',
    microphone: 'The microphone is unavailable or in use by another application.',
    network: 'The speech service disconnected. Tap the microphone to retry.',
    language: 'The speech service does not support the selected language.',
    silence: 'No speech detected. Tap the microphone to try again.',
    failure: 'Speech recognition stopped. Tap the microphone to retry.'
  }
};

const recognitionErrors = {
  'not-allowed': 'permission',
  'service-not-allowed': 'permission',
  'audio-capture': 'microphone',
  network: 'network',
  'language-not-supported': 'language',
  'no-speech': 'silence'
};

// Keep just one native utterance queued. Short phrases also avoid long-utterance
// limits on platform speech engines. Use code points at a hard break.
function nextChunk(text, start) {
  const limit = 200;
  const piece = text.slice(start, start + limit);
  if (start + piece.length >= text.length) return piece;
  const phrase = /^.{1,199}[.!?。！？](?=\s|$)/u.exec(piece);
  if (phrase) return phrase[0];
  const word = Math.max(piece.lastIndexOf(' '), piece.lastIndexOf('\n'));
  if (word > 0) return piece.slice(0, word + 1);
  return /[\uD800-\uDBFF]$/.test(piece) ? piece.slice(0, -1) : piece;
}

function speechText(text) {
  return String(text || '')
    .replace(/!?(?:\[([^\]]+)\])\([^)]*\)/g, '$1')
    .replace(/^[#>]+\s*/gm, '')
    .replace(/[*`|]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

export function createVoiceController({
  getLanguage = () => 'uz', getContext = () => ({}), onTranscript = () => {}, onState = () => {},
  onLiveTranscript = () => {}, onLiveTurn = () => {}, onLevel = () => {},
  onError = () => {}, platform = globalThis
} = {}) {
  const Recognition = platform.SpeechRecognition || platform.webkitSpeechRecognition;
  const Utterance = platform.SpeechSynthesisUtterance;
  const synthesis = platform.speechSynthesis;
  const doc = platform.document;
  const webAudio = platform.AudioContext || platform.webkitAudioContext;
  const cloudAudio = !!(webAudio && platform.fetch && platform.crypto?.randomUUID);
  const hasMic = !!platform.navigator?.mediaDevices?.getUserMedia;
  const cloudRecord = cloudAudio && hasMic && !!platform.MediaRecorder;
  const canLive = !!(hasMic && webAudio && platform.WebSocket && platform.AudioWorkletNode);
  const nativeSpeak = !!synthesis && typeof Utterance === 'function';
  const capabilities = { canListen: cloudRecord || !!Recognition, canSpeak: cloudAudio || nativeSpeak, canLive };
  let phase = 'idle';
  let conversation = false;
  let activeRecognition = null;
  let activeUtterance = null;
  let boundaryTimer;
  let playback = null;
  let disposed = false;
  let live = null, recording = null, cloud = null, muted = false;

  function state() { return { phase, conversation, live: !!live, muted, ...capabilities }; }
  function context() { return { lang: language(), ...getContext() }; }
  function releaseCloud() { cloud?.close(); cloud = null; }
  function releaseRecording() { recording?.close(); recording = null; }
  function releaseLive() { live?.close(); live = null; muted = false; }
  function emit(next) {
    phase = next;
    if (!disposed) onState(state());
  }
  function language() { return String(getLanguage()).toLowerCase().split(/[-_]/)[0]; }
  function inform(key) { onError((messages[language()] || messages.uz)[key]); }

  // The native recognizer owns its audio stream. Detach all callbacks before
  // aborting so a late end/result cannot submit or restart a previous session.
  function releaseRecognition(abort = true) {
    const rec = activeRecognition;
    if (!rec) return;
    activeRecognition = null;
    rec.onstart = rec.onspeechstart = rec.onspeechend = rec.onresult = rec.onerror = rec.onend = null;
    if (abort) { try { rec.abort(); } catch { /* already closed */ } }
  }
  function releaseUtterance() {
    const utterance = activeUtterance;
    if (!utterance) return;
    activeUtterance = null;
    platform.clearTimeout(boundaryTimer);
    boundaryTimer = undefined;
    onLevel(0);
    utterance.onstart = utterance.onend = utterance.onerror = utterance.onboundary = null;
    utterance.onpause = utterance.onresume = null;
  }
  function releasePlayback() {
    const owned = !!playback;
    playback = null;
    releaseUtterance();
    if (owned) {
      synthesis.cancel();
      if (synthesis.paused) synthesis.resume();
    }
  }
  function stop() {
    releaseLive(); releaseRecording(); releaseCloud();
    releaseRecognition();
    releasePlayback();
    conversation = false;
    emit('idle');
  }
  function fail(key) {
    stop();
    if (!disposed) inform(key);
    return false;
  }

  function listen() {
    if (disposed || doc?.hidden) return false;
    if (!capabilities.canListen) return fail('unsupported');
    releasePlayback(); releaseCloud(); releaseRecording();
    releaseRecognition();
    if (cloudRecord) {
      recording = recordTurn(platform, context, {
        state: emit, fail,
        text: value => {
          releaseRecording();
          emit(conversation ? 'waiting' : 'idle');
          onTranscript(value, { final: true, conversation });
        }
      });
      emit('starting');
      recording.start();
      return true;
    }
    try {
      const rec = new Recognition();
      activeRecognition = rec;
      rec.lang = locales[language()] || locales.uz;
      rec.continuous = false;
      rec.interimResults = true;
      const current = () => !disposed && activeRecognition === rec;
      rec.onstart = () => { if (current()) emit('listening'); };
      rec.onspeechstart = () => { if (current()) emit('detecting'); };
      rec.onspeechend = () => { if (current()) emit('listening'); };
      rec.onresult = event => {
        if (!current()) return;
        const results = Array.from(event.results);
        const text = results.map(result => result[0]?.transcript || '').join(' ').trim();
        if (!text) return;
        const final = results.every(result => result.isFinal);
        if (final) {
          releaseRecognition();
          emit(conversation ? 'waiting' : 'idle');
        } else if (phase !== 'detecting') {
          emit('detecting');
        }
        onTranscript(text, { final, conversation });
      };
      rec.onerror = event => {
        if (current()) fail(recognitionErrors[event.error] || 'failure');
      };
      rec.onend = () => {
        if (!current()) return;
        releaseRecognition(false);
        fail('silence');
      };
      emit('starting');
      rec.start();
      return true;
    } catch {
      return fail('microphone');
    }
  }

  function speak(text, localOnly = false) {
    if (disposed || doc?.hidden) return false;
    if (!capabilities.canSpeak || (localOnly && !nativeSpeak)) return fail('playback');
    if (live) { releaseLive(); conversation = false; }
    releaseCloud(); releaseRecording();
    releaseRecognition();
    releasePlayback();
    const content = speechText(text);
    if (!content) {
      if (conversation) return listen();
      emit('idle');
      return false;
    }
    if (cloudAudio && !localOnly) {
      try {
        cloud = playCloud(platform, context, content, {
          state: emit, level: onLevel,
          end: () => {
            releaseCloud();
            if (conversation) listen(); else emit('idle');
          },
          fail: remaining => { releaseCloud(); if (nativeSpeak) speak(remaining, true); else fail('service'); }
        });
        emit('waiting');
        cloud.start();
        return true;
      } catch { if (!nativeSpeak) return fail('playback'); }
    }
    try {
      const lang = speechLanguage(content, context().lang);
      const candidates = synthesis.getVoices?.() || [];
      const job = { text: content, cursor: 0, lang };
      playback = job;
      emit('waiting');
      function enqueue() {
        if (disposed || playback !== job) return;
        if (job.cursor >= job.text.length) {
          playback = null;
          if (conversation) listen(); else emit('idle');
          return;
        }
        try {
          const chunk = speechSpan(nextChunk(job.text, job.cursor), job.lang);
          job.cursor += chunk.text.length;
          const utterance = new Utterance(chunk.text);
          activeUtterance = utterance;
          utterance.lang = locales[chunk.lang];
          const matching = candidates.filter(v => v.lang.toLowerCase().split(/[-_]/)[0] === chunk.lang);
          const voice = matching.find(v => v.localService) || matching[0];
          if (voice) utterance.voice = voice;
          const current = () => playback === job && activeUtterance === utterance;
          utterance.onstart = () => { if (current() && phase !== 'speaking') emit('speaking'); };
          utterance.onboundary = () => {
            if (!current() || phase === 'paused') return;
            onLevel(0.68);
            platform.clearTimeout(boundaryTimer);
            boundaryTimer = platform.setTimeout(() => { if (current()) onLevel(0); }, 105);
          };
          utterance.onpause = () => { if (current() && phase !== 'paused') { onLevel(0); emit('paused'); } };
          utterance.onresume = () => { if (current() && phase !== 'speaking') emit('speaking'); };
          utterance.onerror = () => { if (current()) fail('playback'); };
          utterance.onend = () => {
            if (!current()) return;
            releaseUtterance();
            enqueue();
          };
          synthesis.speak(utterance);
        } catch { fail('playback'); }
      }
      enqueue();
      return playback === job;
    } catch { return fail('playback'); }
  }

  function toggleMic() {
    if (disposed) return false;
    if (live) return live.toggleMute();
    if (recording) {
      if (phase === 'starting' || phase === 'waiting') { stop(); return false; }
      recording.finish(); return false;
    }
    if (activeRecognition) { stop(); return false; }
    conversation = false;
    return listen();
  }
  function toggleConversation() {
    if (disposed) return false;
    if (conversation) { stop(); return false; }
    stop();
    if (canLive) {
      try {
        conversation = true;
        live = makeLiveSession(platform, context, {
          state: (next, m) => { muted = m; emit(next); },
          caption: onLiveTranscript, turn: onLiveTurn, level: onLevel, fail
        });
        emit('starting');
        live.start();
        return true;
      } catch { return fail('microphone'); }
    }
    if (!capabilities.canSpeak) return fail('playback');
    conversation = true;
    return listen();
  }
  function togglePause() {
    if (live) return live.togglePause();
    if (cloud) return cloud.togglePause();
    if (!activeUtterance) return;
    if (phase === 'speaking') {
      synthesis.pause();
      if (synthesis.paused && phase !== 'paused') emit('paused');
    } else if (phase === 'paused') {
      synthesis.resume();
      if (!synthesis.paused && phase !== 'speaking') emit('speaking');
    }
  }
  function visibility() { if (doc?.hidden) stop(); }
  function destroy() {
    if (disposed) return;
    disposed = true;
    stop();
    doc?.removeEventListener('visibilitychange', visibility);
    platform.removeEventListener?.('pagehide', stop);
  }
  doc?.addEventListener('visibilitychange', visibility);
  platform.addEventListener?.('pagehide', stop);
  return { get state() { return state(); }, toggleMic, toggleConversation, speak, togglePause, stop, destroy };
}
