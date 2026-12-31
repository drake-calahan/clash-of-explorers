// Audio WebAudio synthétisé (zéro fichier, zéro dépendance).
// Blips, whooshs, impacts, cors, carillons. Limitation de débit anti-cacophonie.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastPlay = {};
    this.masterGain = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.5;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  setMuted(m) {
    this.muted = m;
    if (this.masterGain) this.masterGain.gain.value = m ? 0 : 0.5;
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _throttle(key, minGapMs) {
    const now = performance.now();
    if (this.lastPlay[key] && now - this.lastPlay[key] < minGapMs) return false;
    this.lastPlay[key] = now;
    return true;
  }

  tone({ freq = 440, freqEnd = null, dur = 0.1, type = 'square', gain = 0.08, delay = 0 }) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise({ dur = 0.08, gain = 0.06, freq = 2000, q = 1, delay = 0, type = 'bandpass' }) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t0);
  }

  // Joue un son pour un type d'event de simulation
  playEvent(type, opts = {}) {
    if (this.muted) return;
    switch (type) {
      case 'shot':
        if (!this._throttle('shot', 60)) return;
        this.noise({ dur: 0.05, gain: 0.025, freq: 3200, q: 2 });
        break;
      case 'swing':
        if (!this._throttle('swing', 90)) return;
        this.noise({ dur: 0.09, gain: 0.03, freq: 900, q: 0.8 });
        break;
      case 'hit':
        if (!this._throttle('hit', 70)) return;
        this.tone({ freq: 160, freqEnd: 60, dur: 0.09, type: 'sine', gain: 0.09 });
        this.noise({ dur: 0.05, gain: 0.03, freq: 500 });
        break;
      case 'impact':
        if (!this._throttle('impact', 80)) return;
        this.tone({ freq: 110, freqEnd: 45, dur: 0.14, type: 'sine', gain: 0.1 });
        break;
      case 'death':
        if (!this._throttle('death', 120)) return;
        this.tone({ freq: 220, freqEnd: 70, dur: 0.25, type: 'sawtooth', gain: 0.05 });
        break;
      case 'building_placed':
        this.tone({ freq: 300, dur: 0.08, type: 'square', gain: 0.05 });
        this.noise({ dur: 0.12, gain: 0.04, freq: 700 });
        break;
      case 'building_complete':
        this.tone({ freq: 523, dur: 0.12, type: 'triangle', gain: 0.07 });
        this.tone({ freq: 784, dur: 0.18, type: 'triangle', gain: 0.07, delay: 0.1 });
        break;
      case 'unit_trained':
        if (opts.owner !== 1) return;
        if (!this._throttle('trained', 150)) return;
        this.tone({ freq: 660, dur: 0.07, type: 'square', gain: 0.04 });
        break;
      case 'deposit':
        if (opts.owner !== 1) return;
        if (!this._throttle('deposit', 200)) return;
        this.tone({ freq: 1180, dur: 0.05, type: 'sine', gain: 0.035 });
        this.tone({ freq: 1560, dur: 0.06, type: 'sine', gain: 0.03, delay: 0.05 });
        break;
      case 'rout':
        this.tone({ freq: 400, freqEnd: 180, dur: 0.5, type: 'sawtooth', gain: 0.06 });
        break;
      case 'ambush':
        this.tone({ freq: 880, freqEnd: 220, dur: 0.3, type: 'sawtooth', gain: 0.08 });
        this.noise({ dur: 0.2, gain: 0.06, freq: 2500 });
        break;
      case 'alert':
        this.tone({ freq: 740, dur: 0.12, type: 'square', gain: 0.06 });
        this.tone({ freq: 740, dur: 0.12, type: 'square', gain: 0.06, delay: 0.18 });
        break;
      case 'error':
        this.tone({ freq: 140, dur: 0.12, type: 'square', gain: 0.05 });
        break;
      case 'game_over_victory':
        [523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.08, delay: i * 0.16 }));
        break;
      case 'game_over_defeat':
        [392, 330, 262, 196].forEach((f, i) => this.tone({ freq: f, dur: 0.4, type: 'sawtooth', gain: 0.06, delay: i * 0.22 }));
        break;
      case 'respawn':
        this.tone({ freq: 300, freqEnd: 900, dur: 0.4, type: 'sine', gain: 0.07 });
        break;
      case 'click':
        this.tone({ freq: 900, dur: 0.03, type: 'square', gain: 0.025 });
        break;
    }
  }
}
