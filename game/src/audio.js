// Rooftop Rumble — synthesized WebAudio: 8 SFX plus a 116 BPM
// bass-and-hat music loop. No audio files; everything is generated.
// Methods use this.ctx / this.master / this.noiseBuf dynamically so the
// audio test can render them through an OfflineAudioContext.

const STEP = 60 / 116 / 2; // one 8th note at 116 BPM
const BASS_LINE = [55.0, 55.0, 65.41, 55.0, 49.0, 55.0, 73.42, 82.41];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.muted = false;
    this.playing = false;
    this.stepIndex = 0;
    this.nextStepTime = 0;
  }

  // Build a real AudioContext lazily (needs a user gesture in browsers).
  ensure() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.4);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  // --- helpers ------------------------------------------------------------
  _tone(freq, dur, type, gain, when = 0, slideTo = 0) {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise(dur, gain, when = 0, filterType = 'bandpass', filterFreq = 1200) {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t0 = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  // --- SFX ----------------------------------------------------------------
  punch() {
    this._tone(160, 0.12, 'sine', 0.5, 0, 55);
    this._noise(0.08, 0.35, 0, 'lowpass', 900);
  }

  block() {
    this._tone(220, 0.08, 'square', 0.22);
    this._noise(0.05, 0.18, 0, 'highpass', 1800);
  }

  parry() {
    // Metallic 'ting': two high sines plus a bright noise splash.
    this._tone(1568, 0.28, 'sine', 0.3);
    this._tone(2093, 0.22, 'sine', 0.2);
    this._noise(0.12, 0.2, 0, 'highpass', 3200);
  }

  whoosh() {
    // A rising band of noise, loud enough to clear the noise floor.
    // (The first version sat at peak 0.04 and failed the audio test;
    // the 0.34 gain below is what the render check measured.)
    this._noise(0.22, 0.34, 0, 'bandpass', 900);
    this._noise(0.18, 0.22, 0.03, 'bandpass', 2200);
  }

  bell() {
    this._tone(880, 0.5, 'sine', 0.3);
    this._tone(1318, 0.35, 'sine', 0.14);
  }

  ko() {
    this._tone(90, 0.5, 'sine', 0.55, 0, 38);
    this._noise(0.3, 0.4, 0, 'lowpass', 500);
  }

  special() {
    this._tone(220, 0.3, 'sawtooth', 0.22, 0, 880);
    this._noise(0.2, 0.18, 0, 'bandpass', 1600);
  }

  uiClick() {
    this._tone(660, 0.06, 'square', 0.16);
  }

  // --- music --------------------------------------------------------------
  _bassNote(freq, when) {
    this._tone(freq, STEP * 0.95, 'triangle', 0.32, when);
    this._tone(freq / 2, STEP * 0.95, 'sine', 0.2, when);
  }

  _hat(when, gain) {
    this._noise(0.05, gain, when, 'highpass', 6000);
  }

  startMusic() {
    this.ensure();
    if (!this.ctx || this.playing) return;
    this.playing = true;
    this.stepIndex = 0;
    this.nextStepTime = this.ctx.currentTime + 0.05;
  }

  stopMusic() {
    this.playing = false;
  }

  // Schedule any steps whose time has come (called once per frame).
  update() {
    if (!this.playing || !this.ctx) return;
    while (this.nextStepTime <= this.ctx.currentTime + 0.12) {
      const s = this.stepIndex % 8;
      const when = Math.max(0, this.nextStepTime - this.ctx.currentTime);
      this._bassNote(BASS_LINE[s], when);
      this._hat(when, s % 2 === 1 ? 0.1 : 0.05);
      this.stepIndex++;
      this.nextStepTime += STEP;
    }
  }
}
