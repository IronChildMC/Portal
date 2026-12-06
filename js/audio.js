// Sonido 100 % procedural con Web Audio (sin ficheros de audio).
export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.6;
    this.hum = null;
  }

  // Debe llamarse tras un gesto del usuario.
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    this._noiseBuf = this._makeNoise();
    this._startHum();
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  _makeNoise() {
    const len = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  _startHum() {
    const c = this.ctx;
    const g = c.createGain();
    g.gain.value = 0.035;
    const o1 = c.createOscillator();
    const o2 = c.createOscillator();
    o1.type = 'sine'; o1.frequency.value = 55;
    o2.type = 'sine'; o2.frequency.value = 82.6;
    o1.connect(g); o2.connect(g);
    g.connect(this.master);
    o1.start(); o2.start();
    this.hum = g;
  }

  tone(f0, f1, dur, type = 'sine', gain = 0.25, delay = 0) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  noise(dur, f0, f1, gain = 0.25, q = 1) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this._noiseBuf;
    const filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.Q.value = q;
    filt.frequency.setValueAtTime(f0, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.05);
  }

  shoot(slot) { this.tone(slot === 0 ? 520 : 760, slot === 0 ? 1100 : 1500, 0.18, 'triangle', 0.18); }
  open(slot) {
    this.tone(slot === 0 ? 300 : 420, slot === 0 ? 700 : 900, 0.35, 'sine', 0.22);
    this.noise(0.3, 900, 3000, 0.08, 2);
  }
  fizzle() { this.noise(0.22, 2500, 300, 0.2, 0.8); this.tone(180, 60, 0.18, 'sawtooth', 0.08); }
  teleport() { this.noise(0.28, 400, 2200, 0.28, 0.9); this.tone(220, 520, 0.22, 'sine', 0.12); }
  pickup() { this.tone(300, 500, 0.1, 'square', 0.08); }
  drop() { this.tone(240, 140, 0.1, 'square', 0.08); }
  button(on) { this.tone(on ? 700 : 420, on ? 900 : 300, 0.12, 'square', 0.12); }
  door() { this.noise(0.7, 180, 90, 0.3, 0.6); this.tone(90, 60, 0.6, 'sawtooth', 0.1); }
  death() { this.tone(160, 35, 0.45, 'sawtooth', 0.25); this.noise(0.4, 300, 60, 0.25, 0.7); }
  win() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.3, 'triangle', 0.2, i * 0.11));
  }
  land(strength) { this.tone(110, 50, 0.12, 'sine', Math.min(0.3, 0.05 + strength * 0.01)); }
}
