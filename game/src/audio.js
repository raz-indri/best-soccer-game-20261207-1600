// audio.js — all sound is synthesized with WebAudio: no audio files, no network.
// Whistle, boot thump, crowd roar and UI clicks are built from oscillators + noise.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.cheerNodes = null;
  }

  // Must be called from a user gesture at least once; afterwards it is a no-op.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch (e) {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    } catch (e) { /* headless or blocked: stay silent */ }
  }

  noise(dur, vol, filterFreq) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = filterFreq || 900;
      f.Q.value = 0.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(t0);
    } catch (e) { /* stay silent */ }
  }

  click() { this.tone(660, 0.07, 'triangle', 0.18); }
  kick(power) {
    this.noise(0.09, 0.25 + 0.35 * power, 300);
    this.tone(150, 0.1, 'sine', 0.3, 60);
  }
  bounce() { this.tone(220, 0.06, 'sine', 0.12, 110); }
  whistle(long) {
    const blow = (at, dur) => {
      if (!this.ctx || this.muted) return;
      try {
        const t0 = this.ctx.currentTime + at;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'square';
        o.frequency.setValueAtTime(2350, t0);
        o.frequency.setValueAtTime(2100, t0 + dur * 0.5);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.02);
        g.gain.setValueAtTime(0.12, t0 + dur - 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        o.connect(g);
        g.connect(this.master);
        o.start(t0);
        o.stop(t0 + dur + 0.02);
      } catch (e) { /* stay silent */ }
    };
    if (long) { blow(0, 0.35); blow(0.4, 0.35); blow(0.8, 0.8); }
    else blow(0, 0.45);
  }
  cheer(big) {
    // A crowd roar: filtered noise swell that lasts a couple of seconds.
    this.noise(big ? 2.6 : 1.4, big ? 0.5 : 0.28, 1100);
    this.tone(392, 0.5, 'triangle', 0.06, 523);
  }
  goalHorn() {
    this.tone(220, 0.9, 'sawtooth', 0.16, 220);
    this.tone(277, 0.9, 'sawtooth', 0.12, 277);
    this.cheer(true);
  }
}
