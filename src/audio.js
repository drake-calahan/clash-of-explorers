// Audio WebAudio synthétisé (zéro fichier, zéro dépendance).
// Blips, whooshs, impacts, cors, carillons. Limitation de débit anti-cacophonie.

// Horizontal projection follows the same yaw convention as the tactical camera.
export function contactMix(camera, point, material) {
  const x = point.x - camera.target.x, z = point.z - camera.target.z;
  const lateral = x * Math.cos(camera.yaw) - z * Math.sin(camera.yaw);
  const scale = Math.max(5, camera.distance * .52);
  return {
    material, pan: Math.max(-.9, Math.min(.9, lateral / scale)),
    level: 1 / (1 + (Math.hypot(x, z) / (scale * 1.65)) ** 2),
  };
}

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastPlay = {};
    this.contacts = new Set();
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

  _contact(opts, duration) {
    // Drop distant sounds before allocating nodes. UI and alarms have their own bus.
    if (this.contacts.size >= 8 || !this.ensure()) return null;
    const gain = this.ctx.createGain();
    gain.gain.value = opts.level ?? 1;
    const pan = this.ctx.createStereoPanner?.();
    if (pan) {
      pan.pan.value = opts.pan ?? 0;
      gain.connect(pan);
      pan.connect(this.masterGain);
    } else gain.connect(this.masterGain);
    this.contacts.add(gain);
    setTimeout(() => {
      gain.disconnect();
      pan?.disconnect();
      this.contacts.delete(gain);
    }, duration);
    return gain;
  }

  tone({ bus, freq = 440, freqEnd = null, dur = 0.1, type = 'square', gain = 0.08, delay = 0 }) {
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
    g.connect(bus || this.masterGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise({ bus, dur = 0.08, gain = 0.06, freq = 2000, q = 1, delay = 0, type = 'bandpass' }) {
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
    g.connect(bus || this.masterGain);
    src.start(t0);
  }

  // Joue un son pour un type d'event de simulation
  playEvent(type, opts = {}) {
    if (this.muted) return;
    switch (type) {
      case 'shot':
      case 'swing':
      case 'hit':
      case 'impact': {
        if (opts.level < .06 || !this._throttle(type, {shot:60,swing:90,hit:70,impact:80}[type])) return;
        const bus = this._contact(opts, 260);
        if (!bus) return;
        if (type === 'shot' || type === 'swing') {
          const shot = type === 'shot';
          this.noise({ bus, dur: shot ? .05 : .09, gain: .035, freq: shot ? 3200 : 900, q: shot ? 2 : .8 });
          return;
        }
        const heavy = type === 'impact';
        this.tone({ bus, freq: heavy ? 110 : 160, freqEnd: 50, dur: heavy ? .14 : .09, type: 'sine', gain: .09 });
        switch (opts.material) {
          case 'steel':
            this.noise({ bus, dur: .04, gain: .065, freq: 4900 });
            this.tone({ bus, freq: 1940, freqEnd: 1840, dur: .17, type: 'sine', gain: .028 });
            break;
          case 'wood':
            this.noise({ bus, dur: .11, gain: .11, freq: 660, q: 1.8 });
            this.noise({ bus, dur: .045, gain: .05, freq: 1280, delay: .022 });
            break;
          case 'water':
            this.noise({ bus, dur: .18, gain: .08, freq: 1850, q: .6 });
            this.noise({ bus, dur: .1, gain: .04, freq: 5300, delay: .05 });
            break;
          case 'fire':
            this.noise({ bus, dur: .2, gain: .16, freq: 410, type: 'lowpass' });
            this.noise({ bus, dur: .035, gain: .07, freq: 2850 });
            break;
          default:
            this.noise({ bus, dur: .055, gain: .055, freq: heavy ? 370 : 520 });
        }
        break;
      }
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
