// Prism Breaker sound: every effect is synthesized with WebAudio oscillators —
// no audio files, no samples. The context is created lazily on the first user
// gesture, as browsers require, and M toggles a master mute.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, seconds, { type = 'square', volume = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  paddleBounce() { this.tone(210, 0.07, { type: 'square', volume: 0.12 }); }
  wallBounce() { this.tone(160, 0.05, { type: 'square', volume: 0.08 }); }
  laserShot() { this.tone(880, 0.09, { type: 'sawtooth', volume: 0.07, slideTo: 220 }); }

  // The break chirp climbs with the rally combo, so a hot streak sounds hotter.
  brickBreak(combo) {
    const base = 340 + Math.min(combo, 12) * 45;
    this.tone(base, 0.08, { type: 'square', volume: 0.13 });
    this.tone(base * 1.5, 0.1, { type: 'square', volume: 0.09, delay: 0.03 });
  }

  brickCrack() { this.tone(140, 0.06, { type: 'triangle', volume: 0.14 }); }
  explosion() {
    this.tone(220, 0.28, { type: 'sawtooth', volume: 0.16, slideTo: 40 });
    this.tone(90, 0.3, { type: 'square', volume: 0.12, slideTo: 30, delay: 0.02 });
  }

  powerUp() {
    this.tone(523, 0.09, { type: 'square', volume: 0.12 });
    this.tone(784, 0.12, { type: 'square', volume: 0.12, delay: 0.07 });
  }

  loseBall() { this.tone(320, 0.4, { type: 'sawtooth', volume: 0.14, slideTo: 60 }); }

  waveClear() {
    [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.14, { type: 'square', volume: 0.12, delay: i * 0.09 }));
  }

  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', volume: 0.14, delay: i * 0.16 }));
  }

  launch() { this.tone(300, 0.12, { type: 'square', volume: 0.1, slideTo: 620 }); }
}
