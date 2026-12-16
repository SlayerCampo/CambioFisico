(function () {
  const { icon, DATA, Storage, Timer, Confetti } = window.FitCouple;

  const TIMER_PRESETS = [
    { id: 'rest-60', label: '60s', mode: 'countdown', workSec: 60, restSec: 0, rounds: 1 },
    { id: 'rest-90', label: '90s', mode: 'countdown', workSec: 90, restSec: 0, rounds: 1 },
    { id: 'rest-120', label: '2:00', mode: 'countdown', workSec: 120, restSec: 0, rounds: 1 },
    { id: 'saco', label: 'Saco 6×3m', mode: 'rounds', workSec: 180, restSec: 60, rounds: 6 },
    { id: 'cuerda', label: 'Cuerda 6×2m', mode: 'rounds', workSec: 120, restSec: 60, rounds: 6 }
  ];

  const state = Storage.loadState();
  const todayKey = Storage.getTodayKey();
  const todayDow = new Date().getDay(); // 0=Sun, 1=Mon..6=Sat

  let selectedWeek = Storage.getActiveWeek(state);
  let selectedDow = todayDow;
  let manualWorkoutOverride = null; // null | 'push' | 'pull' | 'legs'
  let openNoteExerciseIds = new Set();
  let resetConfirmPending = false;
  let resetConfirmTimeout = null;
  let toastTimeout = null;

  // Video modal state
  let activeVideo = null;
  let activeVideoSource = 'youtube'; // 'youtube' | 'local'

  let currentView = 'menu'; // 'menu' | 'alejandro' | 'eileen'

  // DOM references (must be initialized before WorkoutTimer emits initial snapshot)
  const mainEl = document.getElementById('app-main');
  const topLeftEl = document.getElementById('top-left');
  const streakPillEl = document.getElementById('streak-pill');
  const streakCountEl = document.getElementById('streak-count');
  const openTimerBtn = document.getElementById('open-timer-btn');
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const metaThemeColor = document.getElementById('meta-theme-color');
  const toastEl = document.getElementById('app-toast');

  // Modals
  const videoModal = document.getElementById('video-modal');
  const celebrationModal = document.getElementById('celebration-modal');
  const timerModal = document.getElementById('timer-modal');

  // Timer instance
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

  function getActiveWorkoutId() {
    if (manualWorkoutOverride) return manualWorkoutOverride;
    if (selectedDow === 0 || selectedDow === 6) return null;
    return DATA.PPL_ROTATION[selectedWeek][selectedDow] || null;
  }

  function isViewingTodayDefault() {
    return (
      selectedWeek === Storage.getActiveWeek(state) &&
      selectedDow === todayDow &&
      manualWorkoutOverride === null
    );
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

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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
    window.scrollTo(0, 0);
    renderApp();
  }

  function updateHeader() {
    const { streak } = Storage.getStreakInfo(state);
    streakCountEl.textContent = `${streak} ${streak === 1 ? 'día' : 'días'}`;

    const isMenu = currentView === 'menu';
    const isAle = currentView === 'alejandro';

    streakPillEl.style.display = isAle ? 'inline-flex' : 'none';
    openTimerBtn.style.display = isAle ? 'inline-grid' : 'none';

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

  function renderMenuView() {
    const { streak } = Storage.getStreakInfo(state);
    const activeWeek = Storage.getActiveWeek(state);
    const todayWId = todayDow === 0 || todayDow === 6 ? null : DATA.PPL_ROTATION[activeWeek][todayDow];
    const todaySummary = todayWId ? `Hoy: ${DATA.WORKOUTS[todayWId].title}` : 'Hoy: Día de descanso';
    const cheeredToday = state.eileenCheers.lastDate === todayKey;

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
          <p class="home-sub">Elige tu perfil para abrir tu rutina y hábitos de hoy.</p>
        </section>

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
              <p class="choice-meta">Ciclo PPL · Semana ${activeWeek} · Videos y hábitos</p>
              <div class="choice-pills">
                <span class="soft-pill peach">${todaySummary}</span>
                <span class="soft-pill mint tabular">${streak} ${streak === 1 ? 'día' : 'días'} racha</span>
              </div>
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
              <p class="choice-meta">Rutina personalizada en preparación con amor</p>
              <div class="choice-pills">
                <span class="soft-pill rose">Próximamente</span>
                ${cheeredToday ? '<span class="soft-pill lav">Ánimo enviado hoy</span>' : '<span class="soft-pill lav">Mandar ánimo</span>'}
              </div>
            </div>
            <span class="choice-arrow">${icon('chevronRight', 18)}</span>
          </button>
        </section>
      </div>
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

  function renderAlejandroView() {
    const dayLog = Storage.ensureDayLog(state, todayKey);
    const activeWorkoutId = getActiveWorkoutId();
    const workout = activeWorkoutId ? DATA.WORKOUTS[activeWorkoutId] : null;
    const isTodayCompleted = Boolean(state.completedDays[todayKey]);
    const { streak, totalWorkouts } = Storage.getStreakInfo(state);
    const weekDates = Storage.getCurrentWeekDates();

    // Calculate progress for current workout
    let progressHtml = '';
    if (workout) {
      const total = workout.exercises.length;
      const done = workout.exercises.filter((ex) => dayLog.checked[ex.id]).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      const isComplete = done === total && total > 0;
      progressHtml = `
        <div class="progress-sticky ${isComplete ? 'is-complete' : ''}" id="progress-bar-card">
          <div class="progress-meta">
            <span class="progress-label">
              ${icon(isComplete ? 'trophy' : 'zap', 15)}
              <span>${isComplete ? 'Rutina lista para cerrar el día' : workout.title}</span>
            </span>
            <span class="progress-count tabular">${done} / ${total} ejercicios · ${pct}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    }

    // Sweet banner if Eileen sent cheer today
    const cheerHtml =
      state.eileenCheers.lastDate === todayKey
        ? `
        <div class="cheer-banner">
          <img src="./assets/stickers/badge-heart.png" alt="" loading="lazy" />
          <span><strong>Eileen te mandó ánimo hoy.</strong> Con toda en el entreno, amor.</span>
        </div>
      `
        : '';

    // Golden Rules Accordion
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
          <div class="accordion-inner">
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
        </div>
      </section>
    `;

    // Schedule & 3-Week PPL Selector
    const scheduleHtml = `
      <section class="schedule-card" aria-label="Calendario y ciclo PPL">
        <div class="schedule-top">
          <span class="schedule-heading">
            ${icon('calendar', 15)}
            <span>Ciclo PPL Rotativo · 3 Semanas</span>
          </span>
          ${
            !isViewingTodayDefault()
              ? `<button type="button" class="today-reset-btn" id="back-to-today-btn">
                  ${icon('rotateCcw', 13)}
                  <span>Volver a hoy</span>
                </button>`
              : `<span class="section-subtitle">${getDayMeta(todayDow).full} · Hoy</span>`
          }
        </div>

        <div class="week-pills" role="group" aria-label="Seleccionar semana del ciclo">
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

        <div class="day-strip" role="group" aria-label="Seleccionar día de la semana">
          ${DATA.DAYS_META.map((d) => {
            const wId = d.index === 0 || d.index === 6 ? null : DATA.PPL_ROTATION[selectedWeek][d.index];
            const dateItem = weekDates.find((x) => x.dayIndex === d.index);
            const isDone = dateItem ? Boolean(state.completedDays[dateItem.dateKey]) : false;
            const isSelected = manualWorkoutOverride === null && selectedDow === d.index;
            const isToday = d.index === todayDow;
            return `
              <button
                type="button"
                class="day-btn ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''} ${isDone ? 'is-done' : ''}"
                data-dow="${d.index}"
                aria-label="${d.full}: ${wId ? DATA.WORKOUTS[wId].shortLabel : 'Descanso'}"
              >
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
                const active = activeWorkoutId === id;
                return `
                <button type="button" class="jump-pill ${active ? 'is-active' : ''}" data-jump="${id}">
                  <img src="${w.badge}" alt="" />
                  <span>${w.shortLabel}</span>
                </button>
              `;
              })
              .join('')}
          </div>
        </div>
      </section>
    `;

    // Main Routine OR Rest Day Card
    let routineSectionHtml = '';
    if (!workout) {
      routineSectionHtml = renderRestDayCard();
    } else {
      const dayLabel =
        manualWorkoutOverride !== null
          ? 'Vista manual'
          : `${getDayMeta(selectedDow).full} · Sem ${selectedWeek}`;

      const heroHtml = `
        <section class="hero-card">
          <img class="hero-bg" src="${workout.banner}" alt="" />
          <div class="hero-scrim"></div>
          <div class="hero-content">
            <div class="hero-info">
              <div class="hero-chip-row">
                <span class="hero-chip">
                  <img src="${workout.badge}" alt="" />
                  <span>${workout.code} · ${workout.shortLabel}</span>
                </span>
                <span class="hero-day-tag">${dayLabel}</span>
              </div>
              <h2 class="hero-title">${workout.title}</h2>
              <p class="hero-muscles">${workout.muscles}</p>
              <p class="hero-tagline">${workout.tagline}</p>
            </div>
            <div class="hero-sticker-frame">
              <img src="${workout.sticker}" alt="Sticker de pareja entrenando" />
            </div>
          </div>
        </section>
      `;

      const exercisesHtml = `
        <div class="section-header">
          <h3 class="section-title">${icon('dumbbell', 15)} <span>Ejercicios del día</span></h3>
          <span class="section-subtitle">${workout.exercises.length} bloques</span>
        </div>
        <div class="exercise-list">
          ${workout.exercises
            .map((ex, idx) => renderExerciseCard(ex, idx, dayLog))
            .join('')}
        </div>
      `;

      const finishHtml = `
        <section class="finish-panel">
          <button type="button" class="finish-btn ${isTodayCompleted ? 'is-already-done' : ''}" id="finish-day-btn">
            ${
              isTodayCompleted
                ? `${icon('check', 20)} <span>Entreno de hoy registrado · Ver celebración</span>`
                : `<img src="./assets/stickers/badge-fire.png" alt="" />
                   <span>Terminar el Día</span>
                   <img src="./assets/stickers/badge-heart.png" alt="" />`
            }
          </button>
          <div class="finish-sub-row">
            <span>Racha actual: <strong style="color:var(--text-primary)">${streak} ${streak === 1 ? 'día' : 'días'}</strong> · Total: <strong style="color:var(--gold)">${totalWorkouts}</strong></span>
            <button type="button" class="reset-day-btn" id="reset-day-btn">
              ${icon('rotateCcw', 13)}
              <span>${resetConfirmPending ? '¿Confirmar reinicio?' : 'Reiniciar día'}</span>
            </button>
          </div>
        </section>
      `;

      routineSectionHtml = heroHtml + exercisesHtml + finishHtml;
    }

    const historyHtml = renderWeeklyHistory(weekDates, totalWorkouts);
    const habitsHtml = renderHabitsSection(dayLog);

    return progressHtml + cheerHtml + rulesHtml + scheduleHtml + routineSectionHtml + historyHtml + habitsHtml;
  }

  function renderRestDayCard() {
    const dayName = getDayMeta(selectedDow).full;
    return `
      <section class="rest-card">
        <div class="rest-sticker-wrap">
          <img src="./assets/stickers/rest-sleep.gif" alt="Pareja descansando" />
        </div>
        <div class="rest-pill">${icon('moon', 13)} <span>${dayName} · Recuperación</span></div>
        <h2 class="rest-title">Día de Descanso y Recuperación</h2>
        <p class="rest-copy">
          El músculo crece mientras descansas. Aprovecha hoy para recargar energía, cuidar tu ciclo de sueño y mantener tus hábitos diarios al 100%.
        </p>
        <div class="rest-pillars">
          <div class="rest-pillar">
            <img src="./assets/stickers/badge-moon.png" alt="" />
            Dormir bien
            <span>8–9 horas</span>
          </div>
          <div class="rest-pillar">
            <img src="./assets/stickers/badge-water.png" alt="" />
            Hidratación
            <span>3.5 – 4 L</span>
          </div>
          <div class="rest-pillar">
            <img src="./assets/stickers/badge-shield.png" alt="" />
            Kegel
            <span>5 min hoy</span>
          </div>
        </div>
        <p class="rest-actions-title">¿Quieres revisar o recuperar una rutina hoy?</p>
        <div class="rest-actions">
          ${['push', 'pull', 'legs']
            .map((id) => {
              const w = DATA.WORKOUTS[id];
              return `
              <button type="button" class="rest-open-btn" data-jump="${id}">
                <img src="${w.badge}" alt="" />
                <span>${w.shortLabel}</span>
              </button>
            `;
            })
            .join('')}
        </div>
      </section>
    `;
  }

  function renderExerciseCard(ex, idx, dayLog) {
    const isChecked = Boolean(dayLog.checked[ex.id]);
    const savedNote = state.exerciseNotes[ex.id] || '';
    const isNoteOpen = openNoteExerciseIds.has(ex.id);
    const num = String(idx + 1).padStart(2, '0');

    return `
      <article class="exercise-card ${isChecked ? 'is-checked' : ''} ${ex.isFinisher ? 'is-finisher' : ''}" data-ex-card="${ex.id}">
        <div class="ex-top">
          <button
            type="button"
            class="ex-check-btn"
            data-toggle-ex="${ex.id}"
            aria-pressed="${isChecked}"
            aria-label="Marcar ${escapeHtml(ex.name)} como completado"
          >
            <span class="ex-check-box">${icon('check', 16)}</span>
          </button>

          <div class="ex-body">
            <div class="ex-meta-row">
              <span class="ex-index tabular">${num}</span>
              <span class="ex-cat">${ex.category}</span>
            </div>
            <h4 class="ex-name">${ex.name}</h4>
            <div class="ex-sets-pill tabular">${ex.sets}</div>
            <p class="ex-note">${ex.note}</p>
          </div>
        </div>

        <div class="ex-actions">
          ${
            ex.video
              ? `<button type="button" class="video-btn" data-open-video="${ex.id}">
                  ${icon('playCircle', 16)}
                  <span>Ver técnica</span>
                </button>`
              : ''
          }
          ${
            ex.timerPreset
              ? `<button type="button" class="timer-launch-btn" data-launch-timer="${ex.id}">
                  ${icon('timer', 15)}
                  <span>${ex.timerPreset.label}</span>
                </button>`
              : ''
          }
          <button type="button" class="note-toggle-btn ${savedNote ? 'has-note' : ''}" data-toggle-note="${ex.id}">
            ${icon('note', 14)}
            <span>${savedNote ? escapeHtml(savedNote) : 'Peso / nota'}</span>
          </button>
        </div>

        <div class="ex-log-row ${isNoteOpen ? 'is-open' : ''}" data-note-row="${ex.id}">
          <input
            type="text"
            class="ex-log-input"
            data-note-input="${ex.id}"
            value="${escapeHtml(savedNote)}"
            placeholder="Ej: 45 lb c/lado · RIR 1 · sentí muy buena técnica"
            autocomplete="off"
          />
        </div>
      </article>
    `;
  }
  function renderWeeklyHistory(weekDates, totalWorkouts) {
    const doneThisWeek = weekDates.filter((d) => state.completedDays[d.dateKey]).length;
    return `
      <section class="history-strip" aria-label="Historial semanal">
        <div class="history-head">
          <span class="history-title">
            <img src="./assets/stickers/badge-trophy.png" alt="" />
            <span>Historial de esta semana</span>
          </span>
          <span class="history-total tabular">${doneThisWeek}/5 días · ${totalWorkouts} total</span>
        </div>
        <div class="history-dots">
          ${weekDates
            .map((d) => {
              const meta = getDayMeta(d.dayIndex);
              const doneInfo = state.completedDays[d.dateKey];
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

  function renderHabitsSection(dayLog) {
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

      <section class="habits-grid" aria-label="Tracker de hábitos diarios">
        <!-- Agua -->
        <article class="habit-card">
          <div class="habit-header">
            <div class="habit-title-wrap">
              <div class="habit-3d-icon"><img src="./assets/stickers/badge-water.png" alt="" /></div>
              <div>
                <h4 class="habit-title">Hidratación</h4>
                <div class="habit-sub">Meta: 3.5 a 4.0 Litros diarios</div>
              </div>
            </div>
            <span class="habit-badge tabular ${waterGoalHit ? 'is-goal' : ''}">
              ${liters} L / 4.0 L
            </span>
          </div>

          <div class="water-bar-wrap" aria-label="Progreso de agua ${liters} litros">
            <div class="water-bar-fill" style="width:${waterPct}%"></div>
            <div class="water-goal-marker" title="Meta mínima 3.5 L"></div>
          </div>

          <div class="water-controls">
            <button type="button" class="water-btn is-minus" data-water="-250" aria-label="Restar 250 ml">
              ${icon('minus', 16)}
            </button>
            <button type="button" class="water-btn" data-water="250">
              ${icon('plus', 15)} <span>250 ml</span>
            </button>
            <button type="button" class="water-btn" data-water="500">
              ${icon('plus', 15)} <span>500 ml</span>
            </button>
          </div>

          <div class="water-tip">
            ${icon('info', 15)}
            <span>Si sudaste fuerte con el saco o la cuerda, agrega electrolitos o una pizca de sal marina a tu vaso.</span>
          </div>
        </article>

        <!-- Sueño -->
        <article class="habit-card">
          <div class="habit-header">
            <div class="habit-title-wrap">
              <div class="habit-3d-icon"><img src="./assets/stickers/badge-moon.png" alt="" /></div>
              <div>
                <h4 class="habit-title">Sueño y Ciclo Circadiano</h4>
                <div class="habit-sub">Meta: 8–9 horas de descanso real</div>
              </div>
            </div>
            <span class="habit-badge tabular ${sleepDoneCount === cfg.sleepItems.length ? 'is-goal' : ''}">
              ${sleepDoneCount} / ${cfg.sleepItems.length}
            </span>
          </div>

          <div class="checklist">
            ${cfg.sleepItems
              .map((it) => {
                const checked = Boolean(dayLog.sleep[it.id]);
                return `
                <button type="button" class="check-row ${checked ? 'is-checked' : ''}" data-sleep="${it.id}" aria-pressed="${checked}">
                  <span class="mini-box">${icon('check', 13)}</span>
                  <span class="check-text">${it.label}</span>
                </button>
              `;
              })
              .join('')}
          </div>
        </article>

        <!-- Kegel -->
        <article class="habit-card">
          <div class="habit-header">
            <div class="habit-title-wrap">
              <div class="habit-3d-icon"><img src="./assets/stickers/badge-shield.png" alt="" /></div>
              <div>
                <h4 class="habit-title">Ejercicios de Kegel</h4>
                <div class="habit-sub">5 min diarios fuera del entreno</div>
              </div>
            </div>
            <span class="habit-badge tabular ${kegelDoneCount === cfg.kegelItems.length ? 'is-goal' : ''}">
              ${kegelDoneCount} / ${cfg.kegelItems.length}
            </span>
          </div>

          <div class="checklist">
            ${cfg.kegelItems
              .map((it) => {
                const checked = Boolean(dayLog.kegel[it.id]);
                return `
                <button type="button" class="check-row ${checked ? 'is-checked' : ''}" data-kegel="${it.id}" aria-pressed="${checked}">
                  <span class="mini-box">${icon('check', 13)}</span>
                  <span class="check-text">${it.label}</span>
                </button>
              `;
              })
              .join('')}
          </div>
        </article>

        <!-- Cuello -->
        <article class="habit-card">
          <div class="habit-header">
            <div class="habit-title-wrap">
              <div class="habit-3d-icon"><img src="./assets/stickers/badge-pull.png" alt="" /></div>
              <div>
                <h4 class="habit-title">Trabajo de Cuello (Opcional)</h4>
                <div class="habit-sub">2 veces por semana al final del entreno</div>
              </div>
            </div>
            <span class="habit-badge tabular ${neckWeekCount >= cfg.neckInfo.weeklyGoal ? 'is-goal' : ''}">
              ${neckWeekCount} / ${cfg.neckInfo.weeklyGoal} sem
            </span>
          </div>

          <div class="checklist">
            <button type="button" class="check-row ${dayLog.neckDone ? 'is-checked' : ''}" id="toggle-neck-btn" aria-pressed="${dayLog.neckDone}">
              <span class="mini-box">${icon('check', 13)}</span>
              <span class="check-text">${cfg.neckInfo.description}</span>
            </button>
          </div>
        </article>
      </section>
    `;
  }

  function renderEileenView() {
    const cheers = state.eileenCheers.count || 0;
    const cheeredToday = state.eileenCheers.lastDate === todayKey;

    return `
      <div class="eileen-view">
        <section class="eileen-hero">
          <div class="eileen-stickers-stage">
            <div class="eileen-main-sticker">
              <img src="./assets/stickers/eileen-gym.gif" alt="Osita entrenando con pesas rosadas" />
            </div>
            <div class="eileen-side-sticker">
              <img src="./assets/stickers/eileen-love.gif" alt="Sticker romántico de corazón" />
            </div>
          </div>

          <div class="eileen-kicker">
            ${icon('heartFilled', 13)}
            <span>Próximamente · En construcción con amor</span>
          </div>

          <h2 class="eileen-title">El espacio de <em>Eileen</em> está casi listo</h2>
          <p class="eileen-copy">
            Estamos diseñando tu rutina personalizada paso a paso, pensada para tu ritmo, tus metas y para que entrenemos juntos más fuertes cada semana.
          </p>

          <button type="button" class="cheer-btn" id="send-cheer-btn">
            <img src="./assets/stickers/badge-heart.png" alt="" />
            <span>${cheeredToday ? 'Mandar otro ánimo a Alejandro' : 'Mandar ánimo a Alejandro hoy'}</span>
          </button>

          <div class="cheer-counter tabular">
            ${
              cheers > 0
                ? `${cheers} ${cheers === 1 ? 'mensaje de ánimo enviado' : 'mensajes de ánimo enviados'} juntos`
                : 'Toca el botón para aparecerle un mensajito en la pestaña de Alejandro'
            }
          </div>
        </section>

        <div class="section-header">
          <h3 class="section-title">${icon('sparkles', 15)} <span>Lo que viene para ti</span></h3>
        </div>

        <section class="eileen-roadmap">
          <article class="roadmap-item">
            <div class="roadmap-icon"><img src="./assets/stickers/badge-pull.png" alt="" /></div>
            <div>
              <div class="roadmap-title">Rutina personalizada a tu medida</div>
              <div class="roadmap-desc">Ejercicios adaptados a tus objetivos, videos técnicos claros y progresión inteligente.</div>
            </div>
          </article>

          <article class="roadmap-item">
            <div class="roadmap-icon"><img src="./assets/stickers/badge-fire.png" alt="" /></div>
            <div>
              <div class="roadmap-title">Racha compartida en pareja</div>
              <div class="roadmap-desc">Seguimiento diario de entrenos, agua, descanso y celebraciones cuando ambos cumplen.</div>
            </div>
          </article>

          <article class="roadmap-item">
            <div class="roadmap-icon"><img src="./assets/stickers/badge-trophy.png" alt="" /></div>
            <div>
              <div class="roadmap-title">Metas hacia diciembre juntos</div>
              <div class="roadmap-desc">Paso a paso, sin prisas pero sin pausa, construyendo su mejor versión lado a lado.</div>
            </div>
          </article>
        </section>
      </div>
    `;
  }

  function findExerciseById(exId) {
    for (const w of Object.values(DATA.WORKOUTS)) {
      const found = w.exercises.find((e) => e.id === exId);
      if (found) return found;
    }
    return null;
  }

  function bindDynamicEvents() {
    // Home Menu Profile Cards
    mainEl.querySelectorAll('[data-choose-profile]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigateTo(btn.getAttribute('data-choose-profile'));
      });
    });

    // Golden Rules Accordion
    const rulesBtn = document.getElementById('toggle-golden-rules');
    if (rulesBtn) {
      rulesBtn.addEventListener('click', () => {
        state.goldenRulesOpen = !state.goldenRulesOpen;
        Storage.saveState(state);
        const card = document.getElementById('golden-rules-card');
        card.classList.toggle('is-open', state.goldenRulesOpen);
        rulesBtn.setAttribute('aria-expanded', String(state.goldenRulesOpen));
      });
    }

    // Back to today
    const backTodayBtn = document.getElementById('back-to-today-btn');
    if (backTodayBtn) {
      backTodayBtn.addEventListener('click', () => {
        selectedWeek = Storage.getActiveWeek(state);
        selectedDow = todayDow;
        manualWorkoutOverride = null;
        renderApp();
      });
    }

    // Week pills
    mainEl.querySelectorAll('[data-week]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = Number(btn.getAttribute('data-week'));
        selectedWeek = w;
        manualWorkoutOverride = null;
        Storage.setActiveWeek(state, w);
        showToast(`Ciclo actualizado a Semana ${w}`);
        renderApp();
      });
    });

    // Day strip
    mainEl.querySelectorAll('[data-dow]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDow = Number(btn.getAttribute('data-dow'));
        manualWorkoutOverride = null;
        renderApp();
      });
    });

    // Quick jump buttons (Empuje / Tirón / Pierna)
    mainEl.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        manualWorkoutOverride = btn.getAttribute('data-jump');
        renderApp();
      });
    });

    // Exercise check toggle
    mainEl.querySelectorAll('[data-toggle-ex]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const exId = btn.getAttribute('data-toggle-ex');
        const log = Storage.ensureDayLog(state, todayKey);
        log.checked[exId] = !log.checked[exId];
        Storage.saveState(state);

        // Quick check if all exercises of active workout just became completed
        const wId = getActiveWorkoutId();
        if (log.checked[exId] && wId) {
          const exs = DATA.WORKOUTS[wId].exercises;
          if (exs.every((e) => log.checked[e.id])) {
            Confetti.launchCelebration('mini');
            showToast('¡Todos los ejercicios marcados! Ya puedes terminar el día.');
          }
        }
        renderApp();
      });
    });

    // Video buttons
    mainEl.querySelectorAll('[data-open-video]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ex = findExerciseById(btn.getAttribute('data-open-video'));
        if (ex && ex.video) openVideoModal(ex);
      });
    });

    // Timer launch from exercise card
    mainEl.querySelectorAll('[data-launch-timer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ex = findExerciseById(btn.getAttribute('data-launch-timer'));
        if (ex && ex.timerPreset) {
          workoutTimer.resetToPreset(ex.timerPreset);
          openModal(timerModal);
        }
      });
    });

    // Exercise weight/note toggle
    mainEl.querySelectorAll('[data-toggle-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const exId = btn.getAttribute('data-toggle-note');
        if (openNoteExerciseIds.has(exId)) {
          openNoteExerciseIds.delete(exId);
        } else {
          openNoteExerciseIds.add(exId);
        }
        const row = mainEl.querySelector(`[data-note-row="${exId}"]`);
        if (row) {
          row.classList.toggle('is-open', openNoteExerciseIds.has(exId));
          if (openNoteExerciseIds.has(exId)) {
            const inp = row.querySelector('input');
            if (inp) inp.focus();
          }
        }
      });
    });

    mainEl.querySelectorAll('[data-note-input]').forEach((input) => {
      input.addEventListener('input', () => {
        const exId = input.getAttribute('data-note-input');
        const val = input.value.trim();
        if (val) {
          state.exerciseNotes[exId] = val;
        } else {
          delete state.exerciseNotes[exId];
        }
        Storage.saveState(state);
        const toggleBtn = mainEl.querySelector(`[data-toggle-note="${exId}"]`);
        if (toggleBtn) {
          toggleBtn.classList.toggle('has-note', Boolean(val));
          const span = toggleBtn.querySelector('span');
          if (span) span.textContent = val || 'Peso / nota';
        }
      });
    });

    // Finish Day button
    const finishBtn = document.getElementById('finish-day-btn');
    if (finishBtn) {
      finishBtn.addEventListener('click', () => {
        const wId = getActiveWorkoutId() || 'push';
        const workout = DATA.WORKOUTS[wId];
        const log = Storage.ensureDayLog(state, todayKey);
        const doneCount = workout.exercises.filter((e) => log.checked[e.id]).length;

        state.completedDays[todayKey] = {
          workoutId: wId,
          completedAt: new Date().toISOString(),
          doneCount,
          totalCount: workout.exercises.length
        };
        Storage.saveState(state);
        renderApp();
        openCelebrationModal(workout, doneCount);
      });
    }

    // Reset Day button (safe 2-tap confirm)
    const resetBtn = document.getElementById('reset-day-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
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
        const log = Storage.ensureDayLog(state, todayKey);
        log.checked = {};
        delete state.completedDays[todayKey];
        Storage.saveState(state);
        showToast('Día reiniciado');
        renderApp();
      });
    }

    // Water buttons
    mainEl.querySelectorAll('[data-water]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.getAttribute('data-water'));
        const log = Storage.ensureDayLog(state, todayKey);
        const prev = log.waterMl;
        log.waterMl = Math.max(0, Math.min(6000, prev + delta));
        Storage.saveState(state);
        if (prev < DATA.HABITS_CONFIG.waterGoalMl && log.waterMl >= DATA.HABITS_CONFIG.waterGoalMl) {
          Confetti.launchCelebration('mini');
          showToast('¡Meta de hidratación (3.5 L) alcanzada!');
        }
        renderApp();
      });
    });

    // Sleep checklist
    mainEl.querySelectorAll('[data-sleep]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-sleep');
        const log = Storage.ensureDayLog(state, todayKey);
        log.sleep[id] = !log.sleep[id];
        Storage.saveState(state);
        renderApp();
      });
    });

    // Kegel checklist
    mainEl.querySelectorAll('[data-kegel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-kegel');
        const log = Storage.ensureDayLog(state, todayKey);
        log.kegel[id] = !log.kegel[id];
        Storage.saveState(state);
        renderApp();
      });
    });

    // Neck checklist
    const neckBtn = document.getElementById('toggle-neck-btn');
    if (neckBtn) {
      neckBtn.addEventListener('click', () => {
        const log = Storage.ensureDayLog(state, todayKey);
        log.neckDone = !log.neckDone;
        Storage.saveState(state);
        renderApp();
      });
    }

    // Eileen Cheer button
    const cheerBtn = document.getElementById('send-cheer-btn');
    if (cheerBtn) {
      cheerBtn.addEventListener('click', () => {
        state.eileenCheers.count = (state.eileenCheers.count || 0) + 1;
        state.eileenCheers.lastDate = todayKey;
        Storage.saveState(state);
        Confetti.launchCelebration('mini');
        showToast('¡Ánimo enviado a Alejandro con amor!');
        renderApp();
      });
    }
  }

  // ==========================================================================
  // Modals Helpers
  // ==========================================================================

  function openModal(modalEl) {
    modalEl.classList.add('is-open');
    modalEl.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(modalEl) {
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    if (!document.querySelector('.modal-backdrop.is-open')) {
      document.body.style.overflow = '';
    }
  }

  // Video Modal
  function openVideoModal(exercise) {
    activeVideo = exercise.video;
    activeVideoSource = 'youtube';
    document.getElementById('video-modal-title').textContent = exercise.name;
    document.getElementById('video-modal-sub').textContent = `${activeVideo.title} · ${activeVideo.channel}`;
    document.getElementById('video-external-link').href = `https://www.youtube.com/watch?v=${activeVideo.youtubeId}`;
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
            <strong>Clip local aún no descargado</strong>
            <span>Ejecuta <code>scripts/download-videos.ps1</code> (con <code>yt-dlp</code>) para guardarlo en:</span>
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
    closeModal(videoModal);
  }

  // Celebration Modal
  function openCelebrationModal(workout, doneCount) {
    const { streak, totalWorkouts } = Storage.getStreakInfo(state);
    const msgs = DATA.CELEBRATION_MESSAGES;
    const msg = msgs[(totalWorkouts - 1) % msgs.length] || msgs[0];

    document.getElementById('celebration-msg').textContent = msg;
    document.getElementById('celebration-sub').textContent = `${workout.title} · ${doneCount}/${workout.exercises.length} ejercicios completados`;
    document.getElementById('cel-streak-val').textContent = `${streak} ${streak === 1 ? 'día' : 'días'}`;
    document.getElementById('cel-total-val').textContent = `${totalWorkouts}`;

    Confetti.launchCelebration('full');
    openModal(celebrationModal);
  }

  // Timer UI
  function renderTimerPresets() {
    const wrap = document.getElementById('timer-presets');
    wrap.innerHTML = TIMER_PRESETS.map(
      (p) => `
      <button type="button" class="timer-preset-btn" data-timer-preset="${p.id}">${p.label}</button>
    `
    ).join('');
    wrap.querySelectorAll('[data-timer-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = TIMER_PRESETS.find((x) => x.id === btn.getAttribute('data-timer-preset'));
        if (preset) workoutTimer.resetToPreset(preset);
      });
    });
  }

  function updateTimerUI() {
    if (!timerState) return;
    const clockEl = document.getElementById('timer-clock');
    const phaseEl = document.getElementById('timer-phase');
    const roundEl = document.getElementById('timer-round');
    const toggleBtn = document.getElementById('timer-toggle-btn');

    clockEl.textContent = Timer.formatMMSS(timerState.remainingSec);

    phaseEl.className = 'timer-phase-badge';
    if (timerState.phase === 'rest') {
      phaseEl.textContent = 'Descanso';
      phaseEl.classList.add('is-rest');
    } else if (timerState.phase === 'done') {
      phaseEl.textContent = '¡Terminado!';
      phaseEl.classList.add('is-done');
    } else {
      phaseEl.textContent = timerState.preset.mode === 'rounds' ? 'Round Activo' : timerState.preset.label;
    }

    if (timerState.preset.mode === 'rounds') {
      roundEl.textContent = `Round ${timerState.currentRound} de ${timerState.totalRounds}`;
    } else {
      roundEl.textContent = timerState.running ? 'En marcha...' : 'Listo para iniciar';
    }

    toggleBtn.innerHTML = timerState.running
      ? `${icon('pause', 18)} <span>Pausar</span>`
      : `${icon('play', 18)} <span>${timerState.phase === 'done' ? 'Repetir' : 'Iniciar'}</span>`;

    openTimerBtn.classList.toggle('timer-active', timerState.running);

    document.querySelectorAll('[data-timer-preset]').forEach((btn) => {
      const p = TIMER_PRESETS.find((x) => x.id === btn.getAttribute('data-timer-preset'));
      const active =
        p &&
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

  openTimerBtn.addEventListener('click', () => openModal(timerModal));

  // Modal close handlers
  document.getElementById('close-video-modal').addEventListener('click', closeVideoModal);
  document.getElementById('close-celebration-modal').addEventListener('click', () => closeModal(celebrationModal));
  document.getElementById('celebration-ok-btn').addEventListener('click', () => closeModal(celebrationModal));
  document.getElementById('close-timer-modal').addEventListener('click', () => closeModal(timerModal));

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
  document.getElementById('timer-mute-btn').addEventListener('click', () => {
    workoutTimer.muted = !workoutTimer.muted;
    const muteBtn = document.getElementById('timer-mute-btn');
    muteBtn.style.opacity = workoutTimer.muted ? '0.45' : '1';
    showToast(workoutTimer.muted ? 'Sonido silenciado' : 'Sonido activado');
  });

  [videoModal, celebrationModal, timerModal].forEach((m) => {
    m.addEventListener('click', (e) => {
      if (e.target === m) {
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
    }
  });

  // Optional URL hash support (#eileen / #alejandro / #menu)
  function applyHashProfile() {
    const h = (window.location.hash || '').toLowerCase();
    if (h === '#eileen') currentView = 'eileen';
    else if (h === '#alejandro') currentView = 'alejandro';
    else if (h === '#menu') currentView = 'menu';
  }
  applyHashProfile();
  window.addEventListener('hashchange', () => { applyHashProfile(); renderApp(); });

  // Boot!
  applyTheme(state.theme || 'light');
  renderTimerPresets();
  updateTimerUI();
  renderApp();
})();