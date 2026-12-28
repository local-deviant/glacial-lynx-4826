// Original WebAudio sound: granite clicks, ice hiss while a stone runs,
// brush swishes while sweeping, and a soft chime when an end is counted.
// Everything is synthesised — the game ships no audio files.

export class CurlingAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideNodes = null;
  }

  ensureStarted() {
    if (this.ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  noiseBuffer(seconds = 1) {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, rate * seconds, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // Granite on granite: a short filtered click, louder for a harder hit.
  collision(strength) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.12);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2400 + strength * 1600;
    filter.Q.value = 6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12 + strength * 0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + 0.16);
  }

  // Continuous ice hiss under a running stone; call setSlideLevel each
  // frame with the stone's speed share, and stopSlide when it rests.
  startSlide() {
    if (!this.ctx || this.slideNodes) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(2);
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    this.slideNodes = { src, gain, filter };
  }

  setSlideLevel(speedShare, sweeping) {
    if (!this.slideNodes) return;
    const t = this.ctx.currentTime;
    const level = Math.min(0.16, speedShare * 0.16) + (sweeping ? 0.05 : 0);
    this.slideNodes.gain.gain.setTargetAtTime(level, t, 0.08);
    this.slideNodes.filter.frequency.setTargetAtTime(sweeping ? 2100 : 900, t, 0.08);
  }

  stopSlide() {
    if (!this.slideNodes) return;
    const { src, gain } = this.slideNodes;
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    setTimeout(() => { try { src.stop(); } catch { /* already stopped */ } }, 350);
    this.slideNodes = null;
  }

  release() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.18);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  // Two-note chime when an end is counted; brighter for a big end.
  endChime(points) {
    if (!this.ctx || this.muted) return;
    const base = points >= 3 ? 784 : 587;
    [base, base * 1.335].forEach((freq, i) => {
      const t = this.ctx.currentTime + i * 0.16;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }
}
