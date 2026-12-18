(function () {
  const STORAGE_KEY = 'fitcouple_alejandro_eileen_v1';

  function formatLocalDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getTodayKey() {
    return formatLocalDate(new Date());
  }

  function getMondayOfDate(date) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = d.getDay(); // 0=Sun, 1=Mon..6=Sat
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return d;
  }

  function createDefaultState() {
    return {
      theme: 'light',
      cycleStartMonday: formatLocalDate(getMondayOfDate(new Date())),
      manualWeek: null, // null = auto rotate from cycleStartMonday, or 1/2/3
      goldenRulesOpen: false,
      completedDays: {}, // { 'YYYY-MM-DD': { workoutId, completedAt } }
      dailyLogs: {}, // { 'YYYY-MM-DD': { checked:{}, waterMl:0, sleep:{}, kegel:{}, neckDone:false } }
      exerciseNotes: {}, // { 'push-1': '50 lb + barra' }
      eileenCheers: {
        count: 0,
        lastDate: null
      }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      return {
        ...createDefaultState(),
        ...parsed,
        completedDays: parsed.completedDays || {},
        dailyLogs: parsed.dailyLogs || {},
        exerciseNotes: parsed.exerciseNotes || {},
        eileenCheers: { count: 0, lastDate: null, ...(parsed.eileenCheers || {}) }
      };
    } catch (_) {
      return createDefaultState();
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore quota errors on private browsing
    }
  }

  function ensureDayLog(state, dateKey) {
    if (!state.dailyLogs[dateKey]) {
      state.dailyLogs[dateKey] = {
        checked: {},
        waterMl: 0,
        sleep: {},
        kegel: {},
        neckDone: false
      };
    }
    const log = state.dailyLogs[dateKey];
    log.checked = log.checked || {};
    log.setsDone = log.setsDone || {};
    log.sleep = log.sleep || {};
    log.kegel = log.kegel || {};
    if (typeof log.waterMl !== 'number') log.waterMl = 0;
    if (typeof log.neckDone !== 'boolean') log.neckDone = false;
    return log;
  }

  function getAutoCycleWeek(state) {
    const startParts = (state.cycleStartMonday || getTodayKey()).split('-').map(Number);
    const start = new Date(startParts[0], startParts[1] - 1, startParts[2]);
    const thisMonday = getMondayOfDate(new Date());
    const diffDays = Math.floor((thisMonday - start) / 86400000);
    const weeksPassed = Math.max(0, Math.floor(diffDays / 7));
    return (weeksPassed % 3) + 1;
  }

  function getActiveWeek(state) {
    if (state.manualWeek === 1 || state.manualWeek === 2 || state.manualWeek === 3) {
      return state.manualWeek;
    }
    return getAutoCycleWeek(state);
  }

  function setActiveWeek(state, weekNum) {
    // Align cycleStartMonday so future weeks advance naturally from this chosen week
    const thisMonday = getMondayOfDate(new Date());
    const alignedStart = new Date(thisMonday);
    alignedStart.setDate(alignedStart.getDate() - (weekNum - 1) * 7);
    state.cycleStartMonday = formatLocalDate(alignedStart);
    state.manualWeek = null;
    saveState(state);
  }

  function getCurrentWeekDates() {
    const monday = getMondayOfDate(new Date());
    const arr = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      arr.push({
        dateKey: formatLocalDate(d),
        dayIndex: d.getDay(), // 1..6, 0
        dayNum: d.getDate()
      });
    }
    return arr;
  }

  function getNeckCountThisWeek(state) {
    const weekDates = getCurrentWeekDates();
    return weekDates.reduce((sum, item) => {
      const log = state.dailyLogs[item.dateKey];
      return sum + (log && log.neckDone ? 1 : 0);
    }, 0);
  }

  // Smart gym streak: counts consecutive completed training days,
  // skipping rest weekend days (Sat/Sun) if not logged so recovery doesn't break streak!
  function getStreakInfo(state) {
    const completedKeys = Object.keys(state.completedDays || {});
    const totalWorkouts = completedKeys.length;
    if (totalWorkouts === 0) {
      return { streak: 0, totalWorkouts: 0 };
    }

    const today = new Date();
    const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    let streak = 0;

    // If today isn't completed yet, start checking from yesterday so an in-progress day keeps current streak visible
    const todayKey = formatLocalDate(cursor);
    if (state.completedDays[todayKey]) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      cursor.setDate(cursor.getDate() - 1);
    }

    for (let i = 0; i < 365; i++) {
      const key = formatLocalDate(cursor);
      const dow = cursor.getDay();
      if (state.completedDays[key]) {
        streak++;
      } else if (dow === 0 || dow === 6) {
        // Weekend rest day doesn't break streak
      } else {
        break;
      }
      cursor.setDate(cursor.getDate() - 1);
    }

    return { streak, totalWorkouts };
  }

  window.FitCouple = window.FitCouple || {};

  // ========================================================================
  // Eileen Independent Storage (strictly isolated with eileen_ prefix)
  // ========================================================================
  const EILEEN_STATE_KEY = 'eileen_routine_state_v1';
  const EILEEN_BACKPACK_KEY = 'eileen_backpack_weight_v1';

  function createDefaultEileenState() {
    return {
      guideOpen: false,
      completedDays: {},
      dailyLogs: {},
      exerciseNotes: {}
    };
  }

  function loadEileenState() {
    try {
      const raw = localStorage.getItem(EILEEN_STATE_KEY);
      const backpackNote = localStorage.getItem(EILEEN_BACKPACK_KEY) || '';
      if (!raw) return { ...createDefaultEileenState(), backpackNote };
      const parsed = JSON.parse(raw);
      return {
        ...createDefaultEileenState(),
        ...parsed,
        completedDays: parsed.completedDays || {},
        dailyLogs: parsed.dailyLogs || {},
        exerciseNotes: parsed.exerciseNotes || {},
        backpackNote: typeof parsed.backpackNote === 'string' && !backpackNote ? parsed.backpackNote : backpackNote
      };
    } catch (_) {
      return { ...createDefaultEileenState(), backpackNote: '' };
    }
  }

  function saveEileenState(eileenState) {
    try {
      const { backpackNote, ...rest } = eileenState;
      localStorage.setItem(EILEEN_STATE_KEY, JSON.stringify(rest));
      localStorage.setItem(EILEEN_BACKPACK_KEY, backpackNote || '');
    } catch (_) {}
  }

  function ensureEileenDayLog(eileenState, dateKey) {
    if (!eileenState.dailyLogs[dateKey]) {
      eileenState.dailyLogs[dateKey] = {
        checked: {},
        waterMl: 0,
        sleep: {}
      };
    }
    const log = eileenState.dailyLogs[dateKey];
    log.checked = log.checked || {};
    log.setsDone = log.setsDone || {};
    log.sleep = log.sleep || {};
    if (typeof log.waterMl !== 'number') log.waterMl = 0;
    return log;
  }

  function getCoupleStreakInfo(aleState, eiState) {
    const aleDays = (aleState && aleState.completedDays) || {};
    const eiDays = (eiState && eiState.completedDays) || {};
    const allKeys = new Set([...Object.keys(aleDays), ...Object.keys(eiDays)]);
    let totalCoupleDays = 0;
    for (const k of allKeys) {
      if (aleDays[k] && eiDays[k]) totalCoupleDays++;
    }

    const today = new Date();
    const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const todayKey = formatLocalDate(cursor);
    const aleDoneToday = Boolean(aleDays[todayKey]);
    const eiDoneToday = Boolean(eiDays[todayKey]);
    const bothDoneToday = aleDoneToday && eiDoneToday;

    let streak = 0;
    if (bothDoneToday) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      cursor.setDate(cursor.getDate() - 1);
    }

    for (let i = 0; i < 365; i++) {
      const key = formatLocalDate(cursor);
      const dow = cursor.getDay();
      if (aleDays[key] && eiDays[key]) {
        streak++;
      } else if (dow === 0 || dow === 6) {
        // Weekend recovery days do not break couple streak
      } else {
        break;
      }
      cursor.setDate(cursor.getDate() - 1);
    }

    return {
      streak,
      totalCoupleDays,
      aleDoneToday,
      eiDoneToday,
      bothDoneToday
    };
  }

  function getMonthDates(year, monthIndex) {
    const first = new Date(year, monthIndex, 1);
    const totalDays = new Date(year, monthIndex + 1, 0).getDate();
    const firstDow = first.getDay(); // 0=Sun..6=Sat
    const leadingBlanks = firstDow === 0 ? 6 : firstDow - 1; // Monday-first grid
    const todayKey = getTodayKey();
    const days = [];
    for (let day = 1; day <= totalDays; day++) {
      const d = new Date(year, monthIndex, day);
      const dateKey = formatLocalDate(d);
      days.push({
        dateKey,
        dayIndex: d.getDay(),
        dayNum: day,
        isToday: dateKey === todayKey
      });
    }
    return { year, monthIndex, leadingBlanks, days };
  }

  window.FitCouple.Storage = {
    getCoupleStreakInfo,
    getMonthDates,
    formatLocalDate,
    getTodayKey,
    getMondayOfDate,
    loadState,
    saveState,
    ensureDayLog,
    getAutoCycleWeek,
    getActiveWeek,
    setActiveWeek,
    getCurrentWeekDates,
    getNeckCountThisWeek,
    getStreakInfo,
    loadEileenState,
    saveEileenState,
    ensureEileenDayLog
  };
})();