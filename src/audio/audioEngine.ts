export type BgmMode = 'idle' | 'battle' | 'boss';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private lastPlayed = new Map<string, number>();
  private xpStreak = 0;
  private lastXpTime = 0;

  muted = false;
  bgmEnabled = true;
  bgmMode: BgmMode = 'idle';

  init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 16;
    comp.ratio.value = 10;

    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.34;
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 1.0;
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = this.bgmEnabled ? 0.22 : 0;

    this.sfxGain.connect(this.master);
    this.bgmGain.connect(this.master);
    this.master.connect(comp);
    comp.connect(this.ctx.destination);
    this.startBgmScheduler();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.34;
    return this.muted;
  }

  toggleBgm(): boolean {
    this.bgmEnabled = !this.bgmEnabled;
    if (this.bgmGain) this.bgmGain.gain.value = this.bgmEnabled ? 0.22 : 0;
    return this.bgmEnabled;
  }

  setBgmMode(mode: BgmMode): void {
    this.bgmMode = mode;
  }

  private startBgmScheduler(): void {
    if (this.bgmTimer !== null) return;
    const battleBass = [73.42, 73.42, 0, 73.42, 87.31, 0, 98.0, 87.31, 65.41, 65.41, 0, 65.41, 87.31, 98.0, 110.0, 98.0];
    const battleLead = [293.66, 0, 349.23, 0, 440.0, 392.0, 349.23, 0, 329.63, 0, 392.0, 440.0, 523.25, 0, 440.0, 392.0];
    const bossBass = [65.41, 65.41, 73.42, 65.41, 82.41, 65.41, 98.0, 87.31, 65.41, 65.41, 98.0, 87.31, 110.0, 103.83, 98.0, 87.31];
    const bossLead = [523.25, 0, 493.88, 523.25, 587.33, 0, 659.25, 587.33, 523.25, 440.0, 523.25, 0, 659.25, 698.46, 659.25, 587.33];

    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
      if (this.bgmMode === 'idle') return;
      const s = this.bgmStep % 16;
      const bar = Math.floor(this.bgmStep / 16) % 4;
      const isBoss = this.bgmMode === 'boss';
      const bass = isBoss ? bossBass : battleBass;
      const lead = isBoss ? bossLead : battleLead;

      if (s % 4 === 0 || (isBoss && s === 14)) this.bgmTone('sine', 135, 38, 0.095, 0.4);
      if (s % 2 === 1) this.bgmNoise(0.025, s % 4 === 3 ? 0.08 : 0.04, 6500);
      if (s === 4 || s === 12) this.bgmNoise(0.08, 0.14, 1800);
      if (bass[s] > 0) this.bgmTone('sawtooth', bass[s], bass[s] * 0.99, 0.095, 0.2);
      if (lead[s] > 0 && (bar % 2 === 1 || isBoss)) {
        const oct = bar === 3 ? 1.5 : 1.0;
        this.bgmTone('square', lead[s] * oct, lead[s] * oct, 0.09, 0.12);
      }
      this.bgmStep++;
    }, 112);
  }

  private bgmTone(type: OscillatorType, f1: number, f2: number, dur: number, vol: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, t);
    if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.bgmGain);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  private bgmNoise(dur: number, vol: number, freq: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.bgmGain);
    src.start(t);
    src.stop(t + dur + 0.01);
  }

  private canPlay(key: string, minGapMs = 30): boolean {
    if (this.muted) return false;
    this.init();
    if (!this.ctx) return false;
    const now = performance.now();
    const prev = this.lastPlayed.get(key) ?? 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private tone(type: OscillatorType, f1: number, f2: number, dur: number, vol = 0.2, delay = 0): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f1), t);
    if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  private noise(dur: number, vol = 0.16, freq = 1600, type: BiquadFilterType = 'bandpass', delay = 0): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.01);
  }

  play(name: string): void {
    const j = 0.92 + Math.random() * 0.16;
    switch (name) {
      case 'shoot':
        if (!this.canPlay('shoot', 36)) return;
        this.tone('square', 760 * j, 220 * j, 0.065, 0.13);
        this.noise(0.035, 0.08, 3200, 'highpass');
        break;
      case 'gatling':
        if (!this.canPlay('gatling', 28)) return;
        this.tone('sawtooth', 520 * j, 150 * j, 0.048, 0.14);
        this.noise(0.03, 0.11, 2400, 'bandpass');
        break;
      case 'hit':
        if (!this.canPlay('hit', 25)) return;
        this.tone('triangle', 210 * j, 70, 0.055, 0.15);
        break;
      case 'crit':
        if (!this.canPlay('crit', 32)) return;
        this.tone('square', 1080 * j, 1650 * j, 0.075, 0.15);
        this.tone('sawtooth', 360, 110, 0.08, 0.16);
        break;
      case 'kill':
        if (!this.canPlay('kill', 32)) return;
        this.tone('square', 340 * j, 680 * j, 0.07, 0.13);
        this.noise(0.055, 0.12, 1200, 'lowpass');
        break;
      case 'xp': {
        if (!this.canPlay('xp', 32)) return;
        const now = performance.now();
        this.xpStreak = now - this.lastXpTime < 380 ? Math.min(10, this.xpStreak + 1) : 0;
        this.lastXpTime = now;
        const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98, 1760, 2093];
        this.tone('sine', scale[this.xpStreak], scale[this.xpStreak] * 1.12, 0.08, 0.12);
        break;
      }
      case 'levelup':
        if (!this.canPlay('levelup', 180)) return;
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone('square', f, f * 1.03, 0.2, 0.15, i * 0.055));
        break;
      case 'chest':
        if (!this.canPlay('chest', 200)) return;
        [587.33, 739.99, 880, 1174.66, 1479.98].forEach((f, i) => this.tone('triangle', f, f * 1.02, 0.22, 0.18, i * 0.06));
        break;
      case 'crate':
        if (!this.canPlay('crate', 45)) return;
        this.noise(0.11, 0.18, 700, 'lowpass');
        this.tone('sawtooth', 190, 65, 0.09, 0.15);
        break;
      case 'hurt':
        if (!this.canPlay('hurt', 110)) return;
        this.tone('sawtooth', 190, 55, 0.22, 0.26);
        this.noise(0.14, 0.22, 580, 'lowpass');
        break;
      case 'dash':
        if (!this.canPlay('dash', 60)) return;
        this.noise(0.11, 0.16, 2000, 'bandpass');
        this.tone('sine', 260, 720, 0.1, 0.15);
        break;
      case 'ult':
        if (!this.canPlay('ult', 160)) return;
        this.tone('sawtooth', 150, 740, 0.34, 0.22);
        this.tone('square', 440, 960, 0.26, 0.18, 0.07);
        break;
      case 'explosion':
        if (!this.canPlay('explosion', 45)) return;
        this.noise(0.24, 0.26, 380, 'lowpass');
        this.tone('sawtooth', 135 * j, 30, 0.25, 0.26);
        break;
      case 'lightning':
        if (!this.canPlay('lightning', 42)) return;
        this.noise(0.085, 0.16, 4600, 'highpass');
        this.tone('sawtooth', 1480 * j, 420, 0.08, 0.12);
        break;
      case 'heal':
        if (!this.canPlay('heal', 80)) return;
        this.tone('sine', 523, 880, 0.12, 0.14);
        this.tone('sine', 784, 1174, 0.12, 0.12, 0.06);
        break;
      case 'click':
        if (!this.canPlay('click', 25)) return;
        this.tone('triangle', 640, 880, 0.045, 0.12);
        break;
      case 'card':
        if (!this.canPlay('card', 90)) return;
        this.tone('triangle', 523, 659, 0.1, 0.16);
        this.tone('triangle', 659, 1046, 0.16, 0.18, 0.065);
        break;
      case 'awakening':
        if (!this.canPlay('awakening', 220)) return;
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.tone('sawtooth', f, f * 1.03, 0.38, 0.16, i * 0.055));
        break;
      case 'boss':
        if (!this.canPlay('boss', 260)) return;
        this.tone('sawtooth', 110, 56, 0.56, 0.28);
        this.tone('square', 165, 78, 0.48, 0.2, 0.1);
        break;
      case 'victory':
        if (!this.canPlay('victory', 300)) return;
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('triangle', f, f, 0.28, 0.2, i * 0.1));
        break;
      case 'gameover':
        if (!this.canPlay('gameover', 300)) return;
        [392, 349, 311, 233].forEach((f, i) => this.tone('sawtooth', f, f * 0.94, 0.26, 0.18, i * 0.14));
        break;
    }
  }
}
