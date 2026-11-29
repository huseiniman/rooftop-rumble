// audio.js — synthesized WebAudio sound effects and a music loop.
// No audio files: every sound is built from oscillators and filtered noise,
// so the game loads nothing over the network. The context is created lazily
// on the first user gesture and every call is guarded, so a headless run
// without audio never throws.

const BPM = 116;
const STEP_SECONDS = 60 / BPM / 2; // 8th-note steps
// One bar of bass: A1 A1 C2 A1 G1 A1 D2 E2.
const BASS_LINE = [55.0, 55.0, 65.41, 55.0, 49.0, 55.0, 73.42, 82.41];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.muted = false;
    this.musicOn = false;
    this.nextStepTime = 0;
    this.stepIndex = 0;
  }

  /** Create the context (call from a key/pointer handler). Safe to call often. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      const len = Math.floor(this.ctx.sampleRate * 0.4);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.nextStepTime = this.ctx.currentTime + 0.1;
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setValueAtTime(muted ? 0 : 0.5, this.ctx.currentTime);
    }
  }

  _tone(freq, dur, type, vol, slideTo = null, delay = 0) {
    if (!this.ctx || !this.master) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch { /* audio is decoration, never fatal */ }
  }

  _noise(dur, vol, filterFreq, delay = 0, type = 'bandpass') {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = filterFreq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    } catch { /* audio is decoration, never fatal */ }
  }

  punch() {
    this._noise(0.09, 0.5, 900, 0, 'lowpass');
    this._tone(160, 0.12, 'sine', 0.55, 55);
  }

  block() {
    this._tone(720, 0.07, 'square', 0.16, 480);
    this._noise(0.05, 0.18, 3200, 0, 'highpass');
  }

  /** Bright metallic "ting" for a successful parry. */
  parry() {
    this._tone(1568, 0.16, 'square', 0.14, 1568);
    this._tone(2093, 0.22, 'sine', 0.2, 2093);
    this._noise(0.08, 0.2, 5200, 0, 'highpass');
  }

  whoosh() {
    // Louder than the first draft: the attack/jump whoosh was rendering
    // barely above the noise floor in the OfflineAudioContext check.
    this._noise(0.16, 0.34, 1400, 0, 'bandpass');
  }

  bell() {
    this._tone(880, 0.5, 'sine', 0.3);
    this._tone(1318, 0.35, 'sine', 0.16, null, 0.02);
  }

  ko() {
    this._noise(0.5, 0.6, 300, 0, 'lowpass');
    this._tone(90, 0.6, 'sine', 0.6, 32);
    this._tone(1180, 0.4, 'sine', 0.2, 590, 0.05);
  }

  special() {
    this._tone(220, 0.28, 'sawtooth', 0.22, 880);
    this._noise(0.2, 0.16, 2400, 0, 'bandpass');
  }

  uiClick() {
    this._tone(660, 0.06, 'square', 0.12);
  }

  startMusic() {
    this.ensure();
    this.musicOn = true;
  }

  stopMusic() {
    this.musicOn = false;
  }

  /** Schedule bass + hat steps ahead of the playhead. Call once per frame. */
  update() {
    if (!this.ctx || !this.musicOn || this.muted) return;
    try {
      while (this.nextStepTime < this.ctx.currentTime + 0.18) {
        const step = this.stepIndex % 8;
        const t0 = this.nextStepTime;
        const delay = Math.max(0, t0 - this.ctx.currentTime);
        // Bass note on every step.
        this._bassNote(BASS_LINE[step], delay);
        // Hat tick on every step, louder on the off-beats.
        this._hat(delay, step % 2 === 1 ? 0.1 : 0.05);
        this.nextStepTime += STEP_SECONDS;
        this.stepIndex++;
      }
    } catch { /* scheduling hiccups are not fatal */ }
  }

  _bassNote(freq, delay) {
    if (!this.ctx || !this.master) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.22, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + STEP_SECONDS * 0.95);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + STEP_SECONDS);
    } catch { /* ignore */ }
  }

  _hat(delay, vol) {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 7000;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.04);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t0);
      src.stop(t0 + 0.05);
    } catch { /* ignore */ }
  }
}
