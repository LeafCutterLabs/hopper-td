class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone({ freq = 440, endFreq = null, duration = 0.08, type = 'triangle', gain = 0.06 }) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  placeTower() {
    this.playTone({ freq: 280, endFreq: 520, duration: 0.11, type: 'triangle', gain: 0.08 });
  }

  upgradeTower() {
    this.playTone({ freq: 420, endFreq: 780, duration: 0.14, type: 'sine', gain: 0.08 });
    setTimeout(() => {
      this.playTone({ freq: 620, endFreq: 980, duration: 0.12, type: 'triangle', gain: 0.06 });
    }, 60);
  }

  loadHopper() {
    this.playTone({ freq: 340, endFreq: 460, duration: 0.06, type: 'square', gain: 0.04 });
  }

  // Musical step-sequencer beat clock pulse (subtle kick on 0/4 in 8-step bar, crisp tick on off-beats)
  seqBeatPulse(beatIndex, hasUnits = false) {
    const isDownbeat = beatIndex % 4 === 0;
    if (isDownbeat) {
      this.playTone({
        freq: hasUnits ? 135 : 110,
        endFreq: 48,
        duration: 0.11,
        type: 'sine',
        gain: hasUnits ? 0.085 : 0.045,
      });
    } else {
      this.playTone({
        freq: hasUnits ? 760 : 620,
        endFreq: 420,
        duration: 0.032,
        type: 'triangle',
        gain: hasUnits ? 0.035 : 0.018,
      });
    }
  }

  // Lane-pitched harmonic synth note per unit type (pentatonic chord across North/Center/South!)
  seqUnitNote(unitId, lane, isPreview = false) {
    // Lane 0 (North) = High, Lane 1 (Center) = Mid, Lane 2 (South) = Low
    const scaleByUnit = {
      striker: [659.25, 523.25, 392.0], // E5, C5, G4 — bright pluck
      breaker: [587.33, 440.0, 329.63], // D5, A4, E4 — crisp chime
      bulwark: [261.63, 196.0, 146.83], // C4, G3, D3 — warm bass hit
    };
    const waveType = unitId === 'striker' ? 'triangle' : unitId === 'breaker' ? 'sine' : 'sawtooth';
    const freqs = scaleByUnit[unitId] || scaleByUnit.striker;
    const freq = freqs[Math.max(0, Math.min(2, lane))];
    const gain = isPreview ? 0.05 : unitId === 'bulwark' ? 0.055 : 0.065;
    const duration = unitId === 'bulwark' ? 0.15 : 0.11;
    this.playTone({
      freq,
      endFreq: unitId === 'bulwark' ? freq * 0.88 : freq * 1.01,
      duration,
      type: waveType,
      gain,
    });
  }

  launchHopper() {
    this.playTone({ freq: 180, endFreq: 640, duration: 0.22, type: 'sawtooth', gain: 0.07 });
  }

  shootPulse() {
    this.playTone({ freq: 780, endFreq: 320, duration: 0.045, type: 'triangle', gain: 0.025 });
  }

  shootMortar() {
    this.playTone({ freq: 160, endFreq: 55, duration: 0.14, type: 'sawtooth', gain: 0.045 });
  }

  shootPrism() {
    this.playTone({ freq: 920, endFreq: 640, duration: 0.09, type: 'sine', gain: 0.03 });
  }

  unitKill() {
    this.playTone({ freq: 520, endFreq: 860, duration: 0.06, type: 'sine', gain: 0.03 });
  }

  clashHit(isCounter) {
    this.playTone({
      freq: isCounter ? 660 : 280,
      endFreq: isCounter ? 980 : 180,
      duration: isCounter ? 0.08 : 0.05,
      type: isCounter ? 'triangle' : 'square',
      gain: isCounter ? 0.045 : 0.025,
    });
  }

  roundStart() {
    this.playTone({ freq: 320, endFreq: 540, duration: 0.14, type: 'triangle', gain: 0.08 });
    setTimeout(() => {
      this.playTone({ freq: 540, endFreq: 760, duration: 0.16, type: 'sine', gain: 0.07 });
    }, 80);
  }

  roundClear() {
    this.playTone({ freq: 523, duration: 0.12, type: 'sine', gain: 0.06 });
    setTimeout(() => {
      this.playTone({ freq: 659, duration: 0.15, type: 'sine', gain: 0.06 });
    }, 90);
  }

  coreHit(isPlayer) {
    this.playTone({
      freq: isPlayer ? 150 : 320,
      endFreq: isPlayer ? 65 : 190,
      duration: 0.24,
      type: 'sawtooth',
      gain: 0.09,
    });
  }

  gameOver(won) {
    const notes = won ? [440, 554, 659, 880] : [330, 294, 247, 196];
    notes.forEach((n, i) => {
      setTimeout(() => {
        this.playTone({ freq: n, duration: 0.22, type: 'triangle', gain: 0.08 });
      }, i * 110);
    });
  }
}

export const sfx = new SoundEngine();
