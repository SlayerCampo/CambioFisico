(function () {
  let audioCtx = null;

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
      this.resetToPreset({
        label: 'Descanso 90s',
        mode: 'countdown',
        workSec: 90,
        restSec: 0,
        rounds: 1
      });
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
      this.running = true;
      this.endTimestamp = Date.now() + this.remainingSec * 1000;
      if (!this.muted) playCue(660, 0.08, 1, 40);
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
      this.emit();
    }

    stop() {
      this.running = false;
      if (this.intervalId) {
        clearInterval(this.intervalId);
        this.intervalId = null;
      }
    }

    tick() {
      const rem = Math.max(0, Math.ceil((this.endTimestamp - Date.now()) / 1000));
      if (rem !== this.remainingSec) {
        this.remainingSec = rem;
        if (rem <= 3 && rem > 0 && !this.muted) {
          playCue(540, 0.07, 1, 25);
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
            // Between rounds rest (e.g., 2 min)
            const rr = this.preset.roundRestSec || 120;
            this.phase = 'round-rest';
            this.remainingSec = rr;
            this.phaseTotalSec = rr;
            this.endTimestamp = Date.now() + rr * 1000;
            if (!this.muted) playCue(740, 0.15, 2, [80, 60, 80]);
            this.emit();
            return;
          }

          // Rest between exercises within round
          const er = this.preset.restSec || 30;
          this.phase = 'rest';
          this.remainingSec = er;
          this.phaseTotalSec = er;
          this.endTimestamp = Date.now() + er * 1000;
          if (!this.muted) playCue(720, 0.12, 2, [60, 50, 60]);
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
            this.emit();
            return;
          }
          this.currentRound++;
          this.remainingSec = this.preset.workSec;
          this.phaseTotalSec = this.preset.workSec;
          this.endTimestamp = Date.now() + this.remainingSec * 1000;
          if (!this.muted) playCue(920, 0.14, 2, [100]);
          this.emit();
        } else {
          this.currentRound++;
          this.phase = 'work';
          this.remainingSec = this.preset.workSec;
          this.phaseTotalSec = this.preset.workSec;
          this.endTimestamp = Date.now() + this.remainingSec * 1000;
          if (!this.muted) playCue(920, 0.14, 2, [100]);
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
          muted: this.muted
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