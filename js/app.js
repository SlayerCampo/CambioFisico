(function () {
  const { icon, DATA, Storage, Timer, Confetti, Realtime, Report } = window.FitCouple;

  const ALEJANDRO_TIMER_PRESETS = [
    { id: 'ale-60', group: 'Descanso / Isométrico', label: '60s', mode: 'countdown', workSec: 60, restSec: 0, rounds: 1 },
    { id: 'ale-90', group: 'Descanso / Isométrico', label: '90s', mode: 'countdown', workSec: 90, restSec: 0, rounds: 1 },
    { id: 'ale-120', group: 'Descanso / Isométrico', label: '2:00', mode: 'countdown', workSec: 120, restSec: 0, rounds: 1 },
    { id: 'ale-saco', group: 'Rounds', label: 'Saco 6×3m', mode: 'rounds', workSec: 180, restSec: 60, rounds: 6 },
    { id: 'ale-cuerda', group: 'Rounds', label: 'Cuerda 6×2m', mode: 'rounds', workSec: 120, restSec: 60, rounds: 6 }
  ];

  const EILEEN_TIMER_PRESETS = [
    { id: 'ei-30', group: 'Descanso / Isométrico', label: '30s', mode: 'countdown', workSec: 30, restSec: 0, rounds: 1 },
    { id: 'ei-45', group: 'Descanso / Isométrico', label: '45s', mode: 'countdown', workSec: 45, restSec: 0, rounds: 1 },
    { id: 'ei-60', group: 'Descanso / Isométrico', label: '60s', mode: 'countdown', workSec: 60, restSec: 0, rounds: 1 },
    { id: 'ei-75', group: 'Descanso / Isométrico', label: '75s', mode: 'countdown', workSec: 75, restSec: 0, rounds: 1 },
    { id: 'ei-90', group: 'Descanso / Isométrico', label: '90s', mode: 'countdown', workSec: 90, restSec: 0, rounds: 1 },
    { id: 'ei-120', group: 'Descanso / Isométrico', label: '2 min', mode: 'countdown', workSec: 120, restSec: 0, rounds: 1 },
    { id: 'ei-180', group: 'Descanso / Isométrico', label: '3 min', mode: 'countdown', workSec: 180, restSec: 0, rounds: 1 },
    {
      id: 'ei-hiit-tue',
      group: 'Modo HIIT Bajo Impacto',
      label: 'HIIT Mar (3×30/30)',
      mode: 'hiit',
      workSec: 30,
      restSec: 30,
      roundRestSec: 120,
      rounds: 3,
      exercises: DATA.EILEEN_HIIT_TUE_EXERCISES
    },
    {
      id: 'ei-hiit-wed',
      group: 'Modo HIIT Bajo Impacto',
      label: 'HIIT Mié (4×35/25)',
      mode: 'hiit',
      workSec: 35,
      restSec: 25,
      roundRestSec: 120,
      rounds: 4,
      exercises: DATA.EILEEN_HIIT_WED_EXERCISES
    },
    {
      id: 'ei-hiit-fri',
      group: 'Modo HIIT Bajo Impacto',
      label: 'HIIT Vie (3×35/25)',
      mode: 'hiit',
      workSec: 35,
      restSec: 25,
      roundRestSec: 120,
      rounds: 3,
      exercises: DATA.EILEEN_HIIT_TUE_EXERCISES
    }
  ];

  // Independent states (Alejandro vs Eileen)
  const state = Storage.loadState();
  const eileenState = Storage.loadEileenState();
  const todayKey = Storage.getTodayKey();
  const todayDow = new Date().getDay(); // 0=Sun, 1=Mon..6=Sat

  let currentView = 'menu'; // 'menu' | 'alejandro' | 'eileen'

  // Alejandro selection state
  let selectedWeek = Storage.getActiveWeek(state);
  let selectedDow = todayDow;
  let manualWorkoutOverride = null;

  // Eileen selection state (fixed Mon-Fri, or null for Sat/Sun rest)
  let eileenSelectedDow = todayDow; // 1..5 or 0/6

  let openNoteExerciseIds = new Set();
  let resetConfirmPending = false;
  let resetConfirmTimeout = null;
  let toastTimeout = null;

  // PWA & Offline Video Cache State
  function getExerciseVideos(ex) {
    if (!ex) return [];
    if (Array.isArray(ex.videos) && ex.videos.length > 0) return ex.videos;
    if (ex.video) return [ex.video];
    return [];
  }

  function collectAllVideoFiles() {
    const set = new Set();
    for (const w of [...Object.values(DATA.WORKOUTS), ...Object.values(DATA.EILEEN_DAYS)]) {
      for (const ex of w.exercises) {
        for (const v of getExerciseVideos(ex)) {
          if (v && v.localFile) set.add(v.localFile);
        }
      }
    }
    return [...set];
  }

  const ALL_VIDEO_FILES = collectAllVideoFiles();
  let deferredInstallPrompt = null;
  let cachedVideosCount = 0;
  let isCachingVideos = false;
  let cachingProgressText = '';
  const isStandalonePwa =
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;
  const isIosDevice = /iphone|ipad|ipod/i.test(navigator.userAgent || '');
  const canUseOfflineCache =
    typeof caches !== 'undefined' &&
    (window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  async function refreshCachedVideoCount() {
    if (!canUseOfflineCache) return;
    try {
      const cache = await caches.open('fitcouple-videos-v1');
      const keys = await cache.keys();
      const paths = new Set(keys.map((k) => new URL(k.url).pathname));
      cachedVideosCount = ALL_VIDEO_FILES.filter((f) =>
        [...paths].some((p) => p.endsWith('/' + f))
      ).length;
      if (currentView === 'menu') renderApp();
    } catch (_) {}
  }

  async function cacheAllVideosOffline() {
    if (!canUseOfflineCache || isCachingVideos) return;
    isCachingVideos = true;
    cachingProgressText = `Guardando 0 / ${ALL_VIDEO_FILES.length} videos...`;
    renderApp();
    try {
      const cache = await caches.open('fitcouple-videos-v1');
      let done = 0;
      for (const file of ALL_VIDEO_FILES) {
        const url = new URL(`./assets/videos/${file}`, window.location.href).href;
        const already = await cache.match(url);
        if (!already) {
          const res = await fetch(url);
          if (res.ok) await cache.put(url, res);
        }
        done++;
        cachedVideosCount = done;
        cachingProgressText = `Guardando ${done} / ${ALL_VIDEO_FILES.length} videos...`;
        if (currentView === 'menu') {
          const btn = document.getElementById('cache-videos-btn');
          if (btn) btn.querySelector('span').textContent = cachingProgressText;
        }
      }
      showToast('¡Todos los videos guardados para usar sin internet!');
    } catch (_) {
      showToast('No se pudieron descargar todos los videos. Revisa tu conexión.');
    } finally {
      isCachingVideos = false;
      cachingProgressText = '';
      await refreshCachedVideoCount();
    }
  }

  // Video modal state (supports single video AND multi-variant/multi-exercise tabs)
  let activeVideosList = [];
  let activeVideoIdx = 0;
  let activeVideo = null;
  let activeVideoSource = 'youtube';

  // DOM references (initialized before WorkoutTimer emits)
  const appShellEl = document.getElementById('app-shell');
  const lockScreenEl = document.getElementById('lock-screen');
  const lockFormEl = document.getElementById('lock-form');
  const lockInputEl = document.getElementById('lock-password-input');
  const lockErrorEl = document.getElementById('lock-error');
  const lockSubmitBtn = document.getElementById('lock-submit-btn');
  const loveOverlayStackEl = document.getElementById('love-overlay-stack');
  const openMessageBtn = document.getElementById('open-message-btn');
  const ownerModal = document.getElementById('owner-modal');
  const messageModal = document.getElementById('message-modal');
  const weeklyReportModal = document.getElementById('weekly-report-modal');
  const floatingTimerBarEl = document.getElementById('floating-timer-bar');
  const ftbClockEl = document.getElementById('ftb-clock');
  const ftbLabelEl = document.getElementById('ftb-label');
  const timerWakeLockPillEl = document.getElementById('timer-wakelock-pill');
  const timerVoiceBtnEl = document.getElementById('timer-voice-btn');

  const EXPRESS_SET = new Set(DATA.EXPRESS_EXERCISE_IDS || []);
  const expressModeByProfile = {
    alejandro: Boolean(state.completedDays[todayKey] && state.completedDays[todayKey].isExpress),
    eileen: Boolean(eileenState.completedDays[todayKey] && eileenState.completedDays[todayKey].isExpress)
  };

  let activeReportTab = 'week';
  let reportMonthYear = new Date().getFullYear();
  let reportMonthIdx = new Date().getMonth();
  let selectedCalendarDateKey = todayKey;

  function getVisibleExercises(workout, isExpress) {
    if (!workout || !Array.isArray(workout.exercises)) return [];
    if (!isExpress) return workout.exercises;
    const filtered = workout.exercises.filter((e) => EXPRESS_SET.has(e.id));
    return filtered.length > 0 ? filtered : workout.exercises.slice(0, 4);
  }

  function getExerciseSetCount(ex) {
    if (!ex) return 0;
    const setsStr = String(ex.sets || '');
    const m = setsStr.match(/(\d+)\s*(?:×|x\b|series|vueltas|rondas|rounds)/i);
    if (m) return Math.min(8, Math.max(0, Number(m[1])));
    const nm = String(ex.name || '').match(/(\d+)\s*(?:vueltas|rondas|series)/i);
    if (nm) return Math.min(8, Math.max(0, Number(nm[1])));
    return 0;
  }

  function parseReactionBody(rawBody) {
    const str = String(rawBody || '');
    const m = str.match(/^\[rx:([a-z0-9_-]+)\]\s*(.*)$/i);
    if (!m) return { reaction: null, text: str };
    const rx = (DATA.QUICK_REACTIONS || []).find((r) => r.id === m[1]);
    return { reaction: rx || null, text: m[2] || (rx ? rx.text : str) };
  }

  async function sendQuickReaction(rxId) {
    if (!deviceOwner) {
      ensureDeviceOwnerSelected();
      return;
    }
    const rx = (DATA.QUICK_REACTIONS || []).find((r) => r.id === rxId);
    if (!rx || !Realtime) return;
    const { sender, recipient, recipientName } = getMessagePair();
    try {
      await Realtime.sendLoveMessage(sender, recipient, '[rx:' + rx.id + '] ' + rx.text);
      if (messageModal && messageModal.classList.contains('is-open')) closeModal(messageModal);
      Confetti.launchCelebration('mini');
      showToast('Reacción "' + rx.label + '" enviada a ' + recipientName);
    } catch (err) {
      showToast(err.message || 'No se pudo enviar la reacción.');
    }
  }
  const messageFormEl = document.getElementById('message-form');
  const messageInputEl = document.getElementById('message-text-input');
  const messageSendBtn = document.getElementById('message-send-btn');

  const DEVICE_OWNER_KEY = 'fitcouple_device_owner_v1';
  let deviceOwner = (() => {
    try {
      const saved = localStorage.getItem(DEVICE_OWNER_KEY);
      return saved === 'alejandro' || saved === 'eileen' ? saved : '';
    } catch (_) {
      return '';
    }
  })();

  let loveBatchTimer = null;
  let isBatchShowing = false;
  let pendingOverlayQueue = [];
  const seenMessageDbIds = new Set();
  let partnerPresence = { alejandro: null, eileen: null };
  let pendingMsgCounts = { alejandro: 0, eileen: 0 };

  function getMessagePair() {
    const sender = deviceOwner || (currentView === 'eileen' ? 'eileen' : 'alejandro');
    const recipient = sender === 'eileen' ? 'alejandro' : 'eileen';
    return {
      sender,
      recipient,
      senderName: sender === 'eileen' ? 'Eileen' : 'Alejandro',
      recipientName: recipient === 'eileen' ? 'Eileen' : 'Alejandro'
    };
  }

  function setDeviceOwner(owner) {
    if (owner !== 'alejandro' && owner !== 'eileen') return;
    deviceOwner = owner;
    try {
      localStorage.setItem(DEVICE_OWNER_KEY, owner);
    } catch (_) {}
    if (ownerModal) closeModal(ownerModal);
    renderApp();
    syncMyPresence();
    if (Realtime) {
      Realtime.pullProfiles();
      if (currentView === deviceOwner) {
        Realtime.consumePendingMessages(deviceOwner);
      } else {
        Realtime.refreshPendingCounts();
      }
    }
    showToast('Este celular quedó configurado para ' + (owner === 'eileen' ? 'Eileen' : 'Alejandro'));
  }

  function ensureDeviceOwnerSelected() {
    if (!deviceOwner && ownerModal) {
      openModal(ownerModal);
    }
  }

  function isViewingPartnerReadOnly() {
    return Boolean(
      deviceOwner &&
      (currentView === 'alejandro' || currentView === 'eileen') &&
      currentView !== deviceOwner
    );
  }

  function renderReadOnlyBanner(ownerName) {
    return `
      <div class="readonly-banner" role="note">
        ${icon('shield', 16)}
        <span><strong>Modo solo lectura</strong> · Estás viendo la rutina de ${ownerName}; no se pueden marcar ejercicios ni editar notas por accidente.</span>
      </div>
    `;
  }

  const origSaveAle = Storage.saveState;
  const origSaveEi = Storage.saveEileenState;
  Storage.saveState = (obj) => {
    origSaveAle(obj);
    if (Realtime) Realtime.schedulePushProfile('alejandro', obj);
  };
  Storage.saveEileenState = (obj) => {
    origSaveEi(obj);
    if (Realtime) Realtime.schedulePushProfile('eileen', obj);
  };

  function formatShortTime(isoStr) {
    if (!isoStr) return 'ahora';
    try {
      const d = new Date(isoStr);
      if (Number.isNaN(d.getTime())) return 'ahora';
      return d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return 'ahora';
    }
  }

  function buildLoveCardEl(msg, delayMs) {
    const senderName = msg.sender === 'eileen' ? 'Eileen' : 'Alejandro';
    const parsed = parseReactionBody(msg.body);
    const isRx = Boolean(parsed.reaction);
    const badgeSrc = isRx ? parsed.reaction.badge : './assets/stickers/badge-heart.png';
    const titlePrefix = isRx ? 'Reacción de ' : 'Mensaje de ';
    const card = document.createElement('div');
    card.className = 'love-toast-card' + (isRx ? ' is-reaction' : '');
    card.style.animationDelay = delayMs + 'ms';
    card.innerHTML =
      '<img src="' + badgeSrc + '" alt="" class="love-overlay-ico" />' +
      '<div class="love-overlay-body">' +
        '<div class="love-toast-head">' +
          '<span class="love-overlay-from">' + titlePrefix + senderName + '</span>' +
          '<span class="love-toast-time">' + formatShortTime(msg.created_at || msg.createdAt) + '</span>' +
        '</div>' +
        '<div class="love-overlay-text">' + escapeHtml(parsed.text) + '</div>' +
      '</div>';
    if (isRx) Confetti.launchCelebration('mini');
    return card;
  }

  function dismissCurrentLoveBatch() {
    clearTimeout(loveBatchTimer);
    loveBatchTimer = null;
    if (!loveOverlayStackEl) return;
    loveOverlayStackEl.querySelectorAll('.love-toast-card').forEach((el) => el.classList.add('is-leaving'));
    setTimeout(() => {
      loveOverlayStackEl.innerHTML = '';
      loveOverlayStackEl.classList.remove('has-items');
      isBatchShowing = false;
      if (pendingOverlayQueue.length > 0) {
        showNextLoveBatch();
      }
    }, 230);
  }

  function showNextLoveBatch() {
    if (isBatchShowing || pendingOverlayQueue.length === 0 || !loveOverlayStackEl) return;
    isBatchShowing = true;
    loveOverlayStackEl.innerHTML = '';
    loveOverlayStackEl.classList.add('has-items');

    const maxHeight = Math.max(240, Math.floor(window.innerHeight * 0.72));
    const batchCards = [];

    while (pendingOverlayQueue.length > 0) {
      const nextMsg = pendingOverlayQueue.shift();
      const cardEl = buildLoveCardEl(nextMsg, batchCards.length * 90);
      loveOverlayStackEl.appendChild(cardEl);

      const totalHeight = loveOverlayStackEl.getBoundingClientRect().height;
      // If this card would exceed available screen space (and we already have >= 1 visible), defer to next tanda
      if (batchCards.length > 0 && totalHeight > maxHeight) {
        loveOverlayStackEl.removeChild(cardEl);
        pendingOverlayQueue.unshift(nextMsg);
        break;
      }
      batchCards.push(cardEl);
    }

    if (pendingOverlayQueue.length > 0) {
      const rem = pendingOverlayQueue.length;
      const footer = document.createElement('button');
      footer.type = 'button';
      footer.className = 'love-batch-footer';
      footer.textContent = '+' + rem + (rem === 1 ? ' mensaje más' : ' mensajes más') + ' en la siguiente tanda · Toca para continuar';
      loveOverlayStackEl.appendChild(footer);
    }

    if (Realtime) Realtime.playLoveChime();

    const stayMs = Math.min(11500, 4800 + batchCards.length * 1650);
    clearTimeout(loveBatchTimer);
    loveBatchTimer = setTimeout(dismissCurrentLoveBatch, stayMs);
  }

  function enqueueLoveMessages(messages) {
    const arr = Array.isArray(messages) ? messages : [messages];
    const valid = [];
    for (const m of arr) {
      if (!m || !m.body) continue;
      const dbId = m.id || m.dbId;
      if (dbId) {
        if (seenMessageDbIds.has(String(dbId))) continue;
        seenMessageDbIds.add(String(dbId));
      }
      valid.push(m);
    }
    if (valid.length === 0) return;
    pendingOverlayQueue.push(...valid);
    if (!isBatchShowing) {
      showNextLoveBatch();
    }
  }

  let lastLiveExerciseHint = '';

  function syncMyPresence(hintOverride) {
    if (typeof hintOverride === 'string') lastLiveExerciseHint = hintOverride;
    if (!Realtime) return;
    if (deviceOwner === 'alejandro' && currentView === 'alejandro') {
      const wId = getAleWorkoutId();
      const base = wId ? DATA.WORKOUTS[wId].title : 'Día de Descanso';
      Realtime.setPresence('alejandro', lastLiveExerciseHint || base);
    } else if (deviceOwner === 'eileen' && currentView === 'eileen') {
      const w = getEileenWorkout();
      const base = w ? w.title : 'Descanso Activo';
      Realtime.setPresence('eileen', lastLiveExerciseHint || base);
    } else {
      Realtime.setPresence('menu', '');
    }
  }

  function renderPartnerLiveBanner(partnerId) {
    const info = partnerPresence[partnerId];
    if (!info) return '';
    const name = partnerId === 'eileen' ? 'Eileen' : 'Alejandro';
    const rxHtml = (DATA.QUICK_REACTIONS || [])
      .map((r) => '<button type="button" class="live-rx-chip" data-live-rx="' + r.id + '"><img src="' + r.badge + '" alt="" /><span>' + r.label + '</span></button>')
      .join('');
    return '<div class="live-training-banner" role="status">' +
      '<span class="live-left"><span class="live-dot" aria-hidden="true"></span>' +
      '<span><strong>' + name + '</strong> está entrenando · ' + escapeHtml(info.workout) + '</span></span>' +
      '<button type="button" class="live-reply-btn" data-open-live-msg="1">Mensaje</button>' +
      '<div class="live-reactions-row">' + rxHtml + '</div>' +
      '</div>';
  }

  function openMessageComposer() {
    if (!deviceOwner) {
      ensureDeviceOwnerSelected();
      return;
    }
    const { recipientName } = getMessagePair();
    document.getElementById('message-modal-title').textContent = 'Mensaje para ' + recipientName;
    document.getElementById('message-modal-sub').textContent = 'Aparecerá flotando con sonido en la pantalla de ' + recipientName + ' y desaparecerá solito.';
    messageInputEl.value = '';
    openModal(messageModal);
    setTimeout(() => messageInputEl.focus(), 120);
  }

  const mainEl = document.getElementById('app-main');
  const topLeftEl = document.getElementById('top-left');
  const streakPillEl = document.getElementById('streak-pill');
  const streakCountEl = document.getElementById('streak-count');
  const openTimerBtn = document.getElementById('open-timer-btn');
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const metaThemeColor = document.getElementById('meta-theme-color');
  const toastEl = document.getElementById('app-toast');

  const videoModal = document.getElementById('video-modal');
  const celebrationModal = document.getElementById('celebration-modal');
  const timerModal = document.getElementById('timer-modal');

  let timerState = null;
  const workoutTimer = new Timer.WorkoutTimer((snapshot) => {
    timerState = snapshot;
    updateTimerUI();
  });

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 2400);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getDayMeta(dow) {
    return DATA.DAYS_META.find((d) => d.index === dow) || DATA.DAYS_META[0];
  }

  function getShortRoutineTag(workoutId) {
    if (workoutId === 'push') return 'Emp';
    if (workoutId === 'pull') return 'Tir';
    if (workoutId === 'legs') return 'Pie';
    return 'Desc';
  }

  function getAleWorkoutId() {
    if (manualWorkoutOverride) return manualWorkoutOverride;
    if (selectedDow === 0 || selectedDow === 6) return null;
    return DATA.PPL_ROTATION[selectedWeek][selectedDow] || null;
  }

  function isAleViewingToday() {
    return (
      selectedWeek === Storage.getActiveWeek(state) &&
      selectedDow === todayDow &&
      manualWorkoutOverride === null
    );
  }

  function getEileenWorkout() {
    if (eileenSelectedDow >= 1 && eileenSelectedDow <= 5) {
      return DATA.EILEEN_DAYS[eileenSelectedDow] || null;
    }
    return null;
  }

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    state.theme = t;
    document.documentElement.setAttribute('data-theme', t);
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', t === 'dark' ? '#1c1724' : '#fff6f8');
    }
    if (themeToggleBtn) {
      themeToggleBtn.innerHTML = t === 'dark' ? icon('sun', 19) : icon('moon', 19);
      themeToggleBtn.title = t === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo noche';
      themeToggleBtn.setAttribute('aria-label', themeToggleBtn.title);
    }
  }

  function navigateTo(view) {
    currentView = view;
    resetConfirmPending = false;
    openNoteExerciseIds.clear();
    window.scrollTo(0, 0);
    renderTimerPresets();
    renderApp();
    syncMyPresence();
    if (Realtime && deviceOwner && view === deviceOwner) {
      Realtime.consumePendingMessages(deviceOwner);
    }
  }

  function updateHeader() {
    const isMenu = currentView === 'menu';
    const isAle = currentView === 'alejandro';
    const isEileen = currentView === 'eileen';

    const activeState = isEileen ? eileenState : state;
    const { streak } = Storage.getStreakInfo(activeState);
    streakCountEl.textContent = `${streak} ${streak === 1 ? 'día' : 'días'}`;

    streakPillEl.style.display = isMenu ? 'none' : 'inline-flex';
    openTimerBtn.style.display = isMenu ? 'none' : 'inline-grid';
    if (openMessageBtn) {
      openMessageBtn.style.display = isMenu ? 'none' : 'inline-grid';
      const { recipientName } = getMessagePair();
      openMessageBtn.title = 'Enviar mensaje a ' + recipientName;
      openMessageBtn.setAttribute('aria-label', openMessageBtn.title);
    }

    if (isMenu) {
      topLeftEl.innerHTML = `<span class="top-brand-mini">Alejandro <span class="amp">&amp;</span> Eileen</span>`;
    } else {
      topLeftEl.innerHTML = `
        <button type="button" class="back-menu-btn" id="back-to-menu-btn">
          ${icon('chevronLeft', 16)}
          <span>Menú</span>
        </button>
        <span class="top-brand-mini">${isAle ? 'Alejandro' : 'Eileen'}</span>
      `;
      const backBtn = document.getElementById('back-to-menu-btn');
      if (backBtn) backBtn.addEventListener('click', () => navigateTo('menu'));
    }
  }

  function computeMenuProgress(workout, dayLog, doneInfo) {
    if (!workout || !Array.isArray(workout.exercises) || workout.exercises.length === 0) return null;
    const isExpress = Boolean(doneInfo && doneInfo.isExpress);
    const list = getVisibleExercises(workout, isExpress);
    const total = list.length;
    const checked = (dayLog && dayLog.checked) || {};
    const done = list.filter((ex) => checked[ex.id]).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return {
      done,
      total,
      pct,
      isExpress,
      isComplete: Boolean(doneInfo) || (done === total && total > 0)
    };
  }

  function renderChoiceProgressHtml(progress) {
    if (!progress) return '';
    const label = progress.isComplete
      ? `Completado · ${progress.done}/${progress.total}`
      : `Avance de hoy · ${progress.done}/${progress.total}`;
    return `
      <div class="choice-progress ${progress.isComplete ? 'is-complete' : ''}">
        <div class="choice-progress-meta">
          <span>${label}</span>
          <span class="choice-progress-pct tabular">${progress.pct}%</span>
        </div>
        <div class="choice-progress-track">
          <div class="choice-progress-fill" style="width:${progress.pct}%"></div>
        </div>
      </div>
    `;
  }

  function renderMenuView() {
    const aleStreak = Storage.getStreakInfo(state).streak;
    const eiStreak = Storage.getStreakInfo(eileenState).streak;

    const activeWeek = Storage.getActiveWeek(state);
    const aleTodayId = todayDow === 0 || todayDow === 6 ? null : DATA.PPL_ROTATION[activeWeek][todayDow];
    const aleLog = (state.dailyLogs && state.dailyLogs[todayKey]) || null;
    const aleDoneInfo = state.completedDays && state.completedDays[todayKey];

    let aleWorkout = (aleDoneInfo && aleDoneInfo.workoutId && DATA.WORKOUTS[aleDoneInfo.workoutId])
      || (aleTodayId ? DATA.WORKOUTS[aleTodayId] : null);
    if (aleLog && aleLog.checked) {
      const checkedCount = aleWorkout ? aleWorkout.exercises.filter((e) => aleLog.checked[e.id]).length : 0;
      if (checkedCount === 0) {
        const started = Object.values(DATA.WORKOUTS).find((w) => w.exercises.some((e) => aleLog.checked[e.id]));
        if (started) aleWorkout = started;
      }
    }
    const aleTodayText = aleWorkout ? `Hoy: ${aleWorkout.title}` : 'Hoy: Descanso';
    const aleProgress = computeMenuProgress(aleWorkout, aleLog, aleDoneInfo);

    const eiTodayWorkout = todayDow >= 1 && todayDow <= 5 ? DATA.EILEEN_DAYS[todayDow] : null;
    const eiLog = (eileenState.dailyLogs && eileenState.dailyLogs[todayKey]) || null;
    const eiDoneInfo = eileenState.completedDays && eileenState.completedDays[todayKey];

    let eiWorkout = (eiDoneInfo && eiDoneInfo.dayIndex && DATA.EILEEN_DAYS[eiDoneInfo.dayIndex])
      || eiTodayWorkout;
    if (eiLog && eiLog.checked) {
      const checkedCount = eiWorkout ? eiWorkout.exercises.filter((e) => eiLog.checked[e.id]).length : 0;
      if (checkedCount === 0) {
        const started = Object.values(DATA.EILEEN_DAYS).find((w) => w.exercises.some((e) => eiLog.checked[e.id]));
        if (started) eiWorkout = started;
      }
    }
    const eiTodayText = eiWorkout ? `Hoy: ${eiWorkout.title}` : 'Hoy: Descanso Activo';
    const eiProgress = computeMenuProgress(eiWorkout, eiLog, eiDoneInfo);

    const weekDates = Storage.getCurrentWeekDates();
    const coupleStreak = Storage.getCoupleStreakInfo(state, eileenState);
    const coupleStatusText = coupleStreak.bothDoneToday
      ? '¡Combo de hoy logrado entre los dos!'
      : coupleStreak.aleDoneToday
      ? 'Hoy completó Alejandro · Falta Eileen para el combo'
      : coupleStreak.eiDoneToday
      ? 'Hoy completó Eileen · Falta Alejandro para el combo'
      : 'Si ambos completan hoy suman un día juntos';

    const coupleStreakHtml = `
      <section class="couple-streak-card ${coupleStreak.bothDoneToday ? 'is-both-done' : ''}" aria-label="Racha en pareja">
        <div class="cs-left">
          <img src="./assets/stickers/badge-heart.png" alt="" decoding="async" />
          <div>
            <div class="cs-title">Racha en Pareja · ${coupleStreak.streak} ${coupleStreak.streak === 1 ? 'día' : 'días'} juntos</div>
            <div class="cs-sub">${coupleStatusText}</div>
          </div>
        </div>
        <span class="cs-badge tabular">${coupleStreak.totalCoupleDays} combos</span>
      </section>
    `;

    const weeklyReport = Report ? Report.buildWeeklyComparison(state, eileenState, weekDates, DATA, Storage) : null;
    const isWeekendReportDay = todayDow === 6 || todayDow === 0;
    const weeklyReportCardHtml = weeklyReport
      ? isWeekendReportDay
        ? `
          <button type="button" class="weekly-report-cta" id="open-weekly-report-btn">
            <div class="wr-cta-ico"><img src="./assets/stickers/badge-trophy.png" alt="" decoding="async" /></div>
            <div class="wr-cta-body">
              <span class="wr-cta-kicker">${todayDow === 6 ? 'Sábado · Cierre de semana' : 'Fin de semana · Resumen'}</span>
              <h3 class="wr-cta-title">Comparación de Rendimiento</h3>
              <p class="wr-cta-sub">Alejandro ${weeklyReport.ale.overallScore}% (${weeklyReport.ale.totalTimeLabel}) vs Eileen ${weeklyReport.ei.overallScore}% (${weeklyReport.ei.totalTimeLabel}) · Toca para ver gráficas y horarios</p>
            </div>
            <span class="choice-arrow">${icon('chevronRight', 18)}</span>
          </button>
        `
        : `
          <button type="button" class="weekly-preview-bar" id="open-weekly-report-btn">
            <span class="wr-preview-left">
              <img src="./assets/stickers/badge-trophy.png" alt="" decoding="async" />
              <span>
                <strong>Comparación semanal (se destaca el sábado)</strong>
                <span>Toca para ver el avance parcial de horas y barras</span>
              </span>
            </span>
            <span class="wr-preview-scores tabular">${weeklyReport.ale.overallScore}% · ${weeklyReport.ei.overallScore}% ${icon('chevronRight', 15)}</span>
          </button>
        `
      : '';

    return `
      <div class="home-menu">
        <section class="home-hero">
          <div class="home-sticker">
            <img src="./assets/stickers/couple-hero.gif" alt="Alejandro y Eileen entrenando juntos" decoding="async" />
          </div>
          <div class="home-kicker">
            ${icon('heartFilled', 12)}
            <span>Home Gym · En Pareja</span>
          </div>
          <h1 class="home-title">Alejandro <span class="amp">&amp;</span> Eileen</h1>
          <p class="home-sub">Elige tu perfil para abrir tu rutina, cronómetro y hábitos de hoy.</p>
        </section>

        ${coupleStreakHtml}

        <section class="menu-options" aria-label="Seleccionar perfil">
          <button type="button" class="menu-choice-card is-alejandro" data-choose-profile="alejandro">
            <div class="choice-sticker">
              <img src="./assets/stickers/couple-abs.gif" alt="Perfil de Alejandro" decoding="async" />
            </div>
            <div class="choice-body">
              <div class="choice-name-row">
                <img src="./assets/stickers/badge-pull.png" alt="" decoding="async" />
                <h2 class="choice-name">Alejandro</h2>
              </div>
              <p class="choice-meta">Ciclo PPL Rotativo · Semana ${activeWeek} · Saco y Cuerda</p>
              <div class="choice-pills">
                <span class="soft-pill peach">${aleTodayText}</span>
                <span class="soft-pill mint tabular">${aleStreak} ${aleStreak === 1 ? 'día' : 'días'} racha</span>
                ${partnerPresence.alejandro ? '<span class="soft-pill live-now"><span class="live-dot" style="width:7px;height:7px;"></span> Entrenando</span>' : ''}
                ${deviceOwner === 'alejandro' && pendingMsgCounts.alejandro > 0 ? `<span class="soft-pill rose">${pendingMsgCounts.alejandro} ${pendingMsgCounts.alejandro === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}</span>` : ''}
              </div>
              ${renderChoiceProgressHtml(aleProgress)}
            </div>
            <span class="choice-arrow">${icon('chevronRight', 18)}</span>
          </button>

          <button type="button" class="menu-choice-card is-eileen" data-choose-profile="eileen">
            <div class="choice-sticker">
              <img src="./assets/stickers/eileen-gym.gif" alt="Perfil de Eileen" decoding="async" />
            </div>
            <div class="choice-body">
              <div class="choice-name-row">
                <img src="./assets/stickers/badge-heart.png" alt="" decoding="async" />
                <h2 class="choice-name">Eileen</h2>
              </div>
              <p class="choice-meta">Rutina fija Lun–Vie · Fuerza, HIIT Bajo Impacto y Core</p>
              <div class="choice-pills">
                <span class="soft-pill rose">${eiTodayText}</span>
                <span class="soft-pill mint tabular">${eiStreak} ${eiStreak === 1 ? 'día' : 'días'} racha</span>
                ${partnerPresence.eileen ? '<span class="soft-pill live-now"><span class="live-dot" style="width:7px;height:7px;"></span> Entrenando</span>' : ''}
                ${deviceOwner === 'eileen' && pendingMsgCounts.eileen > 0 ? `<span class="soft-pill rose">${pendingMsgCounts.eileen} ${pendingMsgCounts.eileen === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}</span>` : ''}
              </div>
              ${renderChoiceProgressHtml(eiProgress)}
            </div>
            <span class="choice-arrow">${icon('chevronRight', 18)}</span>
          </button>
        </section>

        ${weeklyReportCardHtml}

        ${deviceOwner ? `
          <div class="device-owner-bar" aria-label="Dueño de este celular">
            <span>Este celular: <strong>${deviceOwner === 'eileen' ? 'Eileen' : 'Alejandro'}</strong></span>
            <button type="button" class="today-reset-btn" id="change-owner-btn">Cambiar</button>
          </div>
        ` : ''}

        ${renderPwaCard()}
      </div>
    `;
  }

  function renderPwaCard() {
    if (!canUseOfflineCache) return '';
    const allSaved = cachedVideosCount >= ALL_VIDEO_FILES.length;
    const statusPill = isStandalonePwa
      ? '<span class="soft-pill mint">App instalada</span>'
      : '<span class="soft-pill lav">Modo PWA</span>';

    const installBtnHtml =
      !isStandalonePwa && deferredInstallPrompt
        ? `<button type="button" class="pwa-btn is-primary" id="install-pwa-btn">
            ${icon('smartphone', 16)} <span>Instalar como App en el celular</span>
          </button>`
        : '';

    const iosHintHtml =
      !isStandalonePwa && !deferredInstallPrompt && isIosDevice
        ? `<div class="pwa-ios-hint">En iPhone: toca Compartir → "Agregar a pantalla de inicio"</div>`
        : !isStandalonePwa && !deferredInstallPrompt && canUseOfflineCache
        ? `<div class="pwa-ios-hint">En Android Chrome: menú (⋮) → "Instalar aplicación"</div>`
        : '';

    const videosBtnHtml = canUseOfflineCache
      ? `<button type="button" class="pwa-btn ${allSaved ? 'is-done' : ''}" id="cache-videos-btn" ${isCachingVideos ? 'disabled' : ''}>
          ${icon(allSaved ? 'check' : 'download', 16)}
          <span>${
            isCachingVideos
              ? cachingProgressText
              : allSaved
              ? `${ALL_VIDEO_FILES.length} / ${ALL_VIDEO_FILES.length} videos listos sin internet`
              : `Guardar videos para usar sin conexión (${cachedVideosCount}/${ALL_VIDEO_FILES.length})`
          }</span>
        </button>`
      : '';

    return `
      <section class="pwa-card" aria-label="Instalación y modo sin conexión">
        <div class="pwa-head">
          <span class="pwa-title">${icon('smartphone', 16)} <span>Modo App y Sin Conexión</span></span>
          ${statusPill}
        </div>
        <p class="pwa-desc">
          Las rutinas, stickers, cronómetro y hábitos ya funcionan sin internet al abrir la página. Si quieres ver también todos los videos en modo avión, guárdalos una sola vez aquí:
        </p>
        <div class="pwa-actions">
          ${installBtnHtml}
          ${videosBtnHtml}
        </div>
        ${iosHintHtml}
      </section>
    `;
  }

  function renderApp() {
    updateHeader();
    if (currentView === 'menu') {
      mainEl.innerHTML = renderMenuView();
    } else if (currentView === 'eileen') {
      mainEl.innerHTML = renderEileenView();
    } else {
      mainEl.innerHTML = renderAlejandroView();
    }
    bindDynamicEvents();
  }

  // ==========================================================================
  // ALEJANDRO VIEW
  // ==========================================================================

  function renderAlejandroView() {
    const readOnly = isViewingPartnerReadOnly();
    const dayLog = Storage.ensureDayLog(state, todayKey);
    const activeWorkoutId = getAleWorkoutId();
    const workout = activeWorkoutId ? DATA.WORKOUTS[activeWorkoutId] : null;
    const isTodayCompleted = Boolean(state.completedDays[todayKey]);
    const { streak, totalWorkouts } = Storage.getStreakInfo(state);
    const weekDates = Storage.getCurrentWeekDates();

    const isExpress = readOnly
      ? Boolean(state.completedDays[todayKey] && state.completedDays[todayKey].isExpress)
      : Boolean(expressModeByProfile.alejandro);
    const displayExercises = workout ? getVisibleExercises(workout, isExpress) : [];

    let progressHtml = '';
    if (workout) {
      const total = displayExercises.length;
      const done = displayExercises.filter((ex) => dayLog.checked[ex.id]).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      const isComplete = done === total && total > 0;
      progressHtml = `
        <div class="progress-sticky ${isComplete ? 'is-complete' : ''}">
          <div class="progress-meta">
            <span class="progress-label">
              ${icon(isComplete ? 'trophy' : 'zap', 15)}
              <span>${isComplete ? 'Rutina lista para cerrar el día' : (isExpress ? 'Express 30m · ' + workout.title : workout.title)}</span>
            </span>
            <span class="progress-count tabular">${done} / ${total} ejercicios · ${pct}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    }

    const rulesHtml = `
      <section class="accordion-card ${state.goldenRulesOpen ? 'is-open' : ''}" id="golden-rules-card">
        <button type="button" class="accordion-trigger" id="toggle-golden-rules" aria-expanded="${state.goldenRulesOpen}">
          <span class="accordion-left">
            <span class="gold-icon-badge">${icon('crown', 16)}</span>
            <span>Reglas de Oro del Entreno</span>
          </span>
          <span class="accordion-chevron">${icon('chevronDown', 18)}</span>
        </button>
        <div class="accordion-body">
          <div class="rules-list">
            ${DATA.GOLDEN_RULES.map(
              (r) => `
              <div class="rule-item">
                ${icon(r.icon, 17)}
                <div>
                  <div class="rule-title">${r.title}</div>
                  <div class="rule-detail">${r.detail}</div>
                </div>
              </div>
            `
            ).join('')}
          </div>
        </div>
      </section>
    `;

    const scheduleHtml = `
      <section class="schedule-card" aria-label="Calendario y ciclo PPL">
        <div class="schedule-top">
          <span class="schedule-heading">
            ${icon('calendar', 15)}
            <span>Ciclo PPL Rotativo · 3 Semanas</span>
          </span>
          ${
            !isAleViewingToday()
              ? `<button type="button" class="today-reset-btn" id="back-to-today-btn">
                  ${icon('rotateCcw', 13)} <span>Volver a hoy</span>
                </button>`
              : `<span class="section-subtitle">${getDayMeta(todayDow).full} · Hoy</span>`
          }
        </div>

        <div class="week-pills" role="group">
          ${[1, 2, 3]
            .map(
              (w) => `
            <button type="button" class="week-pill ${selectedWeek === w ? 'is-active' : ''}" data-week="${w}">
              Semana ${w}
            </button>
          `
            )
            .join('')}
        </div>

        <div class="day-strip" role="group">
          ${DATA.DAYS_META.map((d) => {
            const wId = d.index === 0 || d.index === 6 ? null : DATA.PPL_ROTATION[selectedWeek][d.index];
            const dateItem = weekDates.find((x) => x.dayIndex === d.index);
            const isDone = dateItem ? Boolean(state.completedDays[dateItem.dateKey]) : false;
            const isSelected = manualWorkoutOverride === null && selectedDow === d.index;
            const isToday = d.index === todayDow;
            return `
              <button type="button" class="day-btn ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''} ${isDone ? 'is-done' : ''}" data-dow="${d.index}">
                <span class="d-short">${d.short}</span>
                <span class="d-type">${getShortRoutineTag(wId)}</span>
                <span class="d-done-mark">${icon('check', 10)}</span>
              </button>
            `;
          }).join('')}
        </div>

        <div class="quick-jump-row">
          <span class="quick-jump-label">Ir directo:</span>
          <div class="quick-jump-btns">
            ${['push', 'pull', 'legs']
              .map((id) => {
                const w = DATA.WORKOUTS[id];
                return `
                <button type="button" class="jump-pill ${activeWorkoutId === id ? 'is-active' : ''}" data-jump="${id}">
                  <img src="${w.badge}" alt="" decoding="async" />
                  <span>${w.shortLabel}</span>
                </button>
              `;
              })
              .join('')}
          </div>
        </div>
      </section>
    `;

    let routineHtml = '';
    if (!workout) {
      routineHtml = renderAleRestCard();
    } else {
      const dayLabel = manualWorkoutOverride !== null ? 'Vista manual' : `${getDayMeta(selectedDow).full} · Sem ${selectedWeek}`;
      routineHtml = `
        <section class="hero-card">
          <img class="hero-bg" src="${workout.banner}" alt="" decoding="async" />
          <div class="hero-scrim"></div>
          <div class="hero-content">
            <div class="hero-info">
              <div class="hero-chip-row">
                <span class="hero-chip"><img src="${workout.badge}" alt="" decoding="async" /><span>${workout.code} · ${workout.shortLabel}</span></span>
                <span class="hero-day-tag">${dayLabel}</span>
              </div>
              <h2 class="hero-title">${workout.title}</h2>
              <p class="hero-muscles">${workout.muscles}</p>
              <p class="hero-tagline">${workout.tagline}</p>
            </div>
            <div class="hero-sticker-frame">
              <img src="${workout.sticker}" alt="Sticker de pareja entrenando" decoding="async" />
            </div>
          </div>
        </section>

        ${
          !readOnly
            ? `
              <div class="express-bar ${isExpress ? 'is-express' : ''}">
                <div class="express-info">
                  <div class="express-title">${icon('bolt', 14)} <span>${isExpress ? 'Modo Express Activo (30 min)' : '¿Poco tiempo hoy? Modo Express (30m)'}</span></div>
                  <div class="express-sub">${isExpress ? `Solo los ${displayExercises.length} ejercicios esenciales para salvar tu racha y quedar registrado en estadísticas.` : 'Reduce la rutina a los 4 ejercicios clave para no perder la racha.'}</div>
                </div>
                <button type="button" class="express-toggle-btn" id="toggle-express-btn">${isExpress ? 'Ver completa' : 'Activar 30m'}</button>
              </div>
            `
            : isExpress
            ? `<div class="express-bar is-express"><div class="express-info"><div class="express-title">${icon('bolt', 14)} <span>Entreno en Modo Express (30 min)</span></div></div></div>`
            : ''
        }

        <div class="section-header">
          <h3 class="section-title">${icon('dumbbell', 15)} <span>${isExpress ? 'Ejercicios esenciales (30m)' : 'Ejercicios del día'}</span></h3>
          <span class="section-subtitle">${displayExercises.length} bloques</span>
        </div>
        <div class="exercise-list">
          ${displayExercises.map((ex, idx) => renderExerciseCard(ex, idx, dayLog, state.exerciseNotes, readOnly)).join('')}
        </div>

        ${readOnly ? `
          <section class="finish-panel is-readonly">
            <div class="finish-readonly-status ${isTodayCompleted ? 'is-done' : ''}">
              ${isTodayCompleted ? `${icon('check', 17)} <span>Alejandro ya completó su entreno de hoy · Racha: ${streak} ${streak === 1 ? 'día' : 'días'}</span>` : `${icon('shield', 15)} <span>Racha actual de Alejandro: ${streak} ${streak === 1 ? 'día' : 'días'} · Total: ${totalWorkouts}</span>`}
            </div>
          </section>
        ` : `
        <section class="finish-panel">
          <button type="button" class="finish-btn ${isTodayCompleted ? 'is-already-done' : ''}" id="finish-day-btn">
            ${
              isTodayCompleted
                ? `${icon('check', 20)} <span>Entreno de hoy registrado · Ver celebración</span>`
                : `<img src="./assets/stickers/badge-fire.png" alt="" decoding="async" /><span>Terminar el Día</span><img src="./assets/stickers/badge-heart.png" alt="" decoding="async" />`
            }
          </button>
          <div class="finish-sub-row">
            <span>Racha actual: <strong style="color:var(--text-primary)">${streak} ${streak === 1 ? 'día' : 'días'}</strong> · Total: <strong style="color:var(--peach-text)">${totalWorkouts}</strong></span>
            <button type="button" class="reset-day-btn" id="reset-day-btn">
              ${icon('rotateCcw', 13)} <span>${resetConfirmPending ? '¿Confirmar reinicio?' : 'Reiniciar día'}</span>
            </button>
          </div>
        </section>`}
      `;
    }

    return (readOnly ? renderReadOnlyBanner('Alejandro') : '') + renderPartnerLiveBanner('eileen') + progressHtml + rulesHtml + scheduleHtml + routineHtml + renderWeeklyHistory(state, weekDates, totalWorkouts) + renderAleHabits(dayLog, readOnly);
  }

  function renderAleRestCard() {
    const dayName = getDayMeta(selectedDow).full;
    return `
      <section class="rest-card">
        <div class="rest-sticker-wrap"><img src="./assets/stickers/rest-sleep.gif" alt="Pareja descansando" decoding="async" /></div>
        <div class="rest-pill">${icon('moon', 13)} <span>${dayName} · Recuperación</span></div>
        <h2 class="rest-title">Día de Descanso y Recuperación</h2>
        <p class="rest-copy">El músculo crece mientras descansas. Aprovecha hoy para recargar energía, cuidar tu ciclo de sueño y mantener tus hábitos diarios al 100%.</p>
        <div class="rest-pillars">
          <div class="rest-pillar"><img src="./assets/stickers/badge-moon.png" alt="" decoding="async" />Dormir bien<span>8–9 horas</span></div>
          <div class="rest-pillar"><img src="./assets/stickers/badge-water.png" alt="" decoding="async" />Hidratación<span>3.5 – 4 L</span></div>
          <div class="rest-pillar"><img src="./assets/stickers/badge-shield.png" alt="" decoding="async" />Kegel<span>5 min hoy</span></div>
        </div>
        <p class="rest-actions-title">¿Quieres revisar o recuperar una rutina hoy?</p>
        <div class="rest-actions">
          ${['push', 'pull', 'legs']
            .map((id) => {
              const w = DATA.WORKOUTS[id];
              return `<button type="button" class="rest-open-btn" data-jump="${id}"><img src="${w.badge}" alt="" decoding="async" /><span>${w.shortLabel}</span></button>`;
            })
            .join('')}
        </div>
      </section>
    `;
  }
  // ==========================================================================
  // EILEEN VIEW (Independent eileen_ State, Fixed Mon-Fri, HIIT & Rest Timers)
  // ==========================================================================

  function renderEileenView() {
    const readOnly = isViewingPartnerReadOnly();
    const dayLog = Storage.ensureEileenDayLog(eileenState, todayKey);
    const workout = getEileenWorkout();
    const isTodayCompleted = Boolean(eileenState.completedDays[todayKey]);
    const { streak, totalWorkouts } = Storage.getStreakInfo(eileenState);
    const weekDates = Storage.getCurrentWeekDates();
    const isViewingToday = eileenSelectedDow === todayDow;

    const isExpress = readOnly
      ? Boolean(eileenState.completedDays[todayKey] && eileenState.completedDays[todayKey].isExpress)
      : Boolean(expressModeByProfile.eileen);
    const displayExercises = workout ? getVisibleExercises(workout, isExpress) : [];

    let progressHtml = '';
    if (workout) {
      const total = displayExercises.length;
      const done = displayExercises.filter((ex) => dayLog.checked[ex.id]).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      const isComplete = done === total && total > 0;
      progressHtml = `
        <div class="progress-sticky ${isComplete ? 'is-complete' : ''}">
          <div class="progress-meta">
            <span class="progress-label">
              ${icon(isComplete ? 'trophy' : 'heartFilled', 15)}
              <span>${isComplete ? 'Rutina lista para cerrar el día' : (isExpress ? 'Express 30m · ' + workout.title : workout.title)}</span>
            </span>
            <span class="progress-count tabular">${done} / ${total} ejercicios · ${pct}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    }

    const guideHtml = `
      <section class="accordion-card ${eileenState.guideOpen ? 'is-open' : ''}" id="eileen-guide-card">
        <button type="button" class="accordion-trigger" id="toggle-eileen-guide" aria-expanded="${eileenState.guideOpen}">
          <span class="accordion-left">
            <span class="gold-icon-badge">${icon('sparkles', 16)}</span>
            <span>Guía Rápida y Tiempos</span>
          </span>
          <span class="accordion-chevron">${icon('chevronDown', 18)}</span>
        </button>
        <div class="accordion-body">
          <div class="rules-list">
            ${DATA.EILEEN_GUIDE.map(
              (g) => `
              <div class="rule-item">
                ${icon(g.icon, 17)}
                <div>
                  <div class="rule-title">${g.title}</div>
                  <div class="rule-detail">${g.detail}</div>
                </div>
              </div>
            `
            ).join('')}
          </div>
        </div>
      </section>
    `;

    const fixedScheduleHtml = `
      <section class="schedule-card" aria-label="Horario fijo lunes a viernes de Eileen">
        <div class="schedule-top">
          <span class="schedule-heading">
            ${icon('calendar', 15)}
            <span>Semana Fija · Lunes a Viernes</span>
          </span>
          ${
            !isViewingToday
              ? `<button type="button" class="today-reset-btn" id="eileen-back-today-btn">
                  ${icon('rotateCcw', 13)} <span>Volver a hoy</span>
                </button>`
              : `<span class="section-subtitle">${getDayMeta(todayDow).full} · Hoy</span>`
          }
        </div>

        <div class="eileen-day-strip" role="group">
          ${[1, 2, 3, 4, 5]
            .map((dow) => {
              const w = DATA.EILEEN_DAYS[dow];
              const meta = getDayMeta(dow);
              const dateItem = weekDates.find((x) => x.dayIndex === dow);
              const isDone = dateItem ? Boolean(eileenState.completedDays[dateItem.dateKey]) : false;
              const isSelected = eileenSelectedDow === dow;
              const isToday = dow === todayDow;
              return `
                <button type="button" class="eileen-day-btn ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''} ${isDone ? 'is-done' : ''}" data-eileen-dow="${dow}">
                  <span class="d-short">${meta.short}</span>
                  <span class="d-type">${w.shortTag}</span>
                  <span class="d-done-mark">${icon('check', 10)}</span>
                </button>
              `;
            })
            .join('')}
        </div>

        <div class="weekend-pill-row">
          <span>Sáb y Dom: Descanso activo y estiramientos</span>
          <button type="button" class="today-reset-btn" data-eileen-dow="6">Ver descanso</button>
        </div>
      </section>
    `;

    let routineHtml = '';
    if (!workout) {
      routineHtml = renderEileenRestCard();
    } else {
      routineHtml = `
        <section class="hero-card">
          <img class="hero-bg" src="${workout.banner}" alt="" decoding="async" />
          <div class="hero-scrim"></div>
          <div class="hero-content">
            <div class="hero-info">
              <div class="hero-chip-row">
                <span class="hero-chip"><img src="${workout.badge}" alt="" decoding="async" /><span>${workout.code}</span></span>
                <span class="hero-day-tag">75–95 min · En casa</span>
              </div>
              <h2 class="hero-title">${workout.title}</h2>
              <p class="hero-muscles">${workout.muscles}</p>
              <p class="hero-tagline">${workout.tagline}</p>
            </div>
            <div class="hero-sticker-frame">
              <img src="${workout.sticker}" alt="Sticker de Eileen entrenando" decoding="async" />
            </div>
          </div>
        </section>

        ${
          !readOnly
            ? `
              <div class="express-bar ${isExpress ? 'is-express' : ''}">
                <div class="express-info">
                  <div class="express-title">${icon('bolt', 14)} <span>${isExpress ? 'Modo Express Activo (30 min)' : '¿Poco tiempo hoy? Modo Express (30m)'}</span></div>
                  <div class="express-sub">${isExpress ? `Solo los ${displayExercises.length} bloques clave para salvar tu racha y quedar en el resumen semanal.` : 'Versión corta de 30 minutos con los ejercicios esenciales.'}</div>
                </div>
                <button type="button" class="express-toggle-btn" id="toggle-express-btn">${isExpress ? 'Ver completa' : 'Activar 30m'}</button>
              </div>
            `
            : isExpress
            ? `<div class="express-bar is-express"><div class="express-info"><div class="express-title">${icon('bolt', 14)} <span>Entreno en Modo Express (30 min)</span></div></div></div>`
            : ''
        }

        <div class="section-header">
          <h3 class="section-title">${icon('heart', 15)} <span>${isExpress ? 'Esenciales del ' + workout.dayName + ' (30m)' : 'Rutina del ' + workout.dayName}</span></h3>
          <span class="section-subtitle">${displayExercises.length} bloques</span>
        </div>
        <div class="exercise-list">
          ${displayExercises.map((ex, idx) => renderExerciseCard(ex, idx, dayLog, eileenState.exerciseNotes, readOnly)).join('')}
        </div>

        ${readOnly ? `
          <section class="finish-panel is-readonly">
            <div class="finish-readonly-status ${isTodayCompleted ? 'is-done' : ''}">
              ${isTodayCompleted ? `${icon('check', 17)} <span>Eileen ya completó su entreno de hoy · Racha: ${streak} ${streak === 1 ? 'día' : 'días'}</span>` : `${icon('shield', 15)} <span>Racha actual de Eileen: ${streak} ${streak === 1 ? 'día' : 'días'} · Total: ${totalWorkouts}</span>`}
            </div>
          </section>
        ` : `
        <section class="finish-panel">
          <button type="button" class="finish-btn ${isTodayCompleted ? 'is-already-done' : ''}" id="finish-day-btn">
            ${
              isTodayCompleted
                ? `${icon('check', 20)} <span>Entreno de hoy registrado · Ver celebración</span>`
                : `<img src="./assets/stickers/badge-heart.png" alt="" decoding="async" /><span>Terminar el Día</span><img src="./assets/stickers/badge-fire.png" alt="" decoding="async" />`
            }
          </button>
          <div class="finish-sub-row">
            <span>Tu racha: <strong style="color:var(--text-primary)">${streak} ${streak === 1 ? 'día' : 'días'}</strong> · Total: <strong style="color:var(--peach-text)">${totalWorkouts}</strong></span>
            <button type="button" class="reset-day-btn" id="reset-day-btn">
              ${icon('rotateCcw', 13)} <span>${resetConfirmPending ? '¿Confirmar reinicio?' : 'Reiniciar día'}</span>
            </button>
          </div>
        </section>`}
      `;
    }

    return (readOnly ? renderReadOnlyBanner('Eileen') : '') + renderPartnerLiveBanner('alejandro') + progressHtml + guideHtml + fixedScheduleHtml + routineHtml + renderWeeklyHistory(eileenState, weekDates, totalWorkouts) + renderEileenHabits(dayLog, readOnly);
  }

  function renderEileenRestCard() {
    const dayName = eileenSelectedDow === 0 ? 'Domingo' : 'Sábado';
    return `
      <section class="rest-card">
        <div class="rest-sticker-wrap">
          <img src="./assets/stickers/rest-sleep.gif" alt="Descanso activo y recuperación" decoding="async" />
        </div>
        <div class="rest-pill">${icon('heartFilled', 13)} <span>${dayName} · Fin de semana</span></div>
        <h2 class="rest-title">Descanso Activo y Recuperación</h2>
        <p class="rest-copy">
          Hoy toca consentir el cuerpo: toma buena agua, duerme delicioso y haz 10 minutitos de estiramientos suaves para volver con toda el lunes.
        </p>
        <div class="rest-pillars">
          <div class="rest-pillar"><img src="./assets/stickers/badge-water.png" alt="" decoding="async" />Hidratación<span>2.5 – 3.0 L</span></div>
          <div class="rest-pillar"><img src="./assets/stickers/badge-moon.png" alt="" decoding="async" />Sueño<span>7.5 – 8.5 h</span></div>
          <div class="rest-pillar"><img src="./assets/stickers/eileen/badge-rest.png" alt="" decoding="async" />Estirar<span>10 min suave</span></div>
        </div>
        <p class="rest-actions-title">¿Quieres revisar o recuperar algún día?</p>
        <div class="eileen-day-strip" style="margin-bottom:0;">
          ${[1, 2, 3, 4, 5]
            .map((dow) => {
              const w = DATA.EILEEN_DAYS[dow];
              return `<button type="button" class="eileen-day-btn" data-eileen-dow="${dow}"><span class="d-short">${getDayMeta(dow).short}</span><span class="d-type">${w.shortTag}</span></button>`;
            })
            .join('')}
        </div>
      </section>
    `;
  }

  // ==========================================================================
  // SHARED COMPONENTS (Exercise Card, Weekly History, Habits)
  // ==========================================================================

  function renderExerciseCard(ex, idx, dayLog, notesMap, readOnly = false) {
    const isChecked = Boolean(dayLog.checked[ex.id]);
    const savedNote = notesMap[ex.id] || '';
    const isNoteOpen = !readOnly && openNoteExerciseIds.has(ex.id);
    const num = String(idx + 1).padStart(2, '0');

    const restPillHtml = ex.restLabel
      ? ex.restSec > 0
        ? `<button type="button" class="ex-rest-pill tabular" data-quick-rest="${ex.restSec}" title="Tocar para iniciar descanso de ${ex.restSec}s">
            ${icon('timer', 13)} <span>${ex.restLabel}</span>
          </button>`
        : `<span class="ex-rest-pill">${ex.restLabel}</span>`
      : '';

    return `
      <article class="exercise-card ${isChecked ? 'is-checked' : ''} ${ex.isFinisher ? 'is-finisher' : ''}" data-ex-card="${ex.id}">
        <div class="ex-top">
          <button type="button" class="ex-check-btn ${readOnly ? 'is-readonly' : ''}" data-toggle-ex="${ex.id}" aria-pressed="${isChecked}" ${readOnly ? 'disabled aria-disabled="true"' : ''} aria-label="Marcar ${escapeHtml(ex.name)}">
            <span class="ex-check-box">${icon('check', 16)}</span>
          </button>

          <div class="ex-body">
            <div class="ex-meta-row">
              <span class="ex-index tabular">${num}</span>
              <span class="ex-cat">${ex.category}</span>
            </div>
            <h4 class="ex-name">${ex.name}</h4>
            <div class="ex-badges-row">
              <div class="ex-sets-pill tabular">${ex.sets}</div>
              ${restPillHtml}
            </div>
            <p class="ex-note">${ex.note}</p>
            ${(() => {
              const totalSets = getExerciseSetCount(ex);
              if (totalSets <= 1) return '';
              const rawDone = dayLog.setsDone && typeof dayLog.setsDone[ex.id] === 'number'
                ? dayLog.setsDone[ex.id]
                : (isChecked ? totalSets : 0);
              const doneSets = Math.min(totalSets, Math.max(0, rawDone));
              let bubbles = '';
              for (let s = 1; s <= totalSets; s++) {
                const filled = s <= doneSets;
                bubbles += `<button type="button" class="set-bubble tabular ${filled ? 'is-done' : ''} ${readOnly ? 'is-readonly' : ''}" data-set-bubble="${ex.id}" data-set-num="${s}" data-set-total="${totalSets}" ${readOnly ? 'disabled' : ''} aria-label="Serie ${s} de ${totalSets}">${filled ? icon('check', 13) : s}</button>`;
              }
              return `
                <div class="set-bubbles-row">
                  <span class="set-bubbles-label">Series (${doneSets}/${totalSets}):</span>
                  <div class="set-bubbles-list">${bubbles}</div>
                </div>
              `;
            })()}
          </div>
        </div>

        <div class="ex-actions">
          ${
            getExerciseVideos(ex).length > 0
              ? `<button type="button" class="video-btn" data-open-video="${ex.id}">
                  ${icon('playCircle', 16)} <span>${
                    ex.videoBtnLabel ||
                    (getExerciseVideos(ex).length > 1
                      ? `Ver técnica (${getExerciseVideos(ex).length})`
                      : 'Ver técnica')
                  }</span>
                </button>`
              : ''
          }
          ${
            ex.timerPreset
              ? `<button type="button" class="timer-launch-btn" data-launch-timer="${ex.id}">
                  ${icon('timer', 15)} <span>${ex.timerPreset.label}</span>
                </button>`
              : ''
          }
          ${!readOnly && !savedNote && !isNoteOpen ? `<button type="button" class="note-toggle-btn" data-toggle-note="${ex.id}">
            ${icon('note', 14)} <span>Peso / nota</span>
          </button>` : ''}
        </div>

        ${
          readOnly
            ? savedNote
              ? `
                <div class="note-readonly-card">
                  <div class="note-readonly-head"><span class="note-readonly-title">${icon('note', 13)} <span>Anotación de ${currentView === 'eileen' ? 'Eileen' : 'Alejandro'}</span></span></div>
                  <p class="note-readonly-text">${escapeHtml(savedNote)}</p>
                </div>
              `
              : ''
            : isNoteOpen
            ? `<div class="ex-log-row is-open" data-note-row="${ex.id}">
                <textarea
                  rows="3"
                  class="ex-log-input ex-log-textarea"
                  data-note-input="${ex.id}"
                  placeholder="${currentView === 'eileen' ? 'Ej: mochila con 4 libros · sensaciones del ejercicio' : 'Ej: peso usado · sensaciones · notas del ejercicio'}"
                  autocomplete="off"
                >${escapeHtml(savedNote)}</textarea>
              </div>`
            : savedNote
            ? `
                <button type="button" class="note-readonly-card is-editable" data-toggle-note="${ex.id}">
                  <div class="note-readonly-head">
                    <span class="note-readonly-title">${icon('note', 13)} <span>Tu anotación</span></span>
                    <span class="note-edit-hint">Tocar para editar</span>
                  </div>
                  <p class="note-readonly-text">${escapeHtml(savedNote)}</p>
                </button>
              `
            : ''
        }
      </article>
    `;
  }

  function renderWeeklyHistory(profileState, weekDates, totalWorkouts) {
    const doneThisWeek = weekDates.filter((d) => profileState.completedDays[d.dateKey]).length;
    return `
      <section class="history-strip" aria-label="Historial semanal">
        <div class="history-head">
          <span class="history-title">
            <img src="./assets/stickers/badge-trophy.png" alt="" decoding="async" />
            <span>Historial de esta semana</span>
          </span>
          <span class="history-total tabular">${doneThisWeek}/5 días · ${totalWorkouts} total</span>
        </div>
        <div class="history-dots">
          ${weekDates
            .map((d) => {
              const meta = getDayMeta(d.dayIndex);
              const doneInfo = profileState.completedDays[d.dateKey];
              const isToday = d.dateKey === todayKey;
              return `
              <div class="h-day ${doneInfo ? 'is-completed' : ''} ${isToday ? 'is-today' : ''}">
                <div class="h-dot">${doneInfo ? icon('check', 14) : d.dayNum}</div>
                <span>${meta.short}</span>
              </div>
            `;
            })
            .join('')}
        </div>
      </section>
    `;
  }

  function renderAleHabits(dayLog, readOnly = false) {
    const cfg = DATA.HABITS_CONFIG;
    const liters = (dayLog.waterMl / 1000).toFixed(2);
    const waterPct = Math.min(100, Math.round((dayLog.waterMl / cfg.waterMaxMl) * 100));
    const waterGoalHit = dayLog.waterMl >= cfg.waterGoalMl;
    const sleepDoneCount = cfg.sleepItems.filter((it) => dayLog.sleep[it.id]).length;
    const kegelDoneCount = cfg.kegelItems.filter((it) => dayLog.kegel[it.id]).length;
    const neckWeekCount = Storage.getNeckCountThisWeek(state);

    return `
      <div class="section-header" style="margin-top:22px;">
        <h3 class="section-title">${icon('sparkles', 15)} <span>Hábitos Diarios y Extras</span></h3>
        <span class="section-subtitle">Hoy</span>
      </div>
      <section class="habits-grid">
        <article class="habit-card">
          <div class="habit-header">
            <div class="habit-title-wrap">
              <div class="habit-3d-icon"><img src="./assets/stickers/badge-water.png" alt="" decoding="async" /></div>
              <div><h4 class="habit-title">Hidratación</h4><div class="habit-sub">Meta: 3.5 a 4.0 Litros diarios</div></div>
            </div>
            <span class="habit-badge tabular ${waterGoalHit ? 'is-goal' : ''}">${liters} L / 4.0 L</span>
          </div>
          <div class="water-bar-wrap"><div class="water-bar-fill" style="width:${waterPct}%"></div><div class="water-goal-marker"></div></div>
          ${readOnly ? '' : `<div class="water-controls">
            <button type="button" class="water-btn is-minus" data-water="-250" aria-label="Restar 250 ml">${icon('minus', 16)}</button>
            <button type="button" class="water-btn" data-water="250">${icon('plus', 15)} <span>250 ml</span></button>
            <button type="button" class="water-btn" data-water="500">${icon('plus', 15)} <span>500 ml</span></button>
          </div>`}
          <div class="water-tip">${icon('info', 15)} <span>Si sudaste fuerte con el saco o la cuerda, agrega electrolitos o una pizca de sal marina a tu vaso.</span></div>
        </article>

        <article class="habit-card">
          <div class="habit-header">
            <div class="habit-title-wrap">
              <div class="habit-3d-icon"><img src="./assets/stickers/badge-moon.png" alt="" decoding="async" /></div>
              <div><h4 class="habit-title">Sueño y Ciclo Circadiano</h4><div class="habit-sub">Meta: 8–9 horas de descanso real</div></div>
            </div>
            <span class="habit-badge tabular ${sleepDoneCount === cfg.sleepItems.length ? 'is-goal' : ''}">${sleepDoneCount} / ${cfg.sleepItems.length}</span>
          </div>
          <div class="checklist">
            ${cfg.sleepItems
              .map((it) => {
                const checked = Boolean(dayLog.sleep[it.id]);
                return `<button type="button" class="check-row ${checked ? 'is-checked' : ''} ${readOnly ? 'is-readonly' : ''}" data-sleep="${it.id}" aria-pressed="${checked}" ${readOnly ? 'disabled' : ''}><span class="mini-box">${icon('check', 13)}</span><span class="check-text">${it.label}</span></button>`;
              })
              .join('')}
          </div>
        </article>

        <article class="habit-card">
          <div class="habit-header">
            <div class="habit-title-wrap">
              <div class="habit-3d-icon"><img src="./assets/stickers/badge-shield.png" alt="" decoding="async" /></div>
              <div><h4 class="habit-title">Ejercicios de Kegel</h4><div class="habit-sub">5 min diarios fuera del entreno</div></div>
            </div>
            <span class="habit-badge tabular ${kegelDoneCount === cfg.kegelItems.length ? 'is-goal' : ''}">${kegelDoneCount} / ${cfg.kegelItems.length}</span>
          </div>
          <div class="checklist">
            ${cfg.kegelItems
              .map((it) => {
                const checked = Boolean(dayLog.kegel[it.id]);
                return `<button type="button" class="check-row ${checked ? 'is-checked' : ''} ${readOnly ? 'is-readonly' : ''}" data-kegel="${it.id}" aria-pressed="${checked}" ${readOnly ? 'disabled' : ''}><span class="mini-box">${icon('check', 13)}</span><span class="check-text">${it.label}</span></button>`;
              })
              .join('')}
          </div>
        </article>

        <article class="habit-card">
          <div class="habit-header">
            <div class="habit-title-wrap">
              <div class="habit-3d-icon"><img src="./assets/stickers/badge-pull.png" alt="" decoding="async" /></div>
              <div><h4 class="habit-title">Trabajo de Cuello (Opcional)</h4><div class="habit-sub">2 veces por semana al final del entreno</div></div>
            </div>
            <span class="habit-badge tabular ${neckWeekCount >= cfg.neckInfo.weeklyGoal ? 'is-goal' : ''}">${neckWeekCount} / ${cfg.neckInfo.weeklyGoal} sem</span>
          </div>
          <div class="checklist">
            <button type="button" class="check-row ${dayLog.neckDone ? 'is-checked' : ''} ${readOnly ? 'is-readonly' : ''}" id="toggle-neck-btn" aria-pressed="${dayLog.neckDone}" ${readOnly ? 'disabled' : ''}>
              <span class="mini-box">${icon('check', 13)}</span>
              <span class="check-text">${cfg.neckInfo.description}</span>
            </button>
          </div>
        </article>
      </section>
    `;
  }

  function renderEileenHabits(dayLog, readOnly = false) {
    const cfg = DATA.EILEEN_HABITS_CONFIG;
    const liters = (dayLog.waterMl / 1000).toFixed(2);
    const waterPct = Math.min(100, Math.round((dayLog.waterMl / cfg.waterMaxMl) * 100));
    const waterGoalHit = dayLog.waterMl >= cfg.waterGoalMl;
    const sleepDoneCount = cfg.sleepItems.filter((it) => dayLog.sleep[it.id]).length;

    return `
      <div class="section-header" style="margin-top:22px;">
        <h3 class="section-title">${icon('sparkles', 15)} <span>Hábitos Diarios de Eileen</span></h3>
        <span class="section-subtitle">Hoy</span>
      </div>
      <section class="habits-grid">
        <article class="habit-card">
          <div class="habit-header">
            <div class="habit-title-wrap">
              <div class="habit-3d-icon"><img src="./assets/stickers/badge-water.png" alt="" decoding="async" /></div>
              <div><h4 class="habit-title">Hidratación</h4><div class="habit-sub">Meta: 2.5 a 3.0 Litros diarios</div></div>
            </div>
            <span class="habit-badge tabular ${waterGoalHit ? 'is-goal' : ''}">${liters} L / 3.0 L</span>
          </div>
          <div class="water-bar-wrap"><div class="water-bar-fill" style="width:${waterPct}%"></div><div class="water-goal-marker-eileen" title="Meta mínima 2.5 L"></div></div>
          ${readOnly ? '' : `<div class="water-controls">
            <button type="button" class="water-btn is-minus" data-water="-250" aria-label="Restar 250 ml">${icon('minus', 16)}</button>
            <button type="button" class="water-btn" data-water="250">${icon('plus', 15)} <span>250 ml</span></button>
            <button type="button" class="water-btn" data-water="500">${icon('plus', 15)} <span>500 ml</span></button>
          </div>`}
        </article>

        <article class="habit-card">
          <div class="habit-header">
            <div class="habit-title-wrap">
              <div class="habit-3d-icon"><img src="./assets/stickers/badge-moon.png" alt="" decoding="async" /></div>
              <div><h4 class="habit-title">Sueño y Estiramientos</h4><div class="habit-sub">Meta: 7.5 a 8.5 horas de descanso</div></div>
            </div>
            <span class="habit-badge tabular ${sleepDoneCount === cfg.sleepItems.length ? 'is-goal' : ''}">${sleepDoneCount} / ${cfg.sleepItems.length}</span>
          </div>
          <div class="checklist">
            ${cfg.sleepItems
              .map((it) => {
                const checked = Boolean(dayLog.sleep[it.id]);
                return `<button type="button" class="check-row ${checked ? 'is-checked' : ''} ${readOnly ? 'is-readonly' : ''}" data-sleep="${it.id}" aria-pressed="${checked}" ${readOnly ? 'disabled' : ''}><span class="mini-box">${icon('check', 13)}</span><span class="check-text">${it.label}</span></button>`;
              })
              .join('')}
          </div>
        </article>

        <article class="habit-card">
          <div class="habit-header">
            <div class="habit-title-wrap">
              <div class="habit-3d-icon"><img src="./assets/stickers/eileen/badge-backpack.png" alt="" decoding="async" /></div>
              <div><h4 class="habit-title">Peso en Mochila (Esta semana)</h4><div class="habit-sub">Anota cuántos libros o botellas usas para subir poco a poco</div></div>
            </div>
          </div>
          ${readOnly ? `<div class="backpack-readonly-box">${eileenState.backpackNote ? escapeHtml(eileenState.backpackNote) : 'Sin nota anotada esta semana.'}</div>` : `<input
            type="text"
            id="eileen-backpack-input"
            class="backpack-input"
            value="${escapeHtml(eileenState.backpackNote)}"
            placeholder="Ej: 4 libros grandes + 2 botellas de 1.5 L (~6 kg)"
            autocomplete="off"
          />`}
        </article>
      </section>
    `;
  }
  // ==========================================================================
  // LOOKUP & DYNAMIC EVENT BINDING
  // ==========================================================================

  function findExerciseById(exId) {
    for (const w of Object.values(DATA.WORKOUTS)) {
      const found = w.exercises.find((e) => e.id === exId);
      if (found) return found;
    }
    for (const w of Object.values(DATA.EILEEN_DAYS)) {
      const found = w.exercises.find((e) => e.id === exId);
      if (found) return found;
    }
    return null;
  }

  function bindDynamicEvents() {
    const isEileen = currentView === 'eileen';
    const readOnly = isViewingPartnerReadOnly();

    // Home Menu Profile Cards & Device Owner Switch
    mainEl.querySelectorAll('[data-choose-profile]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.getAttribute('data-choose-profile')));
    });

    const changeOwnerBtn = document.getElementById('change-owner-btn');
    if (changeOwnerBtn && ownerModal) {
      changeOwnerBtn.addEventListener('click', () => openModal(ownerModal));
    }

    const openWeeklyBtn = document.getElementById('open-weekly-report-btn');
    if (openWeeklyBtn) {
      openWeeklyBtn.addEventListener('click', openWeeklyReportModal);
    }

    // PWA Install & Offline Video Buttons
    const installBtn = document.getElementById('install-pwa-btn');
    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          showToast('¡Instalando app en tu celular!');
        }
        deferredInstallPrompt = null;
        renderApp();
      });
    }

    const cacheVideosBtn = document.getElementById('cache-videos-btn');
    if (cacheVideosBtn) {
      cacheVideosBtn.addEventListener('click', () => cacheAllVideosOffline());
    }

    // Alejandro Golden Rules Accordion
    const rulesBtn = document.getElementById('toggle-golden-rules');
    if (rulesBtn) {
      rulesBtn.addEventListener('click', () => {
        const card = document.getElementById('golden-rules-card');
        if (readOnly) {
          const next = !card.classList.contains('is-open');
          card.classList.toggle('is-open', next);
          rulesBtn.setAttribute('aria-expanded', String(next));
          return;
        }
        state.goldenRulesOpen = !state.goldenRulesOpen;
        Storage.saveState(state);
        card.classList.toggle('is-open', state.goldenRulesOpen);
        rulesBtn.setAttribute('aria-expanded', String(state.goldenRulesOpen));
      });
    }

    // Eileen Guide Accordion
    const guideBtn = document.getElementById('toggle-eileen-guide');
    if (guideBtn) {
      guideBtn.addEventListener('click', () => {
        const card = document.getElementById('eileen-guide-card');
        if (readOnly) {
          const next = !card.classList.contains('is-open');
          card.classList.toggle('is-open', next);
          guideBtn.setAttribute('aria-expanded', String(next));
          return;
        }
        eileenState.guideOpen = !eileenState.guideOpen;
        Storage.saveEileenState(eileenState);
        card.classList.toggle('is-open', eileenState.guideOpen);
        guideBtn.setAttribute('aria-expanded', String(eileenState.guideOpen));
      });
    }

    // Alejandro Schedule Controls
    const backTodayBtn = document.getElementById('back-to-today-btn');
    if (backTodayBtn) {
      backTodayBtn.addEventListener('click', () => {
        selectedWeek = Storage.getActiveWeek(state);
        selectedDow = todayDow;
        manualWorkoutOverride = null;
        renderApp();
      });
    }

    mainEl.querySelectorAll('[data-week]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = Number(btn.getAttribute('data-week'));
        selectedWeek = w;
        manualWorkoutOverride = null;
        if (!readOnly) {
          Storage.setActiveWeek(state, w);
          showToast(`Ciclo actualizado a Semana ${w}`);
        }
        renderApp();
      });
    });

    mainEl.querySelectorAll('[data-dow]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDow = Number(btn.getAttribute('data-dow'));
        manualWorkoutOverride = null;
        renderApp();
      });
    });

    mainEl.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        manualWorkoutOverride = btn.getAttribute('data-jump');
        renderApp();
      });
    });

    // Eileen Fixed Weekly Controls
    const eiBackBtn = document.getElementById('eileen-back-today-btn');
    if (eiBackBtn) {
      eiBackBtn.addEventListener('click', () => {
        eileenSelectedDow = todayDow;
        renderApp();
      });
    }

    mainEl.querySelectorAll('[data-eileen-dow]').forEach((btn) => {
      btn.addEventListener('click', () => {
        eileenSelectedDow = Number(btn.getAttribute('data-eileen-dow'));
        renderApp();
      });
    });

    // Express 30-min Mode Toggle
    const expressToggleBtn = document.getElementById('toggle-express-btn');
    if (expressToggleBtn) {
      expressToggleBtn.addEventListener('click', () => {
        if (readOnly) return;
        const key = isEileen ? 'eileen' : 'alejandro';
        expressModeByProfile[key] = !expressModeByProfile[key];
        showToast(expressModeByProfile[key] ? 'Modo Express (30 min) activado' : 'Rutina completa restaurada');
        renderApp();
      });
    }

    // Live Partner Banner 1-Tap Reactions
    mainEl.querySelectorAll('[data-live-rx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sendQuickReaction(btn.getAttribute('data-live-rx'));
      });
    });

    // Set Bubbles (tap to track each set + auto-start non-intrusive floating rest timer!)
    mainEl.querySelectorAll('[data-set-bubble]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (readOnly) return;
        const exId = btn.getAttribute('data-set-bubble');
        const setNum = Number(btn.getAttribute('data-set-num'));
        const totalSets = Number(btn.getAttribute('data-set-total'));
        const exObj = findExerciseById(exId);

        const log = isEileen
          ? Storage.ensureEileenDayLog(eileenState, todayKey)
          : Storage.ensureDayLog(state, todayKey);

        const prev = typeof log.setsDone[exId] === 'number'
          ? log.setsDone[exId]
          : (log.checked[exId] ? totalSets : 0);
        const next = setNum === prev ? setNum - 1 : setNum;
        log.setsDone[exId] = next;
        log.checked[exId] = next >= totalSets;
        if (next > 0 && !log.startedAt) log.startedAt = new Date().toISOString();

        if (isEileen) {
          Storage.saveEileenState(eileenState);
          const w = getEileenWorkout();
          const list = w ? getVisibleExercises(w, expressModeByProfile.eileen) : [];
          if (log.checked[exId] && list.length > 0 && list.every((e) => log.checked[e.id])) {
            Confetti.launchCelebration('mini');
            showToast('¡Todos los ejercicios completados! Ya puedes cerrar el día.');
          }
        } else {
          Storage.saveState(state);
          const wId = getAleWorkoutId();
          const w = wId ? DATA.WORKOUTS[wId] : null;
          const list = w ? getVisibleExercises(w, expressModeByProfile.alejandro) : [];
          if (log.checked[exId] && list.length > 0 && list.every((e) => log.checked[e.id])) {
            Confetti.launchCelebration('mini');
            showToast('¡Todos los ejercicios marcados! Ya puedes terminar el día.');
          }
        }

        if (exObj && next > 0) {
          const shortName = exObj.name.split('(')[0].trim().slice(0, 28);
          syncMyPresence(shortName + ' · Serie ' + next + '/' + totalSets);
        }

        // Start compact floating rest timer automatically between sets (without blocking the screen!)
        if (next > prev && next < totalSets) {
          const restSec = exObj && exObj.restSec > 0 ? exObj.restSec : 90;
          const restLabel = restSec >= 120 ? ('Descanso ' + (restSec / 60) + ' min') : ('Descanso ' + restSec + 's');
          workoutTimer.resetToPreset({
            label: restLabel + ' · Serie ' + next + '/' + totalSets,
            mode: 'countdown',
            workSec: restSec,
            restSec: 0,
            rounds: 1
          });
          workoutTimer.start();
        }

        renderApp();
      });
    });

    // Shared Exercise Check Toggle (routes strictly to active profile storage)
    mainEl.querySelectorAll('[data-toggle-ex]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (readOnly) return;
        const exId = btn.getAttribute('data-toggle-ex');
        const exObj = findExerciseById(exId);
        const totalSets = getExerciseSetCount(exObj);
        if (isEileen) {
          const log = Storage.ensureEileenDayLog(eileenState, todayKey);
          log.checked[exId] = !log.checked[exId];
          if (totalSets > 1) log.setsDone[exId] = log.checked[exId] ? totalSets : 0;
          if (log.checked[exId] && !log.startedAt) log.startedAt = new Date().toISOString();
          Storage.saveEileenState(eileenState);
          const w = getEileenWorkout();
          const list = w ? getVisibleExercises(w, expressModeByProfile.eileen) : [];
          if (log.checked[exId] && list.length > 0 && list.every((e) => log.checked[e.id])) {
            Confetti.launchCelebration('mini');
            showToast('¡Todos los ejercicios completados! Ya puedes cerrar el día.');
          }
        } else {
          const log = Storage.ensureDayLog(state, todayKey);
          log.checked[exId] = !log.checked[exId];
          if (totalSets > 1) log.setsDone[exId] = log.checked[exId] ? totalSets : 0;
          if (log.checked[exId] && !log.startedAt) log.startedAt = new Date().toISOString();
          Storage.saveState(state);
          const wId = getAleWorkoutId();
          const w = wId ? DATA.WORKOUTS[wId] : null;
          const list = w ? getVisibleExercises(w, expressModeByProfile.alejandro) : [];
          if (log.checked[exId] && list.length > 0 && list.every((e) => log.checked[e.id])) {
            Confetti.launchCelebration('mini');
            showToast('¡Todos los ejercicios marcados! Ya puedes terminar el día.');
          }
        }
        renderApp();
      });
    });

    // Quick Rest Pill on Exercise Card (1 tap opens & prepares exact rest countdown!)
    mainEl.querySelectorAll('[data-quick-rest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sec = Number(btn.getAttribute('data-quick-rest'));
        const label = sec >= 120 ? `Descanso ${sec / 60} min` : `Descanso ${sec}s`;
        workoutTimer.resetToPreset({
          label,
          mode: 'countdown',
          workSec: sec,
          restSec: 0,
          rounds: 1
        });
        renderTimerPresets();
        openModal(timerModal);
      });
    });

    // Video Buttons
    mainEl.querySelectorAll('[data-open-video]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ex = findExerciseById(btn.getAttribute('data-open-video'));
        if (ex && getExerciseVideos(ex).length > 0) openVideoModal(ex);
      });
    });

    // Timer / HIIT Launch Buttons
    mainEl.querySelectorAll('[data-launch-timer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ex = findExerciseById(btn.getAttribute('data-launch-timer'));
        if (ex && ex.timerPreset) {
          workoutTimer.resetToPreset(ex.timerPreset);
          renderTimerPresets();
          openModal(timerModal);
        }
      });
    });

    // Exercise Notes Toggle & Save (only textarea while editing; full pastel card on blur!)
    mainEl.querySelectorAll('[data-toggle-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (readOnly) return;
        const exId = btn.getAttribute('data-toggle-note');
        openNoteExerciseIds.clear();
        openNoteExerciseIds.add(exId);
        renderApp();
        const inp = mainEl.querySelector(`[data-note-input="${exId}"]`);
        if (inp) {
          inp.focus();
          try {
            const len = inp.value.length;
            inp.setSelectionRange(len, len);
          } catch (_) {}
        }
      });
    });

    mainEl.querySelectorAll('[data-note-input]').forEach((input) => {
      const exId = input.getAttribute('data-note-input');
      const persistNote = () => {
        if (readOnly) return;
        const val = input.value.trim();
        const targetState = isEileen ? eileenState : state;
        if (val) targetState.exerciseNotes[exId] = val;
        else delete targetState.exerciseNotes[exId];
        if (isEileen) Storage.saveEileenState(eileenState);
        else Storage.saveState(state);
      };
      input.addEventListener('input', persistNote);
      input.addEventListener('change', persistNote);
      input.addEventListener('blur', () => {
        persistNote();
        if (Realtime && Realtime.flushPendingPushes) Realtime.flushPendingPushes();
        // Short delay ensures taps on other buttons fire cleanly before swapping back to the full card
        setTimeout(() => {
          if (openNoteExerciseIds.has(exId)) {
            openNoteExerciseIds.delete(exId);
            renderApp();
          }
        }, 120);
      });
    });

    // Finish Day CTA
    const finishBtn = document.getElementById('finish-day-btn');
    if (finishBtn) {
      finishBtn.addEventListener('click', () => {
        if (readOnly) return;
        if (isEileen) {
          const workout = getEileenWorkout() || DATA.EILEEN_DAYS[1];
          const isExpress = Boolean(expressModeByProfile.eileen);
          const activeList = getVisibleExercises(workout, isExpress);
          const log = Storage.ensureEileenDayLog(eileenState, todayKey);
          const doneCount = activeList.filter((e) => log.checked[e.id]).length;
          eileenState.completedDays[todayKey] = {
            dayIndex: workout.dayIndex,
            workoutTitle: workout.title,
            isExpress,
            startedAt: log.startedAt || null,
            completedAt: new Date().toISOString(),
            doneCount,
            totalCount: activeList.length
          };
          Storage.saveEileenState(eileenState);
          renderApp();
          openCelebrationModal('eileen', workout, doneCount, activeList.length, isExpress);
        } else {
          const wId = getAleWorkoutId() || 'push';
          const workout = DATA.WORKOUTS[wId];
          const isExpress = Boolean(expressModeByProfile.alejandro);
          const activeList = getVisibleExercises(workout, isExpress);
          const log = Storage.ensureDayLog(state, todayKey);
          const doneCount = activeList.filter((e) => log.checked[e.id]).length;
          state.completedDays[todayKey] = {
            workoutId: wId,
            isExpress,
            startedAt: log.startedAt || null,
            completedAt: new Date().toISOString(),
            doneCount,
            totalCount: activeList.length
          };
          Storage.saveState(state);
          renderApp();
          openCelebrationModal('alejandro', workout, doneCount, activeList.length, isExpress);
        }
      });
    }

    // Safe 2-Tap Reset Day Button
    const resetBtn = document.getElementById('reset-day-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (readOnly) return;
        if (!resetConfirmPending) {
          resetConfirmPending = true;
          resetBtn.querySelector('span').textContent = '¿Seguro? Toca otra vez';
          clearTimeout(resetConfirmTimeout);
          resetConfirmTimeout = setTimeout(() => {
            resetConfirmPending = false;
            const span = document.querySelector('#reset-day-btn span');
            if (span) span.textContent = 'Reiniciar día';
          }, 3200);
          return;
        }
        resetConfirmPending = false;
        clearTimeout(resetConfirmTimeout);
        if (isEileen) {
          const log = Storage.ensureEileenDayLog(eileenState, todayKey);
          log.checked = {};
          log.setsDone = {};
          delete log.startedAt;
          delete eileenState.completedDays[todayKey];
          Storage.saveEileenState(eileenState);
        } else {
          const log = Storage.ensureDayLog(state, todayKey);
          log.checked = {};
          log.setsDone = {};
          delete log.startedAt;
          delete state.completedDays[todayKey];
          Storage.saveState(state);
        }
        showToast('Día reiniciado');
        renderApp();
      });
    }

    // Water Tracker (isolated per profile)
    mainEl.querySelectorAll('[data-water]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (readOnly) return;
        const delta = Number(btn.getAttribute('data-water'));
        if (isEileen) {
          const log = Storage.ensureEileenDayLog(eileenState, todayKey);
          const prev = log.waterMl;
          log.waterMl = Math.max(0, Math.min(5000, prev + delta));
          Storage.saveEileenState(eileenState);
          if (prev < DATA.EILEEN_HABITS_CONFIG.waterGoalMl && log.waterMl >= DATA.EILEEN_HABITS_CONFIG.waterGoalMl) {
            Confetti.launchCelebration('mini');
            showToast('¡Meta de hidratación (2.5 L) alcanzada!');
          }
        } else {
          const log = Storage.ensureDayLog(state, todayKey);
          const prev = log.waterMl;
          log.waterMl = Math.max(0, Math.min(6000, prev + delta));
          Storage.saveState(state);
          if (prev < DATA.HABITS_CONFIG.waterGoalMl && log.waterMl >= DATA.HABITS_CONFIG.waterGoalMl) {
            Confetti.launchCelebration('mini');
            showToast('¡Meta de hidratación (3.5 L) alcanzada!');
          }
        }
        renderApp();
      });
    });

    // Sleep Checklist (isolated per profile)
    mainEl.querySelectorAll('[data-sleep]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (readOnly) return;
        const id = btn.getAttribute('data-sleep');
        if (isEileen) {
          const log = Storage.ensureEileenDayLog(eileenState, todayKey);
          log.sleep[id] = !log.sleep[id];
          Storage.saveEileenState(eileenState);
        } else {
          const log = Storage.ensureDayLog(state, todayKey);
          log.sleep[id] = !log.sleep[id];
          Storage.saveState(state);
        }
        renderApp();
      });
    });

    // Alejandro Kegel & Neck
    mainEl.querySelectorAll('[data-kegel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (readOnly) return;
        const id = btn.getAttribute('data-kegel');
        const log = Storage.ensureDayLog(state, todayKey);
        log.kegel[id] = !log.kegel[id];
        Storage.saveState(state);
        renderApp();
      });
    });

    const neckBtn = document.getElementById('toggle-neck-btn');
    if (neckBtn) {
      neckBtn.addEventListener('click', () => {
        if (readOnly) return;
        const log = Storage.ensureDayLog(state, todayKey);
        log.neckDone = !log.neckDone;
        Storage.saveState(state);
        renderApp();
      });
    }

    // Eileen Backpack Weight Note
    const backpackInput = document.getElementById('eileen-backpack-input');
    if (backpackInput) {
      backpackInput.addEventListener('input', () => {
        if (readOnly) return;
        eileenState.backpackNote = backpackInput.value;
        Storage.saveEileenState(eileenState);
      });
    }

    mainEl.querySelectorAll('[data-open-live-msg]').forEach((btn) => {
      btn.addEventListener('click', openMessageComposer);
    });
  }

  // ==========================================================================
  // MODALS (Video, Celebration, Profile-Aware Timer)
  // ==========================================================================

  function openModal(modalEl) {
    modalEl.classList.add('is-open');
    modalEl.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (modalEl === timerModal) updateTimerUI();
  }

  function closeModal(modalEl) {
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    if (!document.querySelector('.modal-backdrop.is-open')) {
      document.body.style.overflow = '';
    }
    if (modalEl === timerModal) updateTimerUI();
  }

  function renderVideoVariantTabs() {
    const tabsEl = document.getElementById('video-variant-tabs');
    if (!tabsEl) return;
    if (activeVideosList.length <= 1) {
      tabsEl.style.display = 'none';
      tabsEl.innerHTML = '';
      return;
    }
    tabsEl.style.display = 'flex';
    tabsEl.innerHTML = activeVideosList
      .map(
        (v, idx) => `
        <button type="button" class="variant-tab ${idx === activeVideoIdx ? 'is-active' : ''}" data-variant-idx="${idx}">
          ${escapeHtml(v.label || `Opción ${idx + 1}`)}
        </button>
      `
      )
      .join('');
    tabsEl.querySelectorAll('[data-variant-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeVideoIdx = Number(btn.getAttribute('data-variant-idx'));
        activeVideo = activeVideosList[activeVideoIdx];
        updateVideoModalMeta();
        renderVideoVariantTabs();
        renderVideoPlayer();
      });
    });
  }

  function updateVideoModalMeta() {
    if (!activeVideo) return;
    document.getElementById('video-modal-sub').textContent = `${activeVideo.title} · ${activeVideo.channel}`;
    document.getElementById('video-external-link').href = `https://www.youtube.com/watch?v=${activeVideo.youtubeId}`;
  }

  function openVideoModal(exercise) {
    activeVideosList = getExerciseVideos(exercise);
    activeVideoIdx = 0;
    activeVideo = activeVideosList[0];
    if (!activeVideo) return;
    activeVideoSource = window.location.protocol === 'file:' || !navigator.onLine ? 'local' : 'youtube';
    document.getElementById('video-modal-title').textContent = exercise.name;
    updateVideoModalMeta();
    renderVideoVariantTabs();
    renderVideoPlayer();
    openModal(videoModal);
  }

  function renderVideoPlayer() {
    if (!activeVideo) return;
    const ytTab = document.getElementById('src-youtube-btn');
    const localTab = document.getElementById('src-local-btn');
    const container = document.getElementById('video-player-container');

    ytTab.classList.toggle('is-active', activeVideoSource === 'youtube');
    localTab.classList.toggle('is-active', activeVideoSource === 'local');

    if (activeVideoSource === 'youtube') {
      container.innerHTML = `
        <iframe
          src="https://www.youtube-nocookie.com/embed/${activeVideo.youtubeId}?rel=0&modestbranding=1&playsinline=1"
          title="${escapeHtml(activeVideo.title)}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen
        ></iframe>
      `;
    } else {
      const localPath = `./assets/videos/${activeVideo.localFile}`;
      container.innerHTML = `
        <video id="local-fallback-video" controls playsinline preload="metadata" src="${localPath}"></video>
      `;
      const vid = document.getElementById('local-fallback-video');
      vid.addEventListener('error', () => {
        container.innerHTML = `
          <div class="local-missing-box">
            ${icon('video', 28)}
            <strong>No se encontró el archivo local</strong>
            <code>assets/videos/${escapeHtml(activeVideo.localFile)}</code>
            <button type="button" class="video-btn" id="switch-back-yt" style="margin-top:4px;">
              ${icon('playCircle', 15)} <span>Volver a YouTube Embed</span>
            </button>
          </div>
        `;
        const backBtn = document.getElementById('switch-back-yt');
        if (backBtn) {
          backBtn.addEventListener('click', () => {
            activeVideoSource = 'youtube';
            renderVideoPlayer();
          });
        }
      });
    }
  }

  function closeVideoModal() {
    document.getElementById('video-player-container').innerHTML = '';
    activeVideo = null;
    activeVideosList = [];
    activeVideoIdx = 0;
    closeModal(videoModal);
  }

  function renderWeeklyReportModalContent() {
    if (!Report || !weeklyReportModal) return;
    const subEl = document.getElementById('weekly-report-sub');
    const bodyEl = document.getElementById('weekly-report-body');

    weeklyReportModal.querySelectorAll('[data-report-tab]').forEach((btn) => {
      const active = btn.getAttribute('data-report-tab') === activeReportTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    if (activeReportTab === 'month') {
      const monthly = Report.buildMonthlyComparison(state, eileenState, reportMonthYear, reportMonthIdx, DATA, Storage);
      if (subEl) subEl.textContent = `Calendario y métricas de ${monthly.monthTitle}`;
      if (bodyEl) {
        bodyEl.innerHTML = Report.renderMonthlyModalHtml(monthly, icon, selectedCalendarDateKey);
        bodyEl.querySelectorAll('[data-month-delta]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const delta = Number(btn.getAttribute('data-month-delta'));
            const d = new Date(reportMonthYear, reportMonthIdx + delta, 1);
            reportMonthYear = d.getFullYear();
            reportMonthIdx = d.getMonth();
            selectedCalendarDateKey = '';
            renderWeeklyReportModalContent();
          });
        });
        bodyEl.querySelectorAll('[data-cal-date]').forEach((cell) => {
          cell.addEventListener('click', () => {
            selectedCalendarDateKey = cell.getAttribute('data-cal-date');
            renderWeeklyReportModalContent();
          });
        });
      }
      return;
    }

    const weekDates = Storage.getCurrentWeekDates();
    const report = Report.buildWeeklyComparison(state, eileenState, weekDates, DATA, Storage);
    const isWeekend = todayDow === 6 || todayDow === 0;
    if (subEl) {
      subEl.textContent = isWeekend
        ? `${report.rangeSubtitle} · ¡Resumen de fin de semana!`
        : `${report.rangeSubtitle} · Avance parcial hasta hoy`;
    }
    if (bodyEl) {
      bodyEl.innerHTML = Report.renderWeeklyModalHtml(report, DATA, icon, isWeekend);
    }
  }

  function openWeeklyReportModal() {
    if (!weeklyReportModal || !Report) return;
    renderWeeklyReportModalContent();
    openModal(weeklyReportModal);
    if (Realtime) Realtime.pullProfiles();
  }

  function openCelebrationModal(who, workout, doneCount, totalOverride, isExpress) {
    const isEileen = who === 'eileen';
    const targetState = isEileen ? eileenState : state;
    const { streak, totalWorkouts } = Storage.getStreakInfo(targetState);
    const msgs = isEileen ? DATA.EILEEN_CELEBRATION_MESSAGES : DATA.CELEBRATION_MESSAGES;
    const msg = msgs[Math.max(0, totalWorkouts - 1) % msgs.length] || msgs[0];

    const stickerImg = document.getElementById('celebration-sticker-img');
    if (stickerImg) {
      stickerImg.src = isEileen
        ? './assets/stickers/eileen/eileen-celebrate.gif'
        : './assets/stickers/celebration-hug.gif';
    }

    document.getElementById('celebration-title').textContent = isEileen
      ? '¡Lo lograste, Eileen!'
      : '¡Entreno Completado!';
    document.getElementById('celebration-msg').textContent = msg;
    const totalCnt = totalOverride || workout.exercises.length;
    document.getElementById('celebration-sub').textContent = `${isExpress ? 'Modo Express 30m · ' : ''}${workout.title} · ${doneCount}/${totalCnt} ejercicios completados`;
    document.getElementById('cel-streak-val').textContent = `${streak} ${streak === 1 ? 'día' : 'días'}`;
    document.getElementById('cel-total-val').textContent = `${totalWorkouts}`;

    Confetti.launchCelebration('full');
    openModal(celebrationModal);
  }

  function getActivePresets() {
    return currentView === 'eileen' ? EILEEN_TIMER_PRESETS : ALEJANDRO_TIMER_PRESETS;
  }

  function renderTimerPresets() {
    const wrap = document.getElementById('timer-presets');
    const subEl = document.getElementById('timer-modal-sub');
    const presets = getActivePresets();
    if (subEl) {
      subEl.textContent =
        currentView === 'eileen'
          ? 'Descansos rápidos (30s–3m), isométricos y circuitos HIIT'
          : 'Descansos, Saco de Boxeo, Cuerda y Plancha';
    }

    let html = '';
    let lastGroup = '';
    for (const p of presets) {
      if (p.group && p.group !== lastGroup) {
        lastGroup = p.group;
        html += `<div class="timer-preset-group-label">${p.group}</div>`;
      }
      html += `<button type="button" class="timer-preset-btn" data-timer-preset="${p.id}">${p.label}</button>`;
    }
    wrap.innerHTML = html;

    wrap.querySelectorAll('[data-timer-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = presets.find((x) => x.id === btn.getAttribute('data-timer-preset'));
        if (preset) workoutTimer.resetToPreset(preset);
      });
    });
    updateTimerUI();
  }

  function updateTimerUI() {
    if (!timerState) return;
    const clockEl = document.getElementById('timer-clock');
    const phaseEl = document.getElementById('timer-phase');
    const roundEl = document.getElementById('timer-round');
    const hiitBox = document.getElementById('timer-hiit-box');
    const toggleBtn = document.getElementById('timer-toggle-btn');

    clockEl.textContent = Timer.formatMMSS(timerState.remainingSec);

    phaseEl.className = 'timer-phase-badge';
    if (timerState.phase === 'rest') {
      phaseEl.textContent = 'Descanso entre ejercicios';
      phaseEl.classList.add('is-rest');
    } else if (timerState.phase === 'round-rest') {
      phaseEl.textContent = 'Descanso entre rondas (2 min)';
      phaseEl.classList.add('is-rest');
    } else if (timerState.phase === 'done') {
      phaseEl.textContent = '¡Terminado!';
      phaseEl.classList.add('is-done');
    } else {
      phaseEl.textContent =
        timerState.preset.mode === 'hiit'
          ? '¡Trabajo HIIT!'
          : timerState.preset.mode === 'rounds'
          ? 'Round Activo'
          : timerState.preset.label;
    }

    if (timerState.preset.mode === 'hiit') {
      roundEl.textContent = `Ronda ${timerState.currentRound} de ${timerState.totalRounds} · Ejercicio ${timerState.currentExerciseIdx + 1} de ${timerState.totalExercises}`;
      if (hiitBox) {
        hiitBox.style.display = 'block';
        if (timerState.phase === 'done') {
          hiitBox.innerHTML = `<div class="timer-hiit-exercise">¡Circuito HIIT completado! Toma agua y respira profundo.</div>`;
        } else if (timerState.phase === 'round-rest') {
          hiitBox.innerHTML = `
            <div class="timer-hiit-exercise">Toma agua y recupera el aire</div>
            <div class="timer-hiit-next">Ronda ${timerState.currentRound + 1} inicia con: ${escapeHtml(timerState.nextExerciseName)}</div>
          `;
        } else if (timerState.phase === 'rest') {
          hiitBox.innerHTML = `
            <div class="timer-hiit-exercise">Descansa y prepárate</div>
            <div class="timer-hiit-next">Siguiente: ${escapeHtml(timerState.nextExerciseName)}</div>
          `;
        } else {
          hiitBox.innerHTML = `
            <div class="timer-hiit-exercise">${escapeHtml(timerState.currentExerciseName)}</div>
            <div class="timer-hiit-next">${timerState.currentExerciseIdx + 1 < timerState.totalExercises ? `Luego: ${escapeHtml(timerState.nextExerciseName)}` : 'Último ejercicio de esta ronda'}</div>
          `;
        }
      }
    } else {
      if (hiitBox) hiitBox.style.display = 'none';
      if (timerState.preset.mode === 'rounds') {
        roundEl.textContent = `Round ${timerState.currentRound} de ${timerState.totalRounds}`;
      } else {
        roundEl.textContent = timerState.running ? 'En marcha...' : 'Listo para iniciar';
      }
    }

    toggleBtn.innerHTML = timerState.running
      ? `${icon('pause', 18)} <span>Pausar</span>`
      : `${icon('play', 18)} <span>${timerState.phase === 'done' ? 'Repetir' : 'Iniciar'}</span>`;

    openTimerBtn.classList.toggle('timer-active', timerState.running);

    if (timerWakeLockPillEl) {
      timerWakeLockPillEl.style.display = timerState.running && timerState.wakeLockActive ? 'inline-flex' : 'none';
    }

    if (timerVoiceBtnEl) {
      timerVoiceBtnEl.style.display = timerState.voiceSupported ? 'inline-grid' : 'none';
      timerVoiceBtnEl.classList.toggle('is-off', !timerState.voiceEnabled);
      timerVoiceBtnEl.innerHTML = timerState.voiceEnabled ? icon('mic', 18) : icon('micOff', 18);
      timerVoiceBtnEl.title = timerState.voiceEnabled ? 'Guía por voz activa (toca para silenciar)' : 'Guía por voz desactivada';
    }

    if (floatingTimerBarEl && ftbClockEl && ftbLabelEl) {
      const showFloat = timerState.running && (!timerModal || !timerModal.classList.contains('is-open'));
      floatingTimerBarEl.classList.toggle('is-visible', showFloat);
      if (showFloat) {
        ftbClockEl.textContent = Timer.formatMMSS(timerState.remainingSec);
        ftbLabelEl.textContent =
          timerState.preset.mode === 'hiit'
            ? (timerState.phase === 'work' ? timerState.currentExerciseName : 'Descanso HIIT')
            : timerState.preset.label;
      }
    }

    const presets = getActivePresets();
    document.querySelectorAll('[data-timer-preset]').forEach((btn) => {
      const p = presets.find((x) => x.id === btn.getAttribute('data-timer-preset'));
      const active =
        p &&
        p.mode === timerState.preset.mode &&
        p.workSec === timerState.preset.workSec &&
        p.rounds === timerState.preset.rounds;
      btn.classList.toggle('is-active', Boolean(active));
    });
  }

  // Static Event Listeners
  themeToggleBtn.addEventListener('click', () => {
    const next = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    Storage.saveState(state);
    showToast(next === 'dark' ? 'Modo noche pastel activado' : 'Modo claro pastel activado');
  });

  openTimerBtn.addEventListener('click', () => {
    renderTimerPresets();
    openModal(timerModal);
  });

  document.getElementById('close-video-modal').addEventListener('click', closeVideoModal);
  document.getElementById('close-celebration-modal').addEventListener('click', () => closeModal(celebrationModal));
  document.getElementById('celebration-ok-btn').addEventListener('click', () => closeModal(celebrationModal));
  document.getElementById('close-timer-modal').addEventListener('click', () => closeModal(timerModal));
  const closeWrBtn = document.getElementById('close-weekly-report-modal');
  if (closeWrBtn) closeWrBtn.addEventListener('click', () => closeModal(weeklyReportModal));
  const okWrBtn = document.getElementById('weekly-report-ok-btn');
  if (okWrBtn) okWrBtn.addEventListener('click', () => closeModal(weeklyReportModal));

  document.getElementById('src-youtube-btn').addEventListener('click', () => {
    activeVideoSource = 'youtube';
    renderVideoPlayer();
  });
  document.getElementById('src-local-btn').addEventListener('click', () => {
    activeVideoSource = 'local';
    renderVideoPlayer();
  });

  document.getElementById('timer-toggle-btn').addEventListener('click', () => workoutTimer.toggle());
  document.getElementById('timer-reset-btn').addEventListener('click', () => workoutTimer.resetToPreset(workoutTimer.preset));
  if (timerVoiceBtnEl) {
    timerVoiceBtnEl.addEventListener('click', () => {
      const on = workoutTimer.toggleVoice();
      showToast(on ? 'Guía por voz activada' : 'Guía por voz silenciada');
    });
  }

  document.getElementById('timer-mute-btn').addEventListener('click', () => {
    workoutTimer.muted = !workoutTimer.muted;
    const muteBtn = document.getElementById('timer-mute-btn');
    muteBtn.style.opacity = workoutTimer.muted ? '0.45' : '1';
    showToast(workoutTimer.muted ? 'Sonido silenciado' : 'Sonido activado');
  });

  const ftbOpenBtn = document.getElementById('ftb-open-btn');
  if (ftbOpenBtn) {
    ftbOpenBtn.addEventListener('click', () => {
      renderTimerPresets();
      openModal(timerModal);
    });
  }
  const ftbPlusBtn = document.getElementById('ftb-plus-btn');
  if (ftbPlusBtn) {
    ftbPlusBtn.addEventListener('click', () => workoutTimer.addSeconds(15));
  }
  const ftbStopBtn = document.getElementById('ftb-stop-btn');
  if (ftbStopBtn) {
    ftbStopBtn.addEventListener('click', () => {
      workoutTimer.resetToPreset(workoutTimer.preset);
    });
  }

  document.querySelectorAll('[data-quick-rx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sendQuickReaction(btn.getAttribute('data-quick-rx'));
    });
  });

  if (weeklyReportModal) {
    weeklyReportModal.querySelectorAll('[data-report-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeReportTab = btn.getAttribute('data-report-tab') || 'week';
        renderWeeklyReportModalContent();
      });
    });
  }

  loveOverlayStackEl.addEventListener('click', () => {
    if (isBatchShowing) dismissCurrentLoveBatch();
  });

  if (openMessageBtn) openMessageBtn.addEventListener('click', openMessageComposer);
  document.getElementById('close-message-modal').addEventListener('click', () => closeModal(messageModal));

  document.querySelectorAll('[data-quick-msg]').forEach((chip) => {
    chip.addEventListener('click', () => {
      messageInputEl.value = chip.getAttribute('data-quick-msg');
      messageInputEl.focus();
    });
  });

  document.querySelectorAll('[data-set-owner]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setDeviceOwner(btn.getAttribute('data-set-owner'));
    });
  });

  messageFormEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = messageInputEl.value.trim();
    if (!text) return;
    const { sender, recipient, recipientName } = getMessagePair();
    messageSendBtn.disabled = true;
    try {
      await Realtime.sendLoveMessage(sender, recipient, text);
      closeModal(messageModal);
      Confetti.launchCelebration('mini');
      showToast('Mensaje enviado a ' + recipientName);
    } catch (err) {
      showToast(err.message || 'No se pudo enviar el mensaje.');
    } finally {
      messageSendBtn.disabled = false;
    }
  });

  lockFormEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = lockInputEl.value.trim();
    if (!pw) return;
    lockErrorEl.textContent = '';
    lockSubmitBtn.disabled = true;
    lockSubmitBtn.querySelector('span').textContent = 'Verificando...';
    try {
      await Realtime.unlockWithPassword(pw);
      lockScreenEl.classList.remove('is-visible');
      lockScreenEl.setAttribute('aria-hidden', 'true');
      appShellEl.classList.remove('is-locked-hidden');
      renderApp();
      syncMyPresence();
      ensureDeviceOwnerSelected();
      if (deviceOwner && currentView === deviceOwner) {
        Realtime.consumePendingMessages(deviceOwner);
      }
      showToast('¡Bienvenidos! Este celular ya quedó recordado.');
    } catch (err) {
      lockErrorEl.textContent = err.message || 'Contraseña incorrecta.';
      lockInputEl.select();
    } finally {
      lockSubmitBtn.disabled = false;
      lockSubmitBtn.querySelector('span').textContent = 'Desbloquear';
    }
  });

  [videoModal, celebrationModal, timerModal, messageModal, ownerModal, weeklyReportModal].forEach((m) => {
    if (!m) return;
    m.addEventListener('click', (e) => {
      if (e.target === m) {
        if (m === ownerModal && !deviceOwner) return;
        if (m === videoModal) closeVideoModal();
        else closeModal(m);
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (videoModal.classList.contains('is-open')) closeVideoModal();
      else if (celebrationModal.classList.contains('is-open')) closeModal(celebrationModal);
      else if (timerModal.classList.contains('is-open')) closeModal(timerModal);
      else if (messageModal.classList.contains('is-open')) closeModal(messageModal);
      else if (weeklyReportModal && weeklyReportModal.classList.contains('is-open')) closeModal(weeklyReportModal);
      else if (ownerModal && ownerModal.classList.contains('is-open') && deviceOwner) closeModal(ownerModal);
    }
  });

  // URL hash support (#menu / #alejandro / #eileen)
  function applyHashProfile() {
    const h = (window.location.hash || '').toLowerCase();
    if (h === '#eileen') currentView = 'eileen';
    else if (h === '#alejandro') currentView = 'alejandro';
    else if (h === '#menu') currentView = 'menu';
  }
  applyHashProfile();
  window.addEventListener('hashchange', () => {
    applyHashProfile();
    renderTimerPresets();
    renderApp();
    syncMyPresence();
    if (Realtime && deviceOwner && currentView === deviceOwner) {
      Realtime.consumePendingMessages(deviceOwner);
    }
  });

  // PWA Service Worker & Install Prompt Registration
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (currentView === 'menu') renderApp();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    showToast('¡App instalada! Ya puedes abrirla desde tu pantalla de inicio.');
    renderApp();
  });

  window.addEventListener('offline', () => {
    showToast('Sin conexión: tus rutinas y hábitos siguen funcionando.');
  });

  if ('serviceWorker' in navigator && canUseOfflineCache) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    });
  }

  // Configure Realtime Callbacks
  if (Realtime) {
    Realtime.configure({
      onProfilesSynced(map) {
        let changed = false;
        const localTheme = state.theme || 'light';

        if (map.alejandro) {
          if (deviceOwner === 'eileen') {
            // Partner profile (read-only on Eileen's phone): cloud is 100% authoritative!
            const freshAle = {
              cycleStartMonday: state.cycleStartMonday,
              manualWeek: null,
              goldenRulesOpen: false,
              completedDays: {},
              dailyLogs: {},
              exerciseNotes: {},
              eileenCheers: { count: 0, lastDate: null },
              ...map.alejandro,
              theme: localTheme
            };
            Object.keys(state).forEach((k) => delete state[k]);
            Object.assign(state, freshAle);
            origSaveAle(state);
          } else {
            const mergedAle = Realtime.mergeProfileState(state, map.alejandro);
            mergedAle.theme = localTheme;
            Object.assign(state, mergedAle);
            origSaveAle(state);
            if (deviceOwner === 'alejandro' && Realtime.hasLocalDiffFromCloud(state, map.alejandro)) {
              Realtime.schedulePushProfile('alejandro', state);
            }
          }
          changed = true;
        }

        if (map.eileen) {
          if (deviceOwner === 'alejandro') {
            // Partner profile (read-only on Alejandro's phone): cloud is 100% authoritative!
            const freshEi = {
              guideOpen: false,
              completedDays: {},
              dailyLogs: {},
              exerciseNotes: {},
              backpackNote: '',
              ...map.eileen
            };
            Object.keys(eileenState).forEach((k) => delete eileenState[k]);
            Object.assign(eileenState, freshEi);
            origSaveEi(eileenState);
          } else {
            const mergedEi = Realtime.mergeProfileState(eileenState, map.eileen);
            Object.assign(eileenState, mergedEi);
            origSaveEi(eileenState);
            if (deviceOwner === 'eileen' && Realtime.hasLocalDiffFromCloud(eileenState, map.eileen)) {
              Realtime.schedulePushProfile('eileen', eileenState);
            }
          }
          changed = true;
        }

        if (changed) {
          // Do not clobber an open note textarea if the user is actively typing!
          const activeEl = document.activeElement;
          const isTypingNote = activeEl && (activeEl.matches('[data-note-input]') || activeEl.id === 'eileen-backpack-input');
          if (!isTypingNote) {
            renderApp();
          }
          if (weeklyReportModal && weeklyReportModal.classList.contains('is-open')) {
            renderWeeklyReportModalContent();
          }
        }
      },
      onPresenceChange(pState) {
        partnerPresence = pState || { alejandro: null, eileen: null };
        renderApp();
      },
      onIncomingMessage(payload) {
        if (!payload || !payload.body) return;
        // Strict per-device isolation: this phone NEVER reads or deletes the partner's messages!
        if (!deviceOwner || payload.recipient !== deviceOwner) return;
        if (currentView === deviceOwner) {
          if (payload.dbId) Realtime.ackMessage(payload.dbId);
          enqueueLoveMessages([payload]);
        } else {
          // Keep safely stored in DB until the owner enters their own section; update menu badge
          Realtime.refreshPendingCounts();
        }
      },
      onPendingMessages(list) {
        enqueueLoveMessages(list);
      },
      onPendingCountsChange(counts) {
        pendingMsgCounts = counts || { alejandro: 0, eileen: 0 };
        if (currentView === 'menu') renderApp();
      },
      onAppWake() {
        syncMyPresence();
        if (deviceOwner && currentView === deviceOwner) {
          Realtime.consumePendingMessages(deviceOwner);
        } else {
          Realtime.refreshPendingCounts();
        }
      },
      onSilentPoll() {
        if (deviceOwner && currentView === deviceOwner) {
          Realtime.consumePendingMessages(deviceOwner);
        } else if (currentView === 'menu') {
          Realtime.refreshPendingCounts();
        }
      }
    });
  }

  // Boot!
  applyTheme(state.theme || 'light');
  renderTimerPresets();
  updateTimerUI();

  (async function bootAuth() {
    const status = Realtime ? await Realtime.checkUnlocked() : { unlocked: true, online: false };
    if (status.unlocked) {
      appShellEl.classList.remove('is-locked-hidden');
      lockScreenEl.classList.remove('is-visible');
      renderApp();
      refreshCachedVideoCount();
      ensureDeviceOwnerSelected();
      if (Realtime && status.online) {
        await Realtime.connectRealtimeAndSync();
        syncMyPresence();
        if (deviceOwner && currentView === deviceOwner) {
          Realtime.consumePendingMessages(deviceOwner);
        }
      }
    } else {
      lockScreenEl.classList.add('is-visible');
      lockScreenEl.setAttribute('aria-hidden', 'false');
      setTimeout(() => lockInputEl.focus(), 80);
    }
  })();
})();