// audio.js — all sound is synthesised with WebAudio: engine hum tied to throttle,
// wind noise tied to airspeed, and short chimes for rings, fuel, damage and landing.
// No audio files, no network: everything is oscillators and filtered noise buffers.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.muted = false;
  }

  // Browsers only allow audio after a user gesture, so main.js calls this on
  // the first key press or click. Safe to call repeatedly.
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;

    // Engine: two detuned sawtooths through a lowpass, pitch follows throttle.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const engineSub = ctx.createOscillator();
    engineSub.type = 'triangle';
    engineSub.frequency.value = 28;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(engineFilter);
    engineSub.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(ctx.destination);
    this.engineOsc.start();
    engineSub.start();
    this.engineSub = engineSub;

    // Wind: looping white noise through a bandpass, loudness follows airspeed.
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noise;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;
    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(ctx.destination);
    windSrc.start();
  }

  // Called every frame while flying; silent on menus and when muted.
  update(throttle, speedKnots, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const engineLevel = flying && !this.muted ? 0.025 + throttle * 0.05 : 0;
    const windLevel = flying && !this.muted ? Math.max(0, (speedKnots - 70) / 160) * 0.05 : 0;
    this.engineGain.gain.setTargetAtTime(engineLevel, t, 0.12);
    this.windGain.gain.setTargetAtTime(windLevel, t, 0.2);
    this.engineOsc.frequency.setTargetAtTime(48 + throttle * 95, t, 0.1);
    this.engineSub.frequency.setTargetAtTime(24 + throttle * 48, t, 0.1);
  }

  tone(freq, dur, type = 'sine', vol = 0.12, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t0 = ctx.currentTime + when;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  ringChime(combo) {
    const base = 660 + Math.min(combo, 8) * 55;
    this.tone(base, 0.18, 'sine', 0.14);
    this.tone(base * 1.5, 0.28, 'sine', 0.1, 0.07);
  }

  fuelPickup() {
    this.tone(392, 0.12, 'triangle', 0.13);
    this.tone(587, 0.2, 'triangle', 0.13, 0.09);
  }

  damageThud() {
    this.tone(110, 0.3, 'square', 0.16, 0, 45);
    this.tone(70, 0.4, 'sine', 0.2, 0, 32);
  }

  stallWarning() {
    this.tone(880, 0.12, 'square', 0.05);
    this.tone(880, 0.12, 'square', 0.05, 0.16);
  }

  missionFanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.13, i * 0.13));
  }

  landingChime() {
    [392, 523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.4, 'sine', 0.12, i * 0.14));
  }

  crashBoom() {
    this.tone(90, 0.9, 'sawtooth', 0.22, 0, 28);
    this.tone(55, 1.1, 'sine', 0.26, 0.05, 24);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
