(function () {
  const VOICE_PREF_KEY = 'fitcouple_timer_voice_v1';
  let audioCtx = null;
  let cachedEsVoice = null;

  function pickSpanishVoice() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    if (cachedEsVoice) return cachedEsVoice;
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      cachedEsVoice =
        voices.find((v) => /^es-(co|mx|419|us)/i.test(v.lang)) ||
        voices.find((v) => /^es/i.test(v.lang)) ||
        null;
      return cachedEsVoice;
    } catch (_) {
      return null;
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.onvoiceschanged = () => {
        cachedEsVoice = null;
        pickSpanishVoice();
      };
    } catch (_) {}
  }

  function speakText(text, interrupt = true) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
    try {
      if (interrupt) window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(String(text));
      utter.lang = 'es-CO';
      utter.rate = 1.04;
      utter.pitch = 1.02;
      utter.volume = 0.95;
      const v = pickSpanishVoice();
      if (v) utter.voice = v;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  function playCue(freq = 880, duration = 0.14, count = 1, vibratePattern = null) {
    try {
      if (vibratePattern && typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(vibratePattern);
      }
    } catch (_) {}

    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      for (let i = 0; i < count; i++) {
        const start = audioCtx.currentTime + i * (duration + 0.08);
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      }
    } catch (_) {}
  }

  class WorkoutTimer {
    constructor(onUpdate) {
      this.onUpdate = onUpdate;
      this.intervalId = null;
      this.muted = false;
      this.voiceSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
      this.voiceEnabled = (() => {
        try {
          const saved = localStorage.getItem(VOICE_PREF_KEY);
          return saved === null ? true : saved === '1';
        } catch (_) {
          return true;
        }
      })();

      this.wakeLockSupported =
        typeof navigator !== 'undefined' && 'wakeLock' in navigator && typeof navigator.wakeLock.request === 'function';
      this.wakeLockSentinel = null;
      this.wakeLockActive = false;

      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && this.running) {
            this.acquireWakeLock();
          }
        });
      }

      this.resetToPreset({
        label: 'Descanso 90s',
        mode: 'countdown',
        workSec: 90,
        restSec: 0,
        rounds: 1
      });
    }

    async acquireWakeLock() {
      if (!this.wakeLockSupported || this.wakeLockSentinel) return;
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        this.wakeLockSentinel = sentinel;
        this.wakeLockActive = true;
        sentinel.addEventListener('release', () => {
          this.wakeLockSentinel = null;
          this.wakeLockActive = false;
          this.emit();
        });
        this.emit();
      } catch (_) {
        this.wakeLockActive = false;
      }
    }

    async releaseWakeLock() {
      if (!this.wakeLockSentinel) {
        this.wakeLockActive = false;
        return;
      }
      try {
        await this.wakeLockSentinel.release();
      } catch (_) {}
      this.wakeLockSentinel = null;
      this.wakeLockActive = false;
    }

    toggleVoice() {
      this.voiceEnabled = !this.voiceEnabled;
      try {
        localStorage.setItem(VOICE_PREF_KEY, this.voiceEnabled ? '1' : '0');
      } catch (_) {}
      if (!this.voiceEnabled && this.voiceSupported) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      } else if (this.voiceEnabled) {
        this.announce('Guía por voz activada');
      }
      this.emit();
      return this.voiceEnabled;
    }

    announce(text, interrupt = true) {
      if (this.muted || !this.voiceEnabled || !this.voiceSupported) return;
      speakText(text, interrupt);
    }

    resetToPreset(preset) {
      this.stop();
      this.preset = { ...preset };
      this.phase = 'work'; // 'work' | 'rest' | 'round-rest' | 'done'
      this.currentRound = 1;
      this.currentExerciseIdx = 0;
      this.remainingSec = preset.workSec;
      this.phaseTotalSec = preset.workSec;
      this.running = false;
      this.endTimestamp = null;
      this.emit();
    }

    addSeconds(deltaSec) {
      const delta = Number(deltaSec) || 0;
      if (!delta || this.phase === 'done') return;
      this.remainingSec = Math.max(5, this.remainingSec + delta);
      this.phaseTotalSec = Math.max(this.phaseTotalSec, this.remainingSec);
      if (this.running) {
        this.endTimestamp = Date.now() + this.remainingSec * 1000;
      }
      this.emit();
    }

    toggle() {
      if (this.phase === 'done') {
        this.resetToPreset(this.preset);
      }
      if (this.running) {
        this.pause();
      } else {
        this.start();
      }
    }

    start() {
      if (this.running) return;
      const isFreshStart =
        this.phase === 'work' &&
        this.currentRound === 1 &&
        this.currentExerciseIdx === 0 &&
        this.remainingSec === this.preset.workSec;

      this.running = true;
      this.endTimestamp = Date.now() + this.remainingSec * 1000;
      this.acquireWakeLock();
      if (!this.muted) playCue(660, 0.08, 1, 40);

      if (isFreshStart) {
        const exercises = this.preset.exercises || [];
        if (this.preset.mode === 'hiit' && exercises[0]) {
          this.announce(`¡Vamos! ${exercises[0]}`);
        } else if (this.preset.mode === 'rounds') {
          this.announce('¡Round uno, vamos!');
        }
      }

      this.intervalId = setInterval(() => this.tick(), 200);
      this.emit();
    }

    pause() {
      if (!this.running) return;
      this.running = false;
      if (this.intervalId) {
        clearInterval(this.intervalId);
        this.intervalId = null;
      }
      this.remainingSec = Math.max(0, Math.ceil((this.endTimestamp - Date.now()) / 1000));
      this.releaseWakeLock();
      if (this.voiceSupported) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
      this.emit();
    }

    stop() {
      this.running = false;
      if (this.intervalId) {
        clearInterval(this.intervalId);
        this.intervalId = null;
      }
      this.releaseWakeLock();
    }

    tick() {
      const rem = Math.max(0, Math.ceil((this.endTimestamp - Date.now()) / 1000));
      if (rem !== this.remainingSec) {
        this.remainingSec = rem;
        if (rem <= 3 && rem > 0 && !this.muted) {
          playCue(540, 0.07, 1, 25);
          this.announce(String(rem), true);
        }
        if (rem === 0) {
          this.advancePhase();
          return;
        }
        this.emit();
      }
    }

    advancePhase() {
      const mode = this.preset.mode;

      if (mode === 'hiit') {
        const exList = this.preset.exercises || [];
        const totalEx = Math.max(1, exList.length);
        const totalRounds = this.preset.rounds || 3;

        if (this.phase === 'work') {
          const isLastExInRound = this.currentExerciseIdx >= totalEx - 1;
          const isLastRound = this.currentRound >= totalRounds;

          if (isLastExInRound && isLastRound) {
            this.finish();
            return;
          }

          if (isLastExInRound) {
            const rr = this.preset.roundRestSec || 120;
            this.phase = 'round-rest';
            this.remainingSec = rr;
            this.phaseTotalSec = rr;
            this.endTimestamp = Date.now() + rr * 1000;
            if (!this.muted) playCue(740, 0.15, 2, [80, 60, 80]);
            this.announce(`Fin de la ronda ${this.currentRound}. Descansa y toma agua.`);
            this.emit();
            return;
          }

          const er = this.preset.restSec || 30;
          const nextName = exList[this.currentExerciseIdx + 1] || '';
          this.phase = 'rest';
          this.remainingSec = er;
          this.phaseTotalSec = er;
          this.endTimestamp = Date.now() + er * 1000;
          if (!this.muted) playCue(720, 0.12, 2, [60, 50, 60]);
          this.announce(nextName ? `Descansa. Siguiente: ${nextName}` : 'Descansa');
          this.emit();
          return;
        }

        if (this.phase === 'rest') {
          this.currentExerciseIdx++;
          this.phase = 'work';
          this.remainingSec = this.preset.workSec;
          this.phaseTotalSec = this.preset.workSec;
          this.endTimestamp = Date.now() + this.preset.workSec * 1000;
          if (!this.muted) playCue(920, 0.14, 2, [100]);
          const curName = exList[this.currentExerciseIdx] || '';
          this.announce(curName ? `¡Vamos! ${curName}` : '¡Vamos!');
          this.emit();
          return;
        }

        if (this.phase === 'round-rest') {
          this.currentRound++;
          this.currentExerciseIdx = 0;
          this.phase = 'work';
          this.remainingSec = this.preset.workSec;
          this.phaseTotalSec = this.preset.workSec;
          this.endTimestamp = Date.now() + this.preset.workSec * 1000;
          if (!this.muted) playCue(960, 0.16, 2, [120, 60, 120]);
          const firstName = exList[0] || '';
          this.announce(firstName ? `Ronda ${this.currentRound}. ¡Vamos! ${firstName}` : `¡Ronda ${this.currentRound}, vamos!`);
          this.emit();
          return;
        }
      }

      if (mode === 'rounds') {
        if (this.phase === 'work') {
          if (this.currentRound >= this.preset.rounds) {
            this.finish();
            return;
          }
          if (this.preset.restSec > 0) {
            this.phase = 'rest';
            this.remainingSec = this.preset.restSec;
            this.phaseTotalSec = this.preset.restSec;
            this.endTimestamp = Date.now() + this.remainingSec * 1000;
            if (!this.muted) playCue(740, 0.14, 2, [80, 50, 80]);
            this.announce('Descansa y respira profundo');
            this.emit();
            return;
          }
          this.currentRound++;
          this.remainingSec = this.preset.workSec;
          this.phaseTotalSec = this.preset.workSec;
          this.endTimestamp = Date.now() + this.remainingSec * 1000;
          if (!this.muted) playCue(920, 0.14, 2, [100]);
          this.announce(`¡Round ${this.currentRound}, vamos!`);
          this.emit();
        } else {
          this.currentRound++;
          this.phase = 'work';
          this.remainingSec = this.preset.workSec;
          this.phaseTotalSec = this.preset.workSec;
          this.endTimestamp = Date.now() + this.remainingSec * 1000;
          if (!this.muted) playCue(920, 0.14, 2, [100]);
          this.announce(`¡Round ${this.currentRound}, vamos!`);
          this.emit();
        }
        return;
      }

      this.finish();
    }

    finish() {
      this.stop();
      this.phase = 'done';
      this.remainingSec = 0;
      if (!this.muted) playCue(980, 0.16, 3, [120, 70, 120, 70, 200]);
      if (this.preset.mode === 'countdown') {
        this.announce('¡Tiempo! Siguiente serie');
      } else {
        this.announce('¡Excelente! Bloque terminado');
      }
      this.emit();
    }

    emit() {
      if (typeof this.onUpdate === 'function') {
        const exercises = this.preset.exercises || [];
        this.onUpdate({
          preset: this.preset,
          phase: this.phase,
          currentRound: this.currentRound,
          totalRounds: this.preset.rounds || 1,
          currentExerciseIdx: this.currentExerciseIdx,
          totalExercises: exercises.length,
          currentExerciseName: exercises[this.currentExerciseIdx] || '',
          nextExerciseName: exercises[this.currentExerciseIdx + 1] || exercises[0] || '',
          remainingSec: this.remainingSec,
          phaseTotalSec: this.phaseTotalSec,
          running: this.running,
          muted: this.muted,
          voiceEnabled: this.voiceEnabled,
          voiceSupported: this.voiceSupported,
          wakeLockActive: this.wakeLockActive,
          wakeLockSupported: this.wakeLockSupported
        });
      }
    }
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  window.FitCouple = window.FitCouple || {};
  window.FitCouple.Timer = { WorkoutTimer, formatMMSS };
})();