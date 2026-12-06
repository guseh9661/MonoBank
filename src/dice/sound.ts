// WebAudio 로 즉석에서 만드는 효과음 (외부 파일 없음)
type Wave = OscillatorType;

export class Sound {
  enabled = true;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private lastClack = 0;

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  private ok() { return this.enabled && this.ctx && this.master && this.ctx.state === 'running'; }

  tone(f0: number, f1: number, dur: number, type: Wave = 'sine', gain = 0.3, delay = 0) {
    if (!this.ok()) return;
    const c = this.ctx!, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master!);
    o.start(t); o.stop(t + dur + 0.05);
  }

  noise(dur: number, filter: BiquadFilterType, f0: number, f1: number, gain = 0.3, delay = 0, q = 1) {
    if (!this.ok()) return;
    const c = this.ctx!, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const fl = c.createBiquadFilter(); fl.type = filter; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.015, dur / 5));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(this.master!);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  clack(intensity: number) {
    const now = performance.now();
    if (now - this.lastClack < 35 || intensity < 1) return;
    this.lastClack = now;
    const g = Math.min(0.35, 0.04 + intensity * 0.025);
    this.noise(0.05, 'bandpass', 2600 + Math.random() * 1500, 1800, g, 0, 3);
    this.tone(900 + Math.random() * 400, 500, 0.04, 'triangle', g * 0.4);
  }

  play(name: string) {
    switch (name) {
      case 'throw': this.noise(0.35, 'bandpass', 400, 1800, 0.12, 0, 0.8); break;
      case 'pop': this.tone(400, 1100, 0.09, 'sine', 0.35); break;
      case 'poof': this.noise(0.45, 'lowpass', 2000, 200, 0.3); break;
      case 'boom': this.tone(110, 35, 0.6, 'sine', 0.6); this.noise(0.5, 'lowpass', 600, 80, 0.4); break;
      case 'thunder':
        this.noise(0.15, 'highpass', 3000, 1500, 0.5);
        this.noise(1.6, 'lowpass', 900, 60, 0.55, 0.05);
        this.tone(70, 30, 1.2, 'sine', 0.4, 0.05); break;
      case 'quack': for (const d of [0, 0.22]) { this.tone(340, 230, 0.13, 'sawtooth', 0.12, d); this.noise(0.12, 'bandpass', 1200, 900, 0.12, d, 5); } break;
      case 'step': this.tone(180, 120, 0.05, 'sine', 0.08); break;
      case 'meow': this.tone(480, 820, 0.18, 'triangle', 0.22); this.tone(820, 380, 0.3, 'triangle', 0.22, 0.18); break;
      case 'bonk': this.tone(260, 80, 0.2, 'sine', 0.55); this.noise(0.08, 'bandpass', 1500, 800, 0.4, 0, 2); break;
      case 'whoosh': this.noise(0.6, 'bandpass', 300, 2500, 0.25, 0, 1.5); break;
      case 'ding': this.tone(1320, 1320, 0.7, 'sine', 0.25); this.tone(1980, 1980, 0.6, 'sine', 0.12, 0.02); break;
      case 'double':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.25, i * 0.08));
        this.tone(1568, 1568, 0.5, 'sine', 0.15, 0.32); break;
      case 'fanfare':
        [523, 523, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, i === 5 ? 0.7 : 0.16, 'triangle', 0.28, [0, .12, .24, .36, .52, .7][i]));
        this.tone(262, 262, 1.2, 'sawtooth', 0.05, 0.7); break;
      case 'tick': this.tone(2200, 1800, 0.025, 'square', 0.06); break;
      case 'wobble':
        for (let i = 0; i < 10; i++) this.tone(600 + (i % 2) * 300, 700 + (i % 2) * 200, 0.12, 'sine', 0.1, i * 0.11); break;
      case 'magic': [880, 1175, 1397, 1760, 2349].forEach((f, i) => this.tone(f, f * 1.01, 0.25, 'sine', 0.14, i * 0.05)); break;
      case 'reverse': this.tone(1600, 200, 0.7, 'sawtooth', 0.08); this.noise(0.7, 'bandpass', 3000, 300, 0.15); break;
      case 'rumble': this.noise(1.4, 'lowpass', 220, 60, 0.6); this.tone(55, 40, 1.3, 'sine', 0.35); break;
      case 'strike': this.noise(0.25, 'bandpass', 1800, 900, 0.45, 0, 1.5); for (let i = 0; i < 5; i++) this.clackForce(i * 0.04); break;
      case 'aww': this.tone(620, 430, 0.45, 'sine', 0.2); break;
      case 'achoo':
        this.tone(330, 420, 0.35, 'triangle', 0.12);
        this.noise(0.28, 'highpass', 4000, 2500, 0.4, 0.38); break;
      case 'swallow': this.tone(300, 60, 0.9, 'sine', 0.3); this.noise(0.9, 'lowpass', 1200, 100, 0.25); break;
      case 'spit': this.tone(80, 500, 0.25, 'sine', 0.3); this.noise(0.2, 'bandpass', 800, 3000, 0.3); break;
      case 'clank': this.tone(900, 860, 0.35, 'square', 0.12); this.tone(1340, 1300, 0.3, 'sine', 0.12); break;
      case 'shimmer': for (let i = 0; i < 8; i++) this.tone(1400 + i * 180, 1500 + i * 180, 0.18, 'sine', 0.07, i * 0.04); break;
      case 'clash': this.noise(0.12, 'highpass', 5000, 3000, 0.4); this.tone(1800, 1200, 0.15, 'square', 0.08); break;
      case 'freeze': this.tone(1200, 100, 0.8, 'sine', 0.2); break;
      case 'unfreeze': this.tone(100, 1200, 0.6, 'sine', 0.2); break;
      case 'jingle':
        [784, 880, 988, 1175, 988, 1175, 1319, 1568].forEach((f, i) => this.tone(f, f, 0.18, 'triangle', 0.2, i * 0.15));
        [392, 494, 587, 784].forEach((f, i) => this.tone(f, f, 0.5, 'sine', 0.1, i * 0.3)); break;
      case 'slurp': this.tone(200, 900, 0.18, 'sine', 0.15); break;
    }
  }

  private clackForce(delay: number) {
    this.noise(0.05, 'bandpass', 2500 + Math.random() * 1500, 1800, 0.25, delay, 3);
  }
}
