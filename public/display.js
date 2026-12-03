const labels = {
  uz: {
    settings: 'Sozlamalar', textSize: 'Xabar matni', standard: 'Oddiy', large: 'Kattaroq',
    motion: 'Animatsiyalarni kamaytirish', exit: 'Chiqish', switch: 'Rejimni almashtirish',
    history: 'Suhbatlar tarixi', close: 'Yopish', patientInfo: 'Bemor kartasi',
    voice: 'Ovozli suhbat', mic: 'Ovozdan matnga', mute: 'Mikrofonni o‘chirish',
    pause: 'Ovozni pauza qilish', stop: 'To‘xtatish', send: 'Yuborish', question: 'Tibbiy savol',
    patientQuestion: 'Bemorga savol', diagnosis: 'Yakuniy yoki differensial tashxis',
    emptyPrompt: 'Qaysi tibbiy mavzuni o‘rganamiz?', resume: 'O‘qishni davom ettirish', unmute: 'Mikrofonni yoqish',
    endVoice: 'Ovozli suhbatni yakunlash', stopListening: 'Ovoz kiritishni to‘xtatish'
  },
  ru: {
    settings: 'Настройки', textSize: 'Размер текста', standard: 'Обычный', large: 'Крупный',
    motion: 'Уменьшить анимацию', exit: 'Выйти', switch: 'Сменить режим',
    history: 'История бесед', close: 'Закрыть', patientInfo: 'Карточка пациента',
    voice: 'Голосовой диалог', mic: 'Продиктовать сообщение', mute: 'Отключить микрофон',
    pause: 'Приостановить звук', stop: 'Остановить', send: 'Отправить', question: 'Медицинский вопрос',
    patientQuestion: 'Вопрос пациенту', diagnosis: 'Окончательный или дифференциальный диагноз',
    emptyPrompt: 'Какую медицинскую тему разберём?', resume: 'Продолжить воспроизведение', unmute: 'Включить микрофон',
    endVoice: 'Завершить голосовой диалог', stopListening: 'Остановить диктовку'
  },
  en: {
    settings: 'Settings', textSize: 'Message text', standard: 'Standard', large: 'Larger',
    motion: 'Reduce motion', exit: 'Exit', switch: 'Switch mode', history: 'Conversation history',
    close: 'Close', patientInfo: 'Patient chart', voice: 'Voice conversation', mic: 'Dictate message',
    mute: 'Mute microphone', pause: 'Pause audio', stop: 'Stop', send: 'Send', question: 'Medical question',
    patientQuestion: 'Question for the patient', diagnosis: 'Final or differential diagnosis',
    emptyPrompt: 'What medical topic would you like to explore?', resume: 'Resume playback', unmute: 'Unmute microphone',
    endVoice: 'End voice conversation', stopListening: 'Stop dictation'
  }
};

const root = document.documentElement;
const byId = (id) => document.getElementById(id);
const readSize = byId('readSize');
const reduceMotion = byId('reduceMotion');
const viewMedia = matchMedia('(max-width:820px)');
const systemMotion = matchMedia('(prefers-reduced-motion:reduce)');
const lifecycle = new AbortController();
const listeners = { signal: lifecycle.signal };
const getPreference = (name) => {
  try { return localStorage.getItem('medqr.display.' + name); } catch { return null; }
};
function savePreference(name, value) {
  try { localStorage.setItem('medqr.display.' + name, value); } catch { /* Preferences remain active for this visit. */ }
}
function applyMotion() {
  reduceMotion.checked = systemMotion.matches || getPreference('motion') === 'reduce';
  reduceMotion.disabled = systemMotion.matches;
  root.dataset.motion = reduceMotion.checked ? 'reduce' : 'system';
}
readSize.value = getPreference('size') === 'large' ? 'large' : 'standard';
root.dataset.readSize = readSize.value;
readSize.addEventListener('change', () => {
  root.dataset.readSize = readSize.value;
  savePreference('size', readSize.value);
}, listeners);
reduceMotion.addEventListener('change', () => {
  savePreference('motion', reduceMotion.checked ? 'reduce' : 'system');
  applyMotion();
}, listeners);
applyMotion();
systemMotion.addEventListener('change', applyMotion, listeners);

function translate() {
  const t = labels[root.lang] || labels.uz;
  document.querySelectorAll('[data-ui]').forEach(el => { el.textContent = t[el.dataset.ui]; });
  document.querySelectorAll('[data-ui-tip]').forEach(el => {
    const label = t[el.dataset.uiTip];
    el.title = label;
    el.setAttribute('aria-label', label);
  });
  document.querySelectorAll('[data-ui-label]').forEach(el => el.setAttribute('aria-label', t[el.dataset.uiLabel]));
  document.querySelectorAll('.lang-btn').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.lang === root.lang)));
  refreshAudioActions();
}
function setAction(button, iconName, title) {
  const use = button.querySelector('use');
  if (use.getAttribute('href') !== '#icon-' + iconName) use.setAttribute('href','#icon-' + iconName);
  if (button.title !== title) {
    button.title = title;
    button.setAttribute('aria-label',title);
  }
}
function refreshAudioActions() {
  const t = labels[root.lang] || labels.uz;
  for (const [viewId,prefix] of [['viewAiAssistant','Ai'],['viewVirtualPatient','Vp']]) {
    const panel = byId(viewId);
    const paused = panel.dataset.phase === 'paused';
    const muted = panel.dataset.muted === 'true';
    const conversation = panel.dataset.voiceConversation === 'true';
    const mic = byId('btn'+prefix+'Mic');
    setAction(byId('btn'+prefix+'Pause'),paused?'play':'pause',paused?t.resume:t.pause);
    setAction(byId('btn'+prefix+'Mute'),muted?'mic':'muted',muted?t.unmute:t.mute);
    setAction(byId('btn'+prefix+'Voice'),'voice',conversation?t.endVoice:t.voice);
    setAction(mic,'mic',mic.getAttribute('aria-pressed')==='true'?t.stopListening:t.mic);
  }
}
translate();
const languageObserver = new MutationObserver(translate);
languageObserver.observe(root, { attributes:true, attributeFilter:['lang'] });
const audioObserver = new MutationObserver(refreshAudioActions);
for (const id of ['viewVirtualPatient','viewAiAssistant']) {
  audioObserver.observe(byId(id),{attributes:true,attributeFilter:['data-phase','data-muted','data-voice-conversation']});
}

function visibility() { root.dataset.pageHidden = String(document.hidden); }
visibility();
document.addEventListener('visibilitychange', visibility, listeners);

const patientPanel = byId('patientSidebar');
const patientButton = byId('btnTogglePatientMobile');
const historyPanel = byId('aiHistorySidebar');
const historyButton = byId('btnToggleAiHistory');
const evalPanel = byId('evaluatorPanel');
const evalButton = byId('btnToggleEvalMobile');
const panels = [[patientPanel,patientButton],[historyPanel,historyButton],[evalPanel,evalButton]];
for (const [panel, trigger] of panels) {
  trigger.setAttribute('aria-controls', panel.id);
  trigger.setAttribute('aria-expanded', 'false');
}
function closePanel(panel, trigger, returnFocus = false) {
  panel.classList.remove('open');
  trigger.setAttribute('aria-expanded','false');
  if (returnFocus && trigger.offsetParent !== null) trigger.focus();
}
patientButton.addEventListener('click', () => {
  const open = patientPanel.classList.toggle('open');
  patientButton.setAttribute('aria-expanded', String(open));
  if (open) byId('btnClosePatient').focus();
}, listeners);
byId('btnClosePatient').addEventListener('click', () => closePanel(patientPanel, patientButton, true), listeners);
byId('btnCloseAiSidebar').addEventListener('click', () => closePanel(historyPanel, historyButton, true), listeners);
const panelObserver = new MutationObserver(() => {
  for (const [panel, trigger] of panels) trigger.setAttribute('aria-expanded', String(panel.classList.contains('open')));
});
panels.forEach(([panel]) => panelObserver.observe(panel,{ attributes:true, attributeFilter:['class'] }));
document.addEventListener('pointerdown', event => {
  for (const [panel, trigger] of panels) {
    if (panel.classList.contains('open') && !panel.contains(event.target) && !trigger.contains(event.target)) {
      closePanel(panel,trigger);
    }
  }
}, listeners);
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !byId('drawerOverlay').classList.contains('hidden')) return;
  for (const [panel, trigger] of panels) {
    if (panel.classList.contains('open')) closePanel(panel,trigger,true);
  }
}, listeners);
viewMedia.addEventListener('change', () => panels.forEach(([panel,trigger]) => closePanel(panel,trigger)), listeners);

const statusLabel = byId('connectionLabel');
const connectionObserver = new MutationObserver(() => { statusLabel.parentElement.title = statusLabel.textContent; });
connectionObserver.observe(statusLabel,{childList:true,subtree:true,characterData:true});
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return;
  lifecycle.abort();
  languageObserver.disconnect();
  audioObserver.disconnect();
  connectionObserver.disconnect();
  panelObserver.disconnect();
}, listeners);

