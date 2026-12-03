import { renderRichText, createStreamingText } from './rich-text.js';
import { createTransport, requestId } from './requests.js';
import { createVoiceController } from './voice.js';
(() => {
  'use strict';

  // ==========================================================================
  // MedQR AI 2.0 — Frontend Arxitekturasi (XSS-xavfsiz, API kalitsiz, 3 til)
  // Ikkita mustaqil AI rejimi: Virtual Bemor & AI Yordamchi
  // ==========================================================================

  // 1. Uch tilli interfeys lug'ati (UZ / RU / EN)
  const I18N = {
    uz: {
      nav_sub_home: 'Med-Akson • Tibbiy AI Platformasi',
      nav_exit: 'Chiqish',
      switch_to_ai: 'AI Yordamchiga o‘tish',
      switch_to_vp: 'Virtual Bemorga o‘tish',
      landing_badge: 'Med-Akson • MedQR AI 2.0',
      landing_title: 'Tibbiy AI rejimini tanlang',
      landing_subtitle:
        'Klinik amaliyot uchun Virtual Bemor simulyatsiyasi yoki tibbiy fanlarni chuqur o‘rganish uchun AI Yordamchi.',
      mode1_tag: '1-REJIM • SIMULYATSIYA',
      mode1_title: 'MedQR Virtual Bemor',
      mode1_desc:
        "Tibbiy bilimlaringizni haqiqiy klinik vaziyatlarda sinab ko'ring. Virtual bemorlar bilan suhbatlashing, anamnez yig'ing, tekshiruvlar belgilang va klinik fikrlashingizni rivojlantiring.",
      mode1_chip1: '7 kategoriya • 35 holat',
      mode1_chip2: '10 ta diagnostik tekshiruv va fizik ko‘rik',
      mode1_chip3: '100 ballik baholash',
      mode1_cta: 'Virtual Bemor bilan boshlash',
      mode2_tag: '2-REJIM • TA’LIM YORDAMCHISI',
      mode2_title: 'MedQR AI Yordamchi',
      mode2_desc:
        "Tibbiyotga oid savollaringizga javob beradigan, murakkab mavzularni sodda tushuntiradigan va o'qishingizda yordam beradigan aqlli tibbiy yordamchi.",
      mode2_chip1: '15+ tibbiy fanlar',
      mode2_chip2: 'Mustaqil chat tarixi',
      mode2_chip3: 'UZ • RU • EN',
      mode2_cta: 'AI Yordamchini ochish',
      vp_patient_card: 'Virtual bemor',
      vp_history: 'Tarix',
      vp_random: 'Random Mode',
      vp_manual: 'Manual Mode',
      vp_vitals: 'Dastlabki ko‘rsatkichlar',
      vp_exams_title: 'Klinik tekshiruvlar',
      vp_sim_notice: 'Ta’limiy klinik simulyatsiya. Barcha natijalar o‘quv maqsadida yaratiladi.',
      vp_thinking: 'Bemor o‘ylamoqda',
      vp_eval_short: 'Baholash',
      vp_finish: 'Yakunlash',
      vp_diag_placeholder: 'Yakuniy yoki differensial tashxisingizni yozing (ixtiyoriy)...',
      vp_input_placeholder: 'Bemorga savol…',
      input_hint: 'Enter — yuborish • Shift+Enter — yangi qator',
      send: 'Yuborish',
      vp_eval_title: 'Klinik baholash',
      score_not_started: 'Boshlanmagan',
      score_waiting: 'Kutilmoqda',
      score_updated: 'Yangilandi',
      score_analyzing: 'Tahlil qilinmoqda...',
      no_spelling_badge: 'Imlo baholanmaydi',
      safety_alert_title: 'Klinik xavfsizlik ogohlantirishi',
      crit_medical: 'Tibbiy to‘g‘rilik',
      crit_relevance: 'Savolning o‘rinliligi',
      crit_reasoning: 'Klinik fikrlash',
      crit_comm: 'Muloqot madaniyati',
      crit_info: 'Muhim ma’lumotlar',
      eval_last_comment: 'Oxirgi tahlil',
      eval_correct: 'To‘g‘ri bajarilgan vazifalar',
      eval_missed: 'O‘tkazib yuborilgan bosqichlar',
      eval_errors: 'Xatolar',
      eval_recs: 'Tavsiyalar',
      ai_new_chat: 'Yangi chat',
      ai_history_title: 'Suhbatlar tarixi',
      ai_chat_sub: 'Tibbiy mavzular bo‘yicha savol-javob',
      ai_typing: 'AI yozmoqda',
      ai_input_placeholder: 'Savolingizni yozing…',
      ai_disclaimer_short: 'Ta’limiy maqsadda • Favqulodda holatda 103 ga murojaat qiling',
      manual_title: 'Manual Mode — 7 ta klinik kategoriya (35 holat)',
      shuffle_btn: 'Aralashtirish',
      history_drawer_title: 'Vaziyatli masalalar tarixi',
      history_empty: 'Hali saqlangan simulyatsiyalar yo‘q.',
      report_drawer_title: 'Yakuniy klinik baholash hisoboti',
      doctor_label: 'Shifokor (Siz)',
      you_label: 'Siz',
      ai_label: 'MedQR AI Yordamchi',
      exam_col_param: 'Ko‘rsatkich',
      exam_col_result: 'Natija',
      exam_col_unit: 'Birlik',
      exam_col_ref: 'Referens',
      exam_conclusion: 'Xulosa',
      true_diag: 'Haqiqiy tashxis',
      student_diag: 'Sizning tashxisingiz',
      age_suffix: 'yosh',
      levels: ['Boshlanmagan', 'Qoniqarsiz', 'Boshlang‘ich', 'Qoniqarli', 'Yaxshi', 'A’lo']
    },
    ru: {
      nav_sub_home: 'Med-Akson • Медицинская AI Платформа',
      nav_exit: 'Выход',
      switch_to_ai: 'Перейти в AI Помощник',
      switch_to_vp: 'Перейти в Виртуальный Пациент',
      landing_badge: 'Med-Akson • MedQR AI 2.0',
      landing_title: 'Выберите режим медицинского AI',
      landing_subtitle:
        'Клиническая симуляция «Виртуальный Пациент» или умный медицинский AI Помощник для учёбы.',
      mode1_tag: 'РЕЖИМ 1 • СИМУЛЯЦИЯ',
      mode1_title: 'MedQR Виртуальный Пациент',
      mode1_desc:
        'Проверьте свои медицинские знания в реальных клинических ситуациях. Общайтесь с виртуальными пациентами, собирайте анамнез, назначайте обследования и развивайте клиническое мышление.',
      mode1_chip1: '7 категорий • 35 случаев',
      mode1_chip2: '10 исследований и физикальный осмотр',
      mode1_chip3: 'Оценка по 100 баллам',
      mode1_cta: 'Начать с Виртуальным Пациентом',
      mode2_tag: 'РЕЖИМ 2 • УЧЕБНЫЙ ПОМОЩНИК',
      mode2_title: 'MedQR AI Помощник',
      mode2_desc:
        'Умный медицинский помощник, который отвечает на ваши вопросы по медицине, просто объясняет сложные темы и помогает в учёбе.',
      mode2_chip1: '15+ медицинских дисциплин',
      mode2_chip2: 'Независимая история чатов',
      mode2_chip3: 'UZ • RU • EN',
      mode2_cta: 'Открыть AI Помощник',
      vp_patient_card: 'Виртуальный пациент',
      vp_history: 'История',
      vp_random: 'Случайный режим',
      vp_manual: 'Ручной выбор',
      vp_vitals: 'Исходные показатели',
      vp_exams_title: 'Клиническое обследование',
      vp_sim_notice: 'Учебная клиническая симуляция. Все результаты созданы в учебных целях.',
      vp_thinking: 'Пациент думает',
      vp_eval_short: 'Оценка',
      vp_finish: 'Завершить',
      vp_diag_placeholder: 'Введите ваш предварительный или окончательный диагноз (необязательно)...',
      vp_input_placeholder: 'Вопрос пациенту…',
      input_hint: 'Enter — отправить • Shift+Enter — новая строка',
      send: 'Отправить',
      vp_eval_title: 'Клиническая оценка',
      score_not_started: 'Не начато',
      score_waiting: 'Ожидание',
      score_updated: 'Обновлено',
      score_analyzing: 'Анализ...',
      no_spelling_badge: 'Орфография не влияет на балл',
      safety_alert_title: 'Предупреждение клинической безопасности',
      crit_medical: 'Медицинская точность',
      crit_relevance: 'Уместность вопросов',
      crit_reasoning: 'Клиническое мышление',
      crit_comm: 'Культура общения',
      crit_info: 'Сбор ключевых данных',
      eval_last_comment: 'Последний анализ',
      eval_correct: 'Правильно выполненные задачи',
      eval_missed: 'Пропущенные важные этапы',
      eval_errors: 'Ошибки',
      eval_recs: 'Рекомендации',
      ai_new_chat: 'Новый чат',
      ai_history_title: 'История чатов',
      ai_chat_sub: 'Вопросы и ответы по медицине',
      ai_typing: 'AI печатает',
      ai_input_placeholder: 'Ваш вопрос…',
      ai_disclaimer_short: 'В учебных целях • В экстренной ситуации звоните 103',
      manual_title: 'Ручной режим — 7 клинических категорий (35 случаев)',
      shuffle_btn: 'Перемешать',
      history_drawer_title: 'История клинических симуляций',
      history_empty: 'Сохранённых симуляций пока нет.',
      report_drawer_title: 'Итоговый клинический отчёт',
      doctor_label: 'Врач (Вы)',
      you_label: 'Вы',
      ai_label: 'MedQR AI Помощник',
      exam_col_param: 'Показатель',
      exam_col_result: 'Результат',
      exam_col_unit: 'Ед. изм.',
      exam_col_ref: 'Референс',
      exam_conclusion: 'Заключение',
      true_diag: 'Истинный диагноз',
      student_diag: 'Ваш диагноз',
      age_suffix: 'лет',
      levels: ['Не начато', 'Неудовлетворительно', 'Начальный', 'Удовлетворительно', 'Хорошо', 'Отлично']
    },
    en: {
      nav_sub_home: 'Med-Akson • Medical AI Platform',
      nav_exit: 'Exit',
      switch_to_ai: 'Switch to AI Assistant',
      switch_to_vp: 'Switch to Virtual Patient',
      landing_badge: 'Med-Akson • MedQR AI 2.0',
      landing_title: 'Choose Your Medical AI Mode',
      landing_subtitle:
        'Practice clinical reasoning with Virtual Patients or master medical sciences with AI Assistant.',
      mode1_tag: 'MODE 1 • SIMULATION',
      mode1_title: 'MedQR Virtual Patient',
      mode1_desc:
        'Test your medical knowledge in realistic clinical scenarios. Interview virtual patients, gather history, order diagnostic tests, and sharpen your clinical reasoning.',
      mode1_chip1: '7 categories • 35 cases',
      mode1_chip2: '10 tests and a physical exam',
      mode1_chip3: '100-point rubric',
      mode1_cta: 'Start Virtual Patient',
      mode2_tag: 'MODE 2 • STUDY ASSISTANT',
      mode2_title: 'MedQR AI Assistant',
      mode2_desc:
        'An intelligent medical study assistant that answers your medical questions, simplifies complex topics, and supports your learning.',
      mode2_chip1: '15+ medical subjects',
      mode2_chip2: 'Independent chat history',
      mode2_chip3: 'UZ • RU • EN',
      mode2_cta: 'Open AI Assistant',
      vp_patient_card: 'Virtual Patient',
      vp_history: 'History',
      vp_random: 'Random Mode',
      vp_manual: 'Manual Mode',
      vp_vitals: 'Initial Vitals',
      vp_exams_title: 'Clinical examinations',
      vp_sim_notice: 'Educational clinical simulation. All results are simulated for training.',
      vp_thinking: 'Patient is thinking',
      vp_eval_short: 'Score',
      vp_finish: 'Finish',
      vp_diag_placeholder: 'Enter your working or final diagnosis (optional)...',
      vp_input_placeholder: 'Ask the patient…',
      input_hint: 'Enter — send • Shift+Enter — new line',
      send: 'Send',
      vp_eval_title: 'Clinical Evaluation',
      score_not_started: 'Not Started',
      score_waiting: 'Waiting',
      score_updated: 'Updated',
      score_analyzing: 'Analyzing...',
      no_spelling_badge: 'Spelling not penalized',
      safety_alert_title: 'Clinical Safety Alert',
      crit_medical: 'Medical Accuracy',
      crit_relevance: 'Question Relevance',
      crit_reasoning: 'Clinical Reasoning',
      crit_comm: 'Communication',
      crit_info: 'Key Data Gathering',
      eval_last_comment: 'Latest Feedback',
      eval_correct: 'Correctly Completed Tasks',
      eval_missed: 'Missed Important Stages',
      eval_errors: 'Clinical Errors',
      eval_recs: 'Recommendations',
      ai_new_chat: 'New Chat',
      ai_history_title: 'Chat History',
      ai_chat_sub: 'Questions and answers about medicine',
      ai_typing: 'AI is typing',
      ai_input_placeholder: 'Ask a question…',
      ai_disclaimer_short: 'Educational use only • For emergencies call local emergency services',
      manual_title: 'Manual Mode — 7 Clinical Categories (35 Cases)',
      shuffle_btn: 'Shuffle',
      history_drawer_title: 'Clinical Simulation History',
      history_empty: 'No saved simulations yet.',
      report_drawer_title: 'Final Clinical Evaluation Report',
      doctor_label: 'Doctor (You)',
      you_label: 'You',
      ai_label: 'MedQR AI Assistant',
      exam_col_param: 'Parameter',
      exam_col_result: 'Result',
      exam_col_unit: 'Unit',
      exam_col_ref: 'Reference',
      exam_conclusion: 'Conclusion',
      true_diag: 'True Diagnosis',
      student_diag: 'Your Diagnosis',
      age_suffix: 'y/o',
      levels: ['Not Started', 'Unsatisfactory', 'Beginner', 'Satisfactory', 'Good', 'Excellent']
    }
  };

  // Foydalanuvchi ID (lokal brauzer uchun qat'iy izolyatsiya)
  function preference(key, fallback) {
    try {
      return localStorage.getItem(key) || fallback;
    } catch {
      return fallback;
    }
  }

  const state = {
    userId: preference('medqr_user_id', ''),
    lang: preference('medqr_lang', 'uz'),
    activeView: 'landing', // 'landing' | 'vp' | 'ai'
    mainSiteUrl: '',
    // Virtual Bemor mustaqil holati
    vp: {
      catalog: null,
      sessionId: null,
      patientCard: null,
      examinations: [],
      isSending: false,
      isFinished: false
    },
    // AI Yordamchi mustaqil holati
    ai: {
      conversations: [],
      activeConvId: null,
      isSending: false
    }
  };

  const $ = (id) => document.getElementById(id);

  // DOM havolalari
  const els = {
    viewLanding: $('viewLanding'),
    viewVP: $('viewVirtualPatient'),
    viewAI: $('viewAiAssistant'),
    btnBrandHome: $('btnBrandHome'),
    navModeSubtitle: $('navModeSubtitle'),
    currentModePill: $('currentModePill'),
    btnSwitchMode: $('btnSwitchMode'),
    btnSwitchModeLabel: $('btnSwitchModeLabel'),
    btnExitMain: $('btnExitMain'),
    langSlider: $('langSlider'),
    globalAlert: $('globalAlert'),
    globalAlertText: $('globalAlertText'),
    btnCloseAlert: $('btnCloseAlert'),
    cardSelectVP: $('cardSelectVP'),
    cardSelectAI: $('cardSelectAI'),
    // VP
    btnVpRandom: $('btnVpRandom'),
    btnVpManual: $('btnVpManual'),
    btnVpHistory: $('btnVpHistory'),
    patientAvatar: $('patientAvatar'),
    patientName: $('patientName'),
    patientDemographics: $('patientDemographics'),
    patientCategory: $('patientCategory'),
    patientDifficulty: $('patientDifficulty'),
    caseVitals: $('caseVitals'),
    examButtonsGrid: $('examButtonsGrid'),
    vpChatTitle: $('vpChatTitle'),
    vpChatSubtitle: $('vpChatSubtitle'),
    vpThinking: $('vpThinking'),
    vpMessages: $('vpMessages'),
    vpDiagnosisInput: $('vpDiagnosisInput'),
    vpChatForm: $('vpChatForm'),
    vpMessageInput: $('vpMessageInput'),
    vpCharCounter: $('vpCharCounter'),
    btnVpSend: $('btnVpSend'),
    btnVpFinish: $('btnVpFinish'),
    btnToggleEvalMobile: $('btnToggleEvalMobile'),
    btnCloseEvalMobile: $('btnCloseEvalMobile'),
    mobileScoreBadge: $('mobileScoreBadge'),
    evaluatorPanel: $('evaluatorPanel'),
    scoreRingProgress: $('scoreRingProgress'),
    totalScoreValue: $('totalScoreValue'),
    scoreLevelLabel: $('scoreLevelLabel'),
    evalStatusBadge: $('evalStatusBadge'),
    safetyAlertBox: $('safetyAlertBox'),
    safetyAlertText: $('safetyAlertText'),
    scoreTibbiy: $('scoreTibbiy'),
    barTibbiy: $('barTibbiy'),
    scoreSavol: $('scoreSavol'),
    barSavol: $('barSavol'),
    scoreFikrlash: $('scoreFikrlash'),
    barFikrlash: $('barFikrlash'),
    scoreMuloqot: $('scoreMuloqot'),
    barMuloqot: $('barMuloqot'),
    scoreMalumot: $('scoreMalumot'),
    barMalumot: $('barMalumot'),
    evalLastComment: $('evalLastComment'),
    liveCorrectSection: $('liveCorrectSection'),
    liveCorrectList: $('liveCorrectList'),
    liveMissedSection: $('liveMissedSection'),
    liveMissedList: $('liveMissedList'),
    liveErrorsSection: $('liveErrorsSection'),
    liveErrorsList: $('liveErrorsList'),
    liveRecsSection: $('liveRecsSection'),
    liveRecsList: $('liveRecsList'),
    // AI Assistant
    aiHistorySidebar: $('aiHistorySidebar'),
    btnToggleAiHistory: $('btnToggleAiHistory'),
    btnAiNewChat: $('btnAiNewChat'),
    aiConvList: $('aiConvList'),
    aiChatTitle: $('aiChatTitle'),
    aiThinking: $('aiThinking'),
    aiMessages: $('aiMessages'),
    aiChatForm: $('aiChatForm'),
    aiMessageInput: $('aiMessageInput'),
    aiCharCounter: $('aiCharCounter'),
    btnAiSend: $('btnAiSend'),
    // Drawer
    drawerOverlay: $('drawerOverlay'),
    drawerTitle: $('drawerTitle'),
    drawerBody: $('drawerBody'),
    btnCloseDrawer: $('btnCloseDrawer')
  };

  function t(key) {
    return (I18N[state.lang] && I18N[state.lang][key]) || I18N.uz[key] || key;
  }

  function showAlert(msg) {
    els.globalAlertText.textContent = msg;
    els.globalAlert.classList.remove('hidden');
  }
  function hideAlert() {
    els.globalAlert.classList.add('hidden');
    els.globalAlertText.textContent = '';
  }

  const transport = createTransport(() => state.userId);
  const apiJson = transport.json;
  const pageSize = 32;
  const active = { ai: null, vp: null };
  const selection = { ai: null, vp: null };
  const pages = { ai: {}, vp: {} };
  const modeLanguage = { ai: null, vp: null };
  const drafts = { ai: null, vp: null };
  const extra = {
    uz: {
      older: 'Avvalgi xabarlar',
      newer: 'Keyingi xabarlar',
      play: 'Ovoz chiqarib o‘qish',
      checking: 'Ulanish tekshirilmoqda',
      online: 'Server ulangan',
      offline: 'Serverga ulanish uzildi',
      unconfigured: 'Gemini sozlamasi topilmadi',
      idle: '',
      thinking: 'Javob tayyorlanmoqda',
      streaming: 'Javob yozilmoqda',
      listening: 'Tinglanmoqda',
      detecting: 'Ovoz qabul qilinmoqda',
      starting: 'Mikrofon ishga tushmoqda',
      waiting: 'Javob kutilmoqda',
      speaking: 'Ovoz ijro etilmoqda',
      paused: 'Pauza',
      reconnecting: 'Qayta ulanmoqda',
      muted: 'Mikrofon o‘chirilgan',
      deleted: 'Suhbatni o‘chirish',
      failed: 'So‘rov bajarilmadi',
      stop: 'To‘xtatish'
    },
    ru: {
      older: 'Предыдущие сообщения',
      newer: 'Следующие сообщения',
      play: 'Прочитать вслух',
      checking: 'Проверка соединения',
      online: 'Сервер подключён',
      offline: 'Нет связи с сервером',
      unconfigured: 'Gemini не настроен',
      idle: '',
      thinking: 'Подготовка ответа',
      streaming: 'Печатает',
      listening: 'Слушает',
      detecting: 'Принимает голос',
      starting: 'Подключение микрофона',
      waiting: 'Ожидание ответа',
      speaking: 'Говорит',
      paused: 'Пауза',
      reconnecting: 'Переподключение',
      muted: 'Микрофон отключён',
      deleted: 'Удалить разговор',
      failed: 'Запрос не выполнен',
      stop: 'Остановить'
    },
    en: {
      older: 'Earlier messages',
      newer: 'Newer messages',
      play: 'Read aloud',
      checking: 'Checking connection',
      online: 'Server connected',
      offline: 'Server disconnected',
      unconfigured: 'Gemini is not configured',
      idle: '',
      thinking: 'Preparing reply',
      streaming: 'Writing reply',
      listening: 'Listening',
      detecting: 'Hearing speech',
      starting: 'Starting microphone',
      waiting: 'Waiting for response',
      speaking: 'Speaking',
      paused: 'Paused',
      reconnecting: 'Reconnecting',
      muted: 'Microphone muted',
      deleted: 'Delete conversation',
      failed: 'Request failed',
      stop: 'Stop'
    }
  };
  const word = (key) => extra[state.lang]?.[key] ?? extra.uz[key] ?? key;
  const view = (mode) => (mode === 'ai' ? els.viewAI : els.viewVP);
  const log = (mode) => (mode === 'ai' ? els.aiMessages : els.vpMessages);
  const input = (mode) => (mode === 'ai' ? els.aiMessageInput : els.vpMessageInput);
  const targetId = (mode) => (mode === 'ai' ? state.ai.activeConvId : state.vp.sessionId);
  const prefix = (mode) => (mode === 'ai' ? 'Ai' : 'Vp');
  let lastLiveAssessment = null;
  const partialCaptions = new Map();
  let captionFrame = 0;
  function discardPartialCaptions() {
    cancelAnimationFrame(captionFrame);
    captionFrame = 0;
    for (const item of partialCaptions.values()) item.row.remove();
    partialCaptions.clear();
  }
  let assessment;
  function scheduleAssessment(id, message, delay = 180) {
    clearTimeout(assessment?.timer);
    assessment?.controller.abort();
    const controller = new AbortController();
    const operation = { controller, timer: null };
    assessment = operation;
    const relevant = () => targetId('vp') === id && !state.vp.isFinished;
    if (relevant()) els.evalStatusBadge.textContent = t('score_analyzing');
    const key = requestId();
    const run = async (attempt = 0) => {
      try {
        const data = await apiJson('/api/vp/evaluate', {
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          signal: controller.signal,
          body: JSON.stringify({ sessionId: id, message })
        });
        if (assessment === operation && relevant() && !data.stale) renderVpEvaluation(data.evaluation);
      } catch (err) {
        if (controller.signal.aborted) return;
        // A Live socket can still own the session while its last turn is being flushed.
        if (err.code === 'CONVERSATION_BUSY' && attempt < 3) {
          operation.timer = setTimeout(() => run(attempt + 1), 240 * (attempt + 1));
          return;
        }
        if (relevant() && state.activeView === 'vp') {
          els.evalStatusBadge.textContent = word('failed');
          showAlert(err.message);
        }
      }
    };
    operation.timer = setTimeout(run, delay);
  }
  const voice = createVoiceController({
    getLanguage: () => state.lang,
    getContext: () =>
      state.activeView === 'vp'
        ? {
            mode: 'patient',
            lang: state.lang,
            sessionId: state.vp.sessionId,
            userId: state.userId,
            voice: patientVoice()
          }
        : {
            mode: 'assistant',
            lang: state.lang,
            conversationId: state.ai.activeConvId,
            userId: state.userId,
            voice: 'assistant'
          },
    onError: showAlert,
    onState: (data) => {
      if (!data.live || data.phase === 'reconnecting') discardPartialCaptions();
      if (!data.live && lastLiveAssessment) {
        const pending = lastLiveAssessment;
        lastLiveAssessment = null;
        scheduleAssessment(pending.id, pending.message);
      }
      if (state.activeView !== 'landing') updateActivity(state.activeView, data);
    },
    onLevel: (value) => {
      if (state.activeView !== 'landing')
        view(state.activeView).style.setProperty('--voice-level', String(value));
    },
    onTranscript: (text, info) => {
      const mode = state.activeView;
      if (mode === 'landing') return;
      const field = input(mode);
      field.value = (String(field.dataset.dictationBase || '') + ' ' + text).trim().slice(0, 2500);
      field.dispatchEvent(new Event('input'));
      if (info.final && info.conversation && !voice.state.live) sendTurn(mode, field.value);
    },
    onLiveTranscript: (text, info) => {
      const mode = state.activeView;
      if (mode === 'landing' || !text) return;
      const role = mode === 'vp' ? (info.role === 'user' ? 'doctor' : 'patient') : info.role;
      let item = partialCaptions.get(role);
      if (!item) {
        item = appendMessage(mode, role, '');
        item.row.dataset.partial = 'true';
        const play = item.row.querySelector('.message-play');
        if (play) play.disabled = true;
        partialCaptions.set(role, item);
      }
      item.text = text;
      if (info.final) {
        if (info.role === 'user') item.bubble.textContent = text;
        else item.bubble.replaceChildren(renderRichText(text));
        delete item.row.dataset.partial;
        const play = item.row.querySelector('.message-play');
        if (play) play.disabled = false;
        partialCaptions.delete(role);
        addToPage(mode, 1);
      } else if (!captionFrame && !document.hidden) {
        captionFrame = requestAnimationFrame(() => {
          captionFrame = 0;
          for (const pending of partialCaptions.values()) pending.bubble.textContent = pending.text;
          const list = log(mode);
          if (list.scrollHeight - list.clientHeight - list.scrollTop < 120)
            list.scrollTop = list.scrollHeight;
        });
      }
    },
    onLiveTurn: (data) => {
      if (state.activeView === 'vp' && data?.evaluation) renderVpEvaluation(data.evaluation);
      else if (state.activeView === 'vp' && data?.userText)
        lastLiveAssessment = { id: state.vp.sessionId, message: data.userText };
      if (state.activeView === 'ai' && data?.title) updateTitle(data.title);
    }
  });
  function patientVoice() {
    const image = state.vp.patientCard?.avatar || '';
    return image.includes('child') ? 'child' : image.includes('female') ? 'female' : 'male';
  }
  function updateActivity(mode, audio = mode === state.activeView ? voice.state : {}) {
    const node = view(mode),
      item = active[mode];
    let phase = audio.phase || 'idle';
    if (phase === 'idle' && (item || state[mode].isSending))
      phase = item?.streaming ? 'streaming' : 'thinking';
    node.dataset.phase = phase;
    node.dataset.voiceConversation = String(!!audio.conversation);
    node.dataset.muted = String(!!audio.muted);
    const p = prefix(mode),
      locked = !targetId(mode) || (mode === 'vp' && state.vp.isFinished);
    const talking = phase === 'speaking' || phase === 'paused';
    const microphone = $('btn' + p + 'Mic'),
      conversation = $('btn' + p + 'Voice');
    if (microphone) {
      microphone.disabled = locked || !!item || (!audio.canListen && !audio.live);
      microphone.setAttribute('aria-pressed', String(['starting', 'listening', 'detecting'].includes(phase)));
    }
    if (conversation) {
      conversation.disabled = locked || !!item;
      conversation.setAttribute('aria-pressed', String(!!audio.conversation));
    }
    const mute = $('btn' + p + 'Mute');
    if (mute) {
      mute.classList.toggle('hidden', !audio.live);
      mute.setAttribute('aria-pressed', String(!!audio.muted));
    }
    const pause = $('btn' + p + 'Pause');
    if (pause) {
      pause.classList.toggle('hidden', !talking);
      pause.setAttribute('aria-pressed', String(phase === 'paused'));
    }
    const stop = $('btn' + p + 'Stop');
    if (stop) {
      stop.classList.toggle(
        'hidden',
        !(item || audio.conversation || (phase !== 'idle' && !state[mode].isSending))
      );
    }
    const label = $(mode + 'Activity');
    if (label) label.textContent = word(audio.muted ? 'muted' : phase);
  }
  function connection(status) {
    document.documentElement.dataset.connection = status;
    if ($('connectionLabel')) $('connectionLabel').textContent = word(status);
  }
  function stopMode(mode) {
    if (mode === 'landing') return;
    const pending = active[mode];
    if (pending) {
      pending.controller.abort();
      pending.rollback?.();
      active[mode] = null;
    }
    if (mode === state.activeView) voice.stop();
    if (pending) setBusy(mode, false);
  }
  function select(mode) {
    stopMode(mode);
    selection[mode]?.abort();
    const controller = new AbortController();
    selection[mode] = controller;
    return controller;
  }
  function finishSelect(mode, controller) {
    if (selection[mode] === controller) {
      selection[mode] = null;
      setBusy(mode, false);
    }
  }
  function bindAudio(mode) {
    const p = prefix(mode);
    $('btn' + p + 'Mic')?.addEventListener('click', () => {
      input(mode).dataset.dictationBase = input(mode).value.trim();
      voice.toggleMic();
    });
    $('btn' + p + 'Mute')?.addEventListener('click', () => voice.toggleMic());
    $('btn' + p + 'Voice')?.addEventListener('click', () => voice.toggleConversation());
    $('btn' + p + 'Pause')?.addEventListener('click', () => voice.togglePause());
    $('btn' + p + 'Stop')?.addEventListener('click', () => stopMode(mode));
    log(mode).addEventListener('click', (e) => {
      const play = e.target.closest('.message-play');
      if (play) {
        const content = play.closest('.msg-row')?.querySelector('.message-content');
        if (content) voice.speak(content.dataset.spoken || content.innerText);
      }
      const link = e.target.closest('[data-page-before]');
      if (link && !state[mode].isSending) loadPage(mode, Number(link.dataset.pageBefore));
    });
  }
  function setBusy(mode, busy) {
    if (mode === 'ai') setAiBusy(busy);
    else setVpBusy(busy);
  }
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
      use = document.createElementNS(svg.namespaceURI, 'use');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'glyph');
    svg.setAttribute('aria-hidden', 'true');
    use.setAttribute('href', '#icon-' + name);
    svg.append(use);
    return svg;
  }

  function formatTime(iso) {
    try {
      return new Date(iso || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function formatDateShort(iso) {
    try {
      return new Date(iso || Date.now()).toLocaleDateString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function appendMessage(mode, role, text, timestamp, parent = log(mode)) {
    const row = document.createElement('div'),
      user = role === 'doctor' || role === 'user';
    row.className = 'msg-row ' + role;
    row.dataset.role = user ? 'user' : 'assistant';
    const avatar = role === 'assistant' ? document.createElement('span') : document.createElement('img');
    if (role === 'assistant') {
      avatar.className = 'msg-avatar-ai';
      avatar.append(icon('assistant'));
    } else {
      avatar.className = 'msg-avatar';
      avatar.alt = '';
      avatar.loading = 'lazy';
      avatar.src = user
        ? '/assets/doctor/doctor-avatar.svg'
        : state.vp.patientCard?.avatar || '/assets/patient/patient-male.svg';
    }
    const wrap = document.createElement('div'),
      bubble = document.createElement('div'),
      meta = document.createElement('div');
    bubble.className = 'msg-bubble message-content' + (user ? '' : ' md-body');
    if (user) bubble.textContent = text;
    else if (text) bubble.append(renderRichText(text));
    meta.className = 'msg-meta';
    const label =
      role === 'doctor'
        ? t('doctor_label')
        : role === 'user'
          ? t('you_label')
          : role === 'assistant'
            ? t('ai_label')
            : state.vp.patientCard?.patientName;
    meta.append((label || '') + ' · ' + formatTime(timestamp));
    if (!user) {
      const play = document.createElement('button');
      play.type = 'button';
      play.className = 'message-play';
      play.title = word('play');
      play.setAttribute('aria-label', play.title);
      play.append(icon('playback'));
      meta.append(play);
    }
    wrap.append(bubble, meta);
    row.append(avatar, wrap);
    parent.append(row);
    return { row, bubble };
  }
  function pageLink(before, label) {
    const b = document.createElement('button');
    b.className = 'history-page';
    b.type = 'button';
    b.dataset.pageBefore = String(before);
    b.textContent = word(label);
    return b;
  }
  function updateLinks(mode) {
    const list = log(mode),
      page = pages[mode];
    list.querySelectorAll('.history-page').forEach((b) => b.remove());
    if (page.start > 0) list.prepend(pageLink(page.start, 'older'));
    if (page.end < page.total) list.append(pageLink(Math.min(page.total, page.end + pageSize), 'newer'));
  }
  function addToPage(mode, count) {
    const list = log(mode),
      page = pages[mode];
    page.end += count;
    page.total += count;
    while (page.end - page.start > pageSize) {
      list.querySelector('.msg-row')?.remove();
      page.start++;
    }
    updateLinks(mode);
    list.scrollTop = list.scrollHeight;
  }
  function pageUrl(mode, id, before) {
    const base = mode === 'ai' ? '/api/assistant/conversations/' : '/api/vp/history/';
    return base + encodeURIComponent(id) + '?limit=' + pageSize + (before == null ? '' : '&before=' + before);
  }
  function showPage(mode, record, start, total) {
    const messages = record.messages || [],
      list = log(mode),
      startIndex = start ?? Math.max(0, messages.length - pageSize);
    const visible = messages.slice(-pageSize);
    const end = startIndex + visible.length,
      all = total ?? messages.length;
    pages[mode] = { start: startIndex, end, total: all };
    const fragment = document.createDocumentFragment(),
      items = visible.map((m) => ({ at: m.timestamp, message: m }));
    if (mode === 'vp') {
      const lo = startIndex > 0 ? visible[0]?.timestamp : '',
        hi = end < all ? visible.at(-1)?.timestamp : '';
      for (const ex of record.examinations || [])
        if ((!lo || ex.createdAt >= lo) && (!hi || ex.createdAt <= hi))
          items.push({ at: ex.createdAt, exam: ex });
      items.sort((a, b) => (a.at || '').localeCompare(b.at || ''));
    }
    for (const i of items) {
      if (i.exam) appendExamReportCard(i.exam, fragment);
      else appendMessage(mode, i.message.role, i.message.text, i.message.timestamp, fragment);
    }
    list.replaceChildren(fragment);
    updateLinks(mode);
    list.scrollTop = list.scrollHeight;
  }
  async function loadPage(mode, before) {
    const id = targetId(mode),
      op = select(mode);
    setBusy(mode, true);
    try {
      const d = await apiJson(pageUrl(mode, id, before), { signal: op.signal });
      if (op.signal.aborted || targetId(mode) !== id) return;
      showPage(mode, d.conversation || d.session, d.startIndex, d.totalMessages);
      log(mode).scrollTop = 0;
    } catch (e) {
      if (!op.signal.aborted) showAlert(e.message);
    } finally {
      finishSelect(mode, op);
    }
  }

  let catalogTimer;
  function applyLanguage(newLang, reloadCatalog = true) {
    state.lang = ['uz', 'ru', 'en'].includes(newLang) ? newLang : 'uz';
    if (state.activeView !== 'landing') modeLanguage[state.activeView] = state.lang;
    try {
      localStorage.setItem('medqr_lang', state.lang);
    } catch {}
    document.documentElement.lang = state.lang;

    const idx = ['uz', 'ru', 'en'].indexOf(state.lang);
    els.langSlider.style.transform = `translateX(${idx * 100}%)`;
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === state.lang);
    });

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.placeholder = t(el.dataset.i18nPlaceholder);
    });

    updateNavbarForView();
    connection(document.documentElement.dataset.connection || 'checking');
    if (state.activeView !== 'landing') {
      updateActivity(state.activeView);
      updateLinks(state.activeView);
    }
    clearTimeout(catalogTimer);
    if (reloadCatalog && state.activeView === 'vp') {
      catalogTimer = setTimeout(() => {
        if (state.activeView === 'vp' && state.vp.catalog?.lang !== state.lang) loadVpCatalog();
      }, 120);
    }
  }

  // ==========================================================================
  // 3. REJIMLAR ORASIDA SILLIQ O'TISH (OLDINGI SUHBATLAR O'CHIRILMAYDI!)
  // ==========================================================================
  function updateNavbarForView() {
    if (state.activeView === 'landing') {
      els.currentModePill.classList.add('hidden');
      els.btnSwitchMode.classList.add('hidden');
      els.navModeSubtitle.textContent = t('nav_sub_home');
    } else if (state.activeView === 'vp') {
      els.currentModePill.textContent = t('mode1_title');
      els.currentModePill.className = 'mode-pill';
      els.btnSwitchMode.classList.remove('hidden');
      els.btnSwitchModeLabel.textContent = t('switch_to_ai');
    } else if (state.activeView === 'ai') {
      els.currentModePill.textContent = t('mode2_title');
      els.currentModePill.className = 'mode-pill mode-pill-emerald';
      els.btnSwitchMode.classList.remove('hidden');
      els.btnSwitchModeLabel.textContent = t('switch_to_vp');
    }
  }

  async function switchView(target) {
    if (state.activeView === target) return;
    if (state.activeView !== 'landing') {
      stopMode(state.activeView);
      selection[state.activeView]?.abort();
    }
    hideAlert();
    closeDrawer();
    state.activeView = target;
    if (target !== 'landing' && modeLanguage[target]) applyLanguage(modeLanguage[target], false);

    els.viewLanding.classList.toggle('hidden', target !== 'landing');
    els.viewVP.classList.toggle('hidden', target !== 'vp');
    els.viewAI.classList.toggle('hidden', target !== 'ai');
    updateNavbarForView();

    if (target === 'vp') {
      if (state.vp.catalog?.lang !== state.lang) await loadVpCatalog();
      if (state.activeView !== 'vp') return;
      if (!state.vp.sessionId) await startVpSession({ mode: 'random' });
      els.vpMessageInput.focus();
    } else if (target === 'ai') {
      await loadAiConversations();
      if (state.activeView !== 'ai') return;
      if (!state.ai.activeConvId) {
        if (state.ai.conversations.length > 0) {
          await openAiConversation(state.ai.conversations[0].id);
        } else {
          await createNewAiChat();
        }
      }
      els.aiMessageInput.focus();
    }
    if (state.activeView === target && target !== 'landing') updateActivity(target);
  }

  // ==========================================================================
  // 4. 1-REJIM: MEDQR VIRTUAL BEMOR
  // ==========================================================================
  async function loadVpCatalog() {
    try {
      const data = await apiJson(`/api/vp/catalog?lang=${state.lang}`);
      if (data.lang !== state.lang) return;
      state.vp.catalog = data;
      renderExamButtons();
    } catch (err) {
      showAlert(err.message);
    }
  }

  function renderExamButtons() {
    if (!state.vp.catalog) return;
    els.examButtonsGrid.textContent = '';
    const doneSet = new Set(
      state.vp.examinations.filter((e) => !e.language || e.language === state.lang).map((e) => e.examType)
    );
    for (const exam of state.vp.catalog.exams) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = state.vp.isFinished || doneSet.has(exam.id);
      btn.className = `exam-btn${doneSet.has(exam.id) ? ' done' : ''}`;
      btn.textContent = exam.name;
      btn.addEventListener('click', () => requestExamination(exam.id, btn));
      els.examButtonsGrid.appendChild(btn);
    }
  }

  function renderPatientCard(card) {
    state.vp.patientCard = card;
    els.patientAvatar.src = card.avatar || '/assets/patient/patient-male.svg';
    els.patientName.textContent = card.patientName;
    els.patientDemographics.textContent = `${card.age} ${t('age_suffix')} • ${card.gender}`;
    els.patientCategory.textContent = card.categoryName;
    els.patientDifficulty.textContent = card.difficulty;
    els.caseVitals.textContent = card.vitalsSummary;
    els.vpChatTitle.textContent = card.patientName;
    els.vpChatSubtitle.textContent = `${card.categoryName} • ${card.difficulty}`;
  }

  function appendExamReportCard(examRecord, parent = els.vpMessages) {
    const r = examRecord.report || {};
    const card = document.createElement('div');
    card.className = 'exam-report-card';

    const head = document.createElement('div');
    head.className = 'exam-report-head';
    const left = document.createElement('div');
    const h4 = document.createElement('h4');
    h4.textContent = r.examName || examRecord.examName;
    const pMeta = document.createElement('div');
    pMeta.className = 'exam-report-meta';
    pMeta.textContent = `${r.patientInfo || ''} • ${formatTime(examRecord.createdAt)}`;
    left.appendChild(h4);
    left.appendChild(pMeta);
    const badge = document.createElement('span');
    badge.className = 'badge badge-blue';
    badge.textContent = r.simulationDisclaimer || 'Simulation';
    head.appendChild(left);
    head.appendChild(badge);
    card.appendChild(head);

    if (Array.isArray(r.rows) && r.rows.length > 0) {
      const table = document.createElement('table');
      table.className = 'exam-table';
      const thead = document.createElement('thead');
      thead.innerHTML = `<tr><th>${escapeHtml(t('exam_col_param'))}</th><th>${escapeHtml(t('exam_col_result'))}</th><th>${escapeHtml(t('exam_col_unit'))}</th><th>${escapeHtml(t('exam_col_ref'))}</th></tr>`;
      table.appendChild(thead);
      const tbody = document.createElement('tbody');
      for (const row of r.rows) {
        const tr = document.createElement('tr');
        const td1 = document.createElement('td');
        td1.textContent = row.parameter || '';
        const td2 = document.createElement('td');
        td2.textContent = row.result || '';
        td2.className = `flag-${row.flag || 'normal'}`;
        const td3 = document.createElement('td');
        td3.textContent = row.unit || '—';
        const td4 = document.createElement('td');
        td4.textContent = row.referenceRange || '—';
        tr.append(td1, td2, td3, td4);
        tbody.appendChild(tr);
      }
      table.appendChild(tbody);
      card.appendChild(table);
    }

    if (r.findingsSummary) {
      const p = document.createElement('p');
      p.className = 'brief-value';
      p.textContent = r.findingsSummary;
      card.appendChild(p);
    }

    if (r.conclusion) {
      const box = document.createElement('div');
      box.className = 'exam-conclusion';
      const strong = document.createElement('strong');
      strong.textContent = `${t('exam_conclusion')}: `;
      box.appendChild(strong);
      box.appendChild(document.createTextNode(r.conclusion));
      card.appendChild(box);
    }

    if (r.imagingNote) {
      const note = document.createElement('div');
      note.className = 'exam-note';
      note.textContent = r.imagingNote;
      card.appendChild(note);
    }

    if (Array.isArray(r.referenceLinks) && r.referenceLinks.length > 0) {
      const links = document.createElement('div');
      links.className = 'exam-links';
      for (const ref of r.referenceLinks) {
        const a = document.createElement('a');
        let href;
        try {
          href = new URL(ref.url);
        } catch {
          continue;
        }
        if (href.protocol !== 'http:' && href.protocol !== 'https:') continue;
        a.href = ref.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = ref.title || ref.url;
        links.appendChild(a);
      }
      card.appendChild(links);
    }

    parent.appendChild(card);
    if (parent === els.vpMessages) parent.scrollTop = parent.scrollHeight;
  }

  function renderMiniList(ulEl, secEl, items) {
    ulEl.textContent = '';
    if (!Array.isArray(items) || !items.length) {
      secEl.classList.add('hidden');
      return;
    }
    for (const item of items) {
      const li = document.createElement('li');
      li.textContent = item;
      ulEl.appendChild(li);
    }
    secEl.classList.remove('hidden');
  }

  function getLevelLabel(score) {
    const lvls = t('levels');
    if (score === 0) return lvls[0];
    if (score < 40) return lvls[1];
    if (score < 60) return lvls[2];
    if (score < 75) return lvls[3];
    if (score < 90) return lvls[4];
    return lvls[5];
  }

  function renderVpEvaluation(ev) {
    if (!ev) return;
    const total = Number(ev.umumiy_ball) || 0;
    const m = ev.mezonlar || {};
    els.totalScoreValue.textContent = String(total);
    els.mobileScoreBadge.textContent = String(total);
    els.scoreLevelLabel.textContent = getLevelLabel(total);
    els.evalStatusBadge.textContent = total > 0 ? t('score_updated') : t('score_waiting');

    // Yashil dumaloq indikator SVG progress
    const circumference = 213.6;
    const offset = circumference - (Math.min(100, Math.max(0, total)) / 100) * circumference;
    els.scoreRingProgress.style.strokeDashoffset = String(offset);

    const setBar = (valEl, barEl, v, max) => {
      const n = Number(v) || 0;
      valEl.textContent = String(n);
      barEl.style.width = `${Math.min(100, Math.round((n / max) * 100))}%`;
    };
    setBar(els.scoreTibbiy, els.barTibbiy, m.tibbiy_togrilik, 25);
    setBar(els.scoreSavol, els.barSavol, m.savol_orinliligi, 20);
    setBar(els.scoreFikrlash, els.barFikrlash, m.klinik_fikrlash, 25);
    setBar(els.scoreMuloqot, els.barMuloqot, m.muloqot_madaniyati, 15);
    setBar(els.scoreMalumot, els.barMalumot, m.muhim_malumotlar, 15);

    els.evalLastComment.textContent = ev.oxirgi_izoh || '—';
    if (ev.xavfli_xulosa && ev.xavf_ogohlantirishi) {
      els.safetyAlertText.textContent = ev.xavf_ogohlantirishi;
      els.safetyAlertBox.classList.remove('hidden');
    } else {
      els.safetyAlertBox.classList.add('hidden');
    }

    renderMiniList(els.liveCorrectList, els.liveCorrectSection, ev.togri_vazifalar);
    renderMiniList(els.liveMissedList, els.liveMissedSection, ev.otkazib_yuborilganlar);
    renderMiniList(els.liveErrorsList, els.liveErrorsSection, ev.aniqlangan_xatolar);
    renderMiniList(els.liveRecsList, els.liveRecsSection, ev.tavsiyalar);
  }

  function setVpBusy(busy) {
    state.vp.isSending = busy;
    els.vpThinking.classList.toggle('hidden', !busy);
    els.vpMessageInput.disabled = state.vp.isFinished;
    els.btnVpSend.disabled = busy || state.vp.isFinished || !state.vp.sessionId;
    els.btnVpFinish.disabled = busy || state.vp.isFinished || !state.vp.sessionId;
    updateActivity('vp');
  }

  async function startVpSession({ mode = 'random', categoryId = null, caseId = null } = {}) {
    hideAlert();
    closeDrawer();
    if (selection.vp && state.vp.isSending) return;
    const op = select('vp');
    setVpBusy(true);

    try {
      const data = await apiJson('/api/vp/session/start', {
        signal: op.signal,
        method: 'POST',
        body: JSON.stringify({ mode, categoryId, caseId, lang: state.lang })
      });
      if (op.signal.aborted) return;
      state.vp.isFinished = false;
      state.vp.examinations = [];
      els.vpDiagnosisInput.value = '';
      els.vpDiagnosisInput.disabled = false;
      state.vp.sessionId = data.sessionId;
      renderPatientCard(data.patientCard);
      renderVpEvaluation(data.evaluation);
      renderExamButtons();
      showPage(
        'vp',
        { messages: [data.openingMessage].filter(Boolean).map((m) => ({ ...m, role: 'patient' })) },
        0,
        data.openingMessage ? 1 : 0
      );
    } catch (err) {
      if (!op.signal.aborted) showAlert(err.message);
    } finally {
      finishSelect('vp', op);
    }
  }

  async function requestExamination(examType, btnEl) {
    if (!state.vp.sessionId || state.vp.isSending || state.vp.isFinished) return;
    hideAlert();
    const id = state.vp.sessionId,
      controller = new AbortController();
    const op = { controller };
    active.vp = op;
    setVpBusy(true);
    btnEl.disabled = true;
    try {
      const data = await apiJson('/api/vp/examine', {
        signal: controller.signal,
        method: 'POST',
        body: JSON.stringify({ sessionId: state.vp.sessionId, examType, lang: state.lang })
      });
      if (
        controller.signal.aborted ||
        id !== state.vp.sessionId ||
        state.vp.examinations.some((e) => e.id === data.examination.id)
      )
        return;
      state.vp.examinations.push(data.examination);
      appendExamReportCard(data.examination);
      renderExamButtons();
    } catch (err) {
      if (!controller.signal.aborted) showAlert(err.message);
    } finally {
      btnEl.disabled = false;
      if (active.vp === op) {
        active.vp = null;
        setVpBusy(false);
      }
    }
  }

  function updateTitle(title) {
    els.aiChatTitle.textContent = title;
    const conv = state.ai.conversations.find((c) => c.id === state.ai.activeConvId);
    if (conv) {
      conv.title = title;
      conv.updatedAt = new Date().toISOString();
      renderAiConvList();
    }
  }

  async function sendTurn(mode, text) {
    const id = targetId(mode);
    if (
      !text.trim() ||
      !id ||
      state[mode].isSending ||
      selection[mode] ||
      (mode === 'vp' && state.vp.isFinished)
    )
      return;
    if (voice.state.live) voice.stop();
    hideAlert();
    const field = input(mode),
      list = log(mode),
      controller = new AbortController(),
      signal = controller.signal;
    // Reuse a transport-failure ID on explicit retry. Distinct committed turns always get new IDs.
    const previous = drafts[mode];
    const key =
      previous?.id === id && previous?.text === text && previous?.lang === state.lang
        ? previous.key
        : requestId();
    drafts[mode] = { id, text, key, lang: state.lang };
    const op = { controller, streaming: false };
    active[mode] = op;
    setBusy(mode, true);
    let question,
      answer,
      streamText,
      raf = 0,
      follow = true,
      queued = '',
      finished = false;
    const cancelFrame = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };
    const resetInput = (val) => {
      field.value = val;
      field.dispatchEvent(new Event('input'));
    };
    op.rollback = () => {
      cancelFrame();
      if (finished) return;
      question?.row.remove();
      answer?.row.remove();
      if (!field.value) resetInput(text);
    };
    function draw() {
      raf = 0;
      if (!queued || signal.aborted) return;
      if (!answer) {
        answer = appendMessage(mode, mode === 'ai' ? 'assistant' : 'patient', '');
        streamText = createStreamingText(answer.bubble);
      }
      streamText(queued);
      queued = '';
      if (follow) list.scrollTop = list.scrollHeight;
    }
    function onScroll() {
      follow = list.scrollHeight - list.scrollTop - list.clientHeight < 100;
    }
    try {
      if (pages[mode].end < pages[mode].total) {
        const d = await apiJson(pageUrl(mode, id), { signal });
        if (signal.aborted) return;
        showPage(mode, d.conversation || d.session, d.startIndex, d.totalMessages);
      }
      resetInput('');
      question = appendMessage(mode, mode === 'ai' ? 'user' : 'doctor', text);
      list.scrollTop = list.scrollHeight;
      list.addEventListener('scroll', onScroll, { passive: true });
      const isAi = mode === 'ai';
      const result = await transport.chat(
        isAi ? '/api/assistant/message' : '/api/vp/message',
        { ...(isAi ? { conversationId: id } : { sessionId: id }), message: text, lang: state.lang },
        signal,
        key,
        (delta) => {
          if (signal.aborted) return;
          if (!op.streaming) {
            op.streaming = true;
            updateActivity(mode);
          }
          queued += delta;
          if (!raf && !document.hidden) raf = requestAnimationFrame(draw);
        }
      );
      if (signal.aborted) return;
      const message = isAi ? result.assistantMessage : result.patientMessage;
      if (!message || typeof message.text !== 'string') throw new Error(word('failed'));
      cancelFrame();
      if (answer) answer.bubble.replaceChildren(renderRichText(message.text));
      else answer = appendMessage(mode, isAi ? 'assistant' : 'patient', message.text, message.timestamp);
      finished = true;
      drafts[mode] = null;
      addToPage(mode, 2);
      if (isAi && result.title) updateTitle(result.title);
      if (!isAi) scheduleAssessment(id, text);
      if (voice.state.conversation && !voice.state.live) voice.speak(message.text);
    } catch (err) {
      if (!signal.aborted) {
        op.rollback();
        showAlert(err.message);
        if (voice.state.conversation) voice.stop();
      }
    } finally {
      list.removeEventListener('scroll', onScroll);
      cancelFrame();
      if (active[mode] === op) {
        active[mode] = null;
        setBusy(mode, false);
      }
    }
  }

  async function finishVpSession() {
    if (!state.vp.sessionId || state.vp.isSending || state.vp.isFinished) return;
    const id = state.vp.sessionId,
      controller = new AbortController(),
      op = { controller };
    active.vp = op;
    voice.stop();
    hideAlert();
    setVpBusy(true);
    try {
      const data = await apiJson('/api/vp/finish', {
        signal: controller.signal,
        method: 'POST',
        body: JSON.stringify({
          sessionId: state.vp.sessionId,
          diagnosis: els.vpDiagnosisInput.value.trim()
        })
      });
      if (controller.signal.aborted || id !== state.vp.sessionId) return;
      state.vp.isFinished = true;
      renderExamButtons();
      els.vpDiagnosisInput.disabled = true;
      openFinalReportDrawer(data.report);
    } catch (err) {
      if (!controller.signal.aborted) showAlert(err.message);
    } finally {
      if (active.vp === op) {
        active.vp = null;
        setVpBusy(false);
      }
    }
  }

  // ==========================================================================
  // 5. SLIDE-OVER DRAWER (MANUAL MODE 7 KATEGORIYA, TARIX, YAKUNIY HISOBOT)
  // ==========================================================================
  function openDrawer(title, buildFn) {
    els.drawerTitle.textContent = title;
    els.drawerBody.textContent = '';
    buildFn(els.drawerBody);
    els.drawerOverlay.classList.remove('hidden');
  }
  function closeDrawer() {
    els.drawerOverlay.classList.add('hidden');
    els.drawerBody.replaceChildren();
  }

  async function openManualCatalogDrawer() {
    if (state.vp.catalog?.lang !== state.lang) await loadVpCatalog();
    if (!state.vp.catalog || state.activeView !== 'vp') return;
    openDrawer(t('manual_title'), (body) => {
      for (const cat of state.vp.catalog.categories) {
        const block = document.createElement('div');
        block.className = 'cat-block';

        const head = document.createElement('div');
        head.className = 'cat-block-head';
        const h3 = document.createElement('h3');
        h3.textContent = `${cat.name} (${cat.cases.length})`;
        const shuffleBtn = document.createElement('button');
        shuffleBtn.type = 'button';
        shuffleBtn.className = 'btn btn-outline btn-sm';
        shuffleBtn.textContent = `🎲 ${t('shuffle_btn')}`;
        shuffleBtn.addEventListener('click', () => startVpSession({ mode: 'random', categoryId: cat.id }));
        head.append(h3, shuffleBtn);
        block.appendChild(head);

        const grid = document.createElement('div');
        grid.className = 'cat-cases-grid';
        for (const c of cat.cases) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'case-pick-btn';
          const st = document.createElement('strong');
          st.textContent = c.diseaseName || c.title;
          const sp = document.createElement('span');
          sp.textContent = `${c.patientName} • ${c.difficulty}`;
          btn.append(st, sp);
          btn.addEventListener('click', () => startVpSession({ mode: 'manual', caseId: c.caseId }));
          grid.appendChild(btn);
        }
        block.appendChild(grid);
        body.appendChild(block);
      }
    });
  }

  async function openVpHistoryDrawer() {
    try {
      const data = await apiJson('/api/vp/history');
      if (state.activeView !== 'vp') return;
      openDrawer(t('history_drawer_title'), (body) => {
        if (!data.history.length) {
          const p = document.createElement('p');
          p.className = 'muted-text';
          p.textContent = t('history_empty');
          body.appendChild(p);
          return;
        }
        function renderHistoryPage(start) {
          const fragment = document.createDocumentFragment();
          if (start > 0) {
            const previous = pageLink(0, 'newer');
            previous.addEventListener('click', () => renderHistoryPage(Math.max(0, start - pageSize)));
            fragment.append(previous);
          }
          for (const h of data.history.slice(start, start + pageSize)) {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'history-item-card';
            const info = document.createElement('div');
            const strong = document.createElement('strong');
            strong.textContent =
              h.selectionMode === 'random' && !h.finished
                ? h.patientName
                : (h.diseaseName && h.diseaseName[state.lang]) || h.diseaseName?.uz || h.patientName;
            const sub = document.createElement('div');
            sub.className = 'muted-text';
            sub.textContent = `${h.categoryName} • ${formatDateShort(h.createdAt)} • ${h.messagesCount} msg • ${h.examsCount} exam`;
            info.append(strong, sub);

            const score = document.createElement('span');
            score.className = 'history-score-pill';
            score.textContent = `${h.totalScore} / 100`;

            item.append(info, score);
            item.addEventListener('click', () => loadSavedVpSimulation(h.sessionId));
            fragment.append(item);
          }
          if (start + pageSize < data.history.length) {
            const next = pageLink(0, 'older');
            next.addEventListener('click', () => renderHistoryPage(start + pageSize));
            fragment.append(next);
          }
          body.replaceChildren(fragment);
        }
        renderHistoryPage(0);
      });
    } catch (err) {
      showAlert(err.message);
    }
  }

  async function loadSavedVpSimulation(sessionId) {
    const op = select('vp');
    setVpBusy(true);
    try {
      const data = await apiJson(pageUrl('vp', sessionId), { signal: op.signal });
      if (op.signal.aborted) return;
      const s = data.session;
      closeDrawer();
      state.vp.sessionId = s.sessionId;
      state.vp.examinations = s.examinations || [];
      state.vp.isFinished = Boolean(s.finished);
      renderPatientCard(s.patientCard);
      renderExamButtons();
      if (s.language) applyLanguage(s.language);
      showPage('vp', s, data.startIndex, data.totalMessages);
      els.vpDiagnosisInput.value = s.studentDiagnosis || '';
      els.vpDiagnosisInput.disabled = state.vp.isFinished;
      renderVpEvaluation(s.evaluation);
      setVpBusy(false);
      if (s.finished && s.finalReport) openFinalReportDrawer(s.finalReport);
    } catch (err) {
      if (!op.signal.aborted) showAlert(err.message);
    } finally {
      finishSelect('vp', op);
    }
  }

  function openFinalReportDrawer(report) {
    openDrawer(t('report_drawer_title'), (body) => {
      const score = Math.max(0, Math.min(100, Number(report.umumiy_ball) || 0));
      const top = document.createElement('div');
      top.className = 'score-overview-green';
      top.innerHTML = `
        <div class="green-ring-wrap">
          <svg class="green-ring-svg" viewBox="0 0 80 80">
            <circle class="ring-bg" cx="40" cy="40" r="34"/>
            <circle class="ring-fg" cx="40" cy="40" r="34" stroke-dasharray="213.6" stroke-dashoffset="${213.6 - (Math.min(100, report.umumiy_ball || 0) / 100) * 213.6}"/>
          </svg>
          <div class="green-ring-center">
            <span class="score-number-green">${score}</span>
            <span class="score-max">/100</span>
          </div>
        </div>
        <div class="score-status-text">
          <span class="score-level">${escapeHtml(getLevelLabel(report.umumiy_ball || 0))}</span>
          <span class="muted-text">${escapeHtml(t('true_diag'))}: <strong>${escapeHtml(report.klinik_holat_tashxisi || '')}</strong></span>
          ${report.talaba_tashxisi ? `<span class="muted-text">${escapeHtml(t('student_diag'))}: ${escapeHtml(report.talaba_tashxisi)}</span>` : ''}
        </div>
      `;
      body.appendChild(top);

      const sections = [
        [t('eval_correct'), report.togri_bajarilgan_vazifalar],
        [t('eval_missed'), report.otkazib_yuborilgan_muhim_bosqichlar],
        [t('eval_errors'), report.aniqlangan_xatolar],
        [t('eval_recs'), report.tavsiyalar]
      ];
      for (const [heading, items] of sections) {
        const box = document.createElement('div');
        box.className = 'cat-block';
        const h3 = document.createElement('h3');
        h3.textContent = heading;
        h3.style.marginBottom = '6px';
        const ul = document.createElement('ul');
        ul.style.paddingLeft = '18px';
        ul.style.fontSize = '0.84rem';
        const list = Array.isArray(items) && items.length ? items : ['—'];
        for (const x of list) {
          const li = document.createElement('li');
          li.textContent = x;
          ul.appendChild(li);
        }
        box.append(h3, ul);
        body.appendChild(box);
      }
    });
  }

  // ==========================================================================
  // 6. 2-REJIM: MEDQR AI YORDAMCHI (MUTLAQO MUSTAQIL CHAT VA TARIX)
  // ==========================================================================
  async function loadAiConversations() {
    try {
      const data = await apiJson('/api/assistant/conversations');
      state.ai.conversations = data.conversations || [];
      renderAiConvList();
    } catch (err) {
      showAlert(err.message);
    }
  }

  function renderAiConvList() {
    const fragment = document.createDocumentFragment();
    for (const c of state.ai.conversations.slice(0, state.ai.sidebarLimit || 40)) {
      const btn = document.createElement('div');
      btn.className = `conv-item${c.id === state.ai.activeConvId ? ' active' : ''}`;

      const info = document.createElement('button');
      info.type = 'button';
      info.className = 'conv-item-info';
      const title = document.createElement('div');
      title.className = 'conv-item-title';
      title.textContent = c.title;
      const date = document.createElement('div');
      date.className = 'conv-item-date';
      date.textContent = `${formatDateShort(c.updatedAt)} • ${(c.language || 'uz').toUpperCase()}`;
      info.append(title, date);
      info.addEventListener('click', () => {
        els.aiHistorySidebar.classList.remove('open');
        openAiConversation(c.id);
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'conv-del-btn';
      del.title = word('deleted');
      del.setAttribute('aria-label', del.title);
      del.append(icon('trash'));
      del.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          if (state.ai.activeConvId === c.id) stopMode('ai');
          await apiJson(`/api/assistant/conversations/${c.id}`, { method: 'DELETE' });
          if (state.ai.activeConvId === c.id) {
            state.ai.activeConvId = null;
            els.aiMessages.textContent = '';
          }
          await loadAiConversations();
          if (!state.ai.activeConvId) {
            if (state.ai.conversations.length) await openAiConversation(state.ai.conversations[0].id);
            else await createNewAiChat();
          }
        } catch (e) {
          showAlert(e.message);
        }
      });

      btn.append(info, del);
      fragment.append(btn);
    }
    if ((state.ai.sidebarLimit || 40) < state.ai.conversations.length) {
      const more = pageLink(0, 'older');
      more.addEventListener(
        'click',
        () => {
          state.ai.sidebarLimit = (state.ai.sidebarLimit || 40) + 40;
          renderAiConvList();
        },
        { once: true }
      );
      fragment.append(more);
    }
    els.aiConvList.replaceChildren(fragment);
  }

  async function selectAssistant(convId) {
    hideAlert();
    if (!convId && selection.ai && state.ai.isSending) return;
    const op = select('ai');
    setAiBusy(true);
    try {
      const data = convId
        ? await apiJson(pageUrl('ai', convId), { signal: op.signal })
        : await apiJson('/api/assistant/conversations', {
            method: 'POST',
            body: JSON.stringify({ lang: state.lang }),
            signal: op.signal
          });
      if (op.signal.aborted) return;
      const conv = data.conversation;
      state.ai.activeConvId = conv.id;
      if (conv.language) applyLanguage(conv.language, false);
      els.aiChatTitle.textContent = conv.title;
      showPage('ai', conv, data.startIndex, data.totalMessages);
      if (!convId) await loadAiConversations();
      else renderAiConvList();
      els.aiHistorySidebar.classList.remove('open');
    } catch (e) {
      if (!op.signal.aborted) showAlert(e.message);
    } finally {
      finishSelect('ai', op);
    }
  }
  const createNewAiChat = () => selectAssistant(null);
  const openAiConversation = (id) => selectAssistant(id);
  function setAiBusy(busy) {
    state.ai.isSending = busy;
    els.aiThinking.classList.toggle('hidden', !busy);
    els.btnAiSend.disabled = busy || !state.ai.activeConvId;
    updateActivity('ai');
  }

  // ==========================================================================
  // 7. HODISALAR VA ISHGA TUSHIRISH
  // ==========================================================================
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.lang === btn.dataset.lang) return;
      if (state.activeView !== 'landing') stopMode(state.activeView);
      applyLanguage(btn.dataset.lang, true);
    });
  });

  els.btnCloseAlert.addEventListener('click', hideAlert);
  els.btnBrandHome.addEventListener('click', () => switchView('landing'));

  els.btnSwitchMode.addEventListener('click', () => {
    switchView(state.activeView === 'vp' ? 'ai' : 'vp');
  });

  els.btnExitMain.addEventListener('click', () => {
    if (state.mainSiteUrl) {
      window.location.href = state.mainSiteUrl;
    } else {
      switchView('landing');
    }
  });

  // Landing cards
  const bindCard = (el, target) => {
    el.addEventListener('click', () => switchView(target));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        switchView(target);
      }
    });
  };
  bindCard(els.cardSelectVP, 'vp');
  bindCard(els.cardSelectAI, 'ai');

  // Virtual Bemor events
  els.btnVpRandom.addEventListener('click', () => startVpSession({ mode: 'random' }));
  els.btnVpManual.addEventListener('click', openManualCatalogDrawer);
  els.btnVpHistory.addEventListener('click', openVpHistoryDrawer);
  els.btnVpFinish.addEventListener('click', finishVpSession);
  els.btnToggleEvalMobile.addEventListener('click', () => els.evaluatorPanel.classList.toggle('open'));
  els.btnCloseEvalMobile.addEventListener('click', () => els.evaluatorPanel.classList.remove('open'));

  function bindComposer(mode, form, field, counter) {
    let frame = 0;
    field.addEventListener('input', () => {
      counter.textContent = field.value.length + ' / ' + field.maxLength;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        field.style.height = 'auto';
        field.style.height = Math.min(field.scrollHeight, 130) + 'px';
      });
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const message = field.value.trim();
      if (message) sendTurn(mode, message);
    });
    field.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        form.requestSubmit();
      }
    });
  }

  bindComposer('vp', els.vpChatForm, els.vpMessageInput, els.vpCharCounter);
  bindComposer('ai', els.aiChatForm, els.aiMessageInput, els.aiCharCounter);
  els.btnAiNewChat.addEventListener('click', createNewAiChat);
  els.btnToggleAiHistory.addEventListener('click', () => els.aiHistorySidebar.classList.toggle('open'));

  // Drawer close
  els.btnCloseDrawer.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.drawerOverlay.classList.contains('hidden')) closeDrawer();
  });
  els.drawerOverlay.addEventListener('click', (e) => {
    if (e.target === els.drawerOverlay) closeDrawer();
  });

  // Initial health & boot
  async function init() {
    connection('checking');
    applyLanguage(state.lang, false);
    try {
      const health = await apiJson('/api/health');
      state.mainSiteUrl = health.mainSiteUrl || '';
      connection(health.apiConfigured ? 'online' : 'unconfigured');
      if (!health.apiConfigured) {
        showAlert(word('unconfigured'));
      }
    } catch (err) {
      connection('offline');
      showAlert(err.message);
    }
  }

  bindAudio('vp');
  bindAudio('ai');
  window.addEventListener('offline', () => connection('offline'));
  window.addEventListener('online', () => {
    init();
  });
  window.addEventListener('pagehide', () => {
    clearTimeout(catalogTimer);
    stopMode(state.activeView);
    clearTimeout(assessment?.timer);
    assessment?.controller.abort();
    selection.ai?.abort();
    selection.vp?.abort();
  });
  init();
})();
