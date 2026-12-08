// Kickoff Cup — sound: every effect is synthesized with WebAudio, no files.
// One job: kicks, whistles, crowd cheers and UI clicks from oscillators.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.crowdLevel = 0; // 0..1 background murmur, rises after goals
  }

  // Browsers only allow audio after a user gesture; call from a key/click.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.startCrowdBed();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  // A low looped noise bed: the crowd murmur that never fully stops.
  startCrowdBed() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0.015;
    src.connect(filter).connect(this.crowdGain).connect(this.master);
    src.start();
  }

  setCrowd(level) {
    this.crowdLevel = level;
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.linearRampToValueAtTime(
        0.015 + level * 0.05, this.ctx.currentTime + 0.4,
      );
    }
  }

  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, vol, filterFreq) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq || 1200;
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
  }

  kick(power) {
    this.tone(150, 0.09, 'sine', 0.5, 60);
    this.noise(0.06, 0.25 * (power || 1), 900);
  }

  pass() {
    this.tone(220, 0.06, 'triangle', 0.3, 140);
  }

  whistle(blasts) {
    for (let i = 0; i < (blasts || 1); i++) {
      setTimeout(() => this.tone(2350, 0.28, 'square', 0.12, 2100), i * 320);
    }
  }

  // The crowd erupts: a swell of noise plus a rising cheer tone.
  cheer() {
    this.noise(1.6, 0.6, 1000);
    this.noise(1.2, 0.4, 2400);
    this.tone(520, 0.9, 'sawtooth', 0.06, 780);
    this.setCrowd(1);
    setTimeout(() => this.setCrowd(0.25), 3500);
  }

  groan() {
    this.noise(0.8, 0.25, 500);
  }

  click() {
    this.tone(660, 0.05, 'square', 0.12);
  }

  save() {
    this.tone(300, 0.12, 'sine', 0.4, 90);
    this.noise(0.25, 0.3, 700);
  }

  // Short goal-horn fanfare: three rising notes.
  fanfare() {
    const notes = [523, 659, 784];
    notes.forEach((f, i) => setTimeout(() => this.tone(f, 0.35, 'triangle', 0.3), i * 130));
  }
}
