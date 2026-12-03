// Efeitos sonoros sintetizados (WebAudio) — sem arquivos de áudio
export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.35;
    this.last = {};
  }
  ensure() {
    if (!this.enabled) return false;
    try {
      if (!this.ctx) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    } catch { return false; }
  }
  tone(freq, dur, { type = 'sine', vol = 0.3, slide = 0, delay = 0, attack = 0.005 } = {}) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, { vol = 0.2, freq = 1200, q = 1, delay = 0, type = 'bandpass' } = {}) {
    const c = this.ctx, t = c.currentTime + delay;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  }
  play(name) {
    if (!this.ensure()) return;
    const now = performance.now();
    const gap = { hit: 70, swing: 90, gold: 60 }[name] || 0;
    if (gap && now - (this.last[name] || 0) < gap) return;
    this.last[name] = now;
    switch (name) {
      case 'swing': this.noise(0.08, { vol: 0.08, freq: 2500, q: 0.7 }); break;
      case 'hit': this.noise(0.06, { vol: 0.12, freq: 900, q: 1.5 }); this.tone(140, 0.07, { type: 'square', vol: 0.04, slide: 0.6 }); break;
      case 'cast': this.noise(0.25, { vol: 0.12, freq: 1800, q: 0.8 }); this.tone(520, 0.22, { type: 'triangle', vol: 0.08, slide: 1.8 }); break;
      case 'ult': this.tone(180, 0.6, { type: 'sawtooth', vol: 0.08, slide: 2.5 }); this.noise(0.5, { vol: 0.15, freq: 600, q: 0.6 }); break;
      case 'lvl': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.25, { type: 'triangle', vol: 0.12, delay: i * 0.07 })); break;
      case 'gold': this.tone(1318, 0.08, { type: 'square', vol: 0.04 }); this.tone(1760, 0.12, { type: 'square', vol: 0.04, delay: 0.06 }); break;
      case 'buy': this.tone(880, 0.1, { type: 'triangle', vol: 0.1 }); this.tone(1320, 0.15, { type: 'triangle', vol: 0.1, delay: 0.08 }); break;
      case 'kill': [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.35, { type: 'sawtooth', vol: 0.06, delay: i * 0.09 })); break;
      case 'kill2': this.tone(330, 0.3, { type: 'triangle', vol: 0.08 }); this.tone(440, 0.3, { type: 'triangle', vol: 0.06, delay: 0.1 }); break;
      case 'death': this.tone(220, 0.9, { type: 'sawtooth', vol: 0.1, slide: 0.4 }); this.tone(110, 1.2, { type: 'sine', vol: 0.15, slide: 0.5 }); break;
      case 'ann': this.tone(196, 1.4, { type: 'sine', vol: 0.15, attack: 0.02 }); this.tone(294, 1.2, { type: 'sine', vol: 0.08, attack: 0.02 }); break;
      case 'blink': this.tone(900, 0.18, { type: 'sine', vol: 0.1, slide: 2 }); break;
      case 'ping': this.tone(1200, 0.12, { vol: 0.1 }); this.tone(1600, 0.15, { vol: 0.08, delay: 0.1 }); break;
      case 'recall': this.tone(440, 1.2, { type: 'sine', vol: 0.06, slide: 1.5, attack: 0.3 }); break;
      case 'struct': this.noise(1.2, { vol: 0.3, freq: 300, q: 0.5, type: 'lowpass' }); this.tone(80, 1.2, { type: 'sawtooth', vol: 0.1, slide: 0.5 }); break;
    }
  }
}
