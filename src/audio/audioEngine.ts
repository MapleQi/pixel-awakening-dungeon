export type BgmMode = 'idle' | 'town' | 'battle' | 'boss';

const AUDIO_PREFS_KEY = 'starlight_audio_prefs_v1';
const MASTER_BASE_GAIN = 0.88;
const BGM_MAX_GAIN = 0.68;
const SFX_MAX_GAIN = 1.45;

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private lastPlayed = new Map<string, number>();

  muted = false;
  bgmEnabled = true;
  bgmVolume = 0.78;
  sfxVolume = 0.88;
  bgmMode: BgmMode = 'idle';

  constructor() {
    this.loadPrefs();
  }

  private loadPrefs(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(AUDIO_PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{
        bgmVolume: number;
        sfxVolume: number;
        bgmEnabled: boolean;
        muted: boolean;
      }>;
      if (typeof parsed.bgmVolume === 'number') this.bgmVolume = Math.max(0, Math.min(1, parsed.bgmVolume));
      if (typeof parsed.sfxVolume === 'number') this.sfxVolume = Math.max(0, Math.min(1, parsed.sfxVolume));
      if (typeof parsed.bgmEnabled === 'boolean') this.bgmEnabled = parsed.bgmEnabled;
      if (typeof parsed.muted === 'boolean') this.muted = parsed.muted;
    } catch {
      // Ignore corrupt prefs
    }
  }

  private savePrefs(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(
        AUDIO_PREFS_KEY,
        JSON.stringify({
          bgmVolume: this.bgmVolume,
          sfxVolume: this.sfxVolume,
          bgmEnabled: this.bgmEnabled,
          muted: this.muted,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  private applyGains(): void {
    if (this.master) this.master.gain.value = this.muted ? 0 : MASTER_BASE_GAIN;
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume * SFX_MAX_GAIN;
    if (this.bgmGain) this.bgmGain.gain.value = this.bgmEnabled ? this.bgmVolume * BGM_MAX_GAIN : 0;
  }

  init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 14;
    comp.ratio.value = 8;

    this.master = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.bgmGain = this.ctx.createGain();
    this.applyGains();

    this.sfxGain.connect(this.master);
    this.bgmGain.connect(this.master);
    this.master.connect(comp);
    comp.connect(this.ctx.destination);
    this.startBgmScheduler();
  }

  setBgmVolume(v: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, v));
    if (this.bgmVolume > 0) {
      this.bgmEnabled = true;
      this.muted = false;
    }
    this.init();
    this.applyGains();
    this.savePrefs();
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.sfxVolume > 0) this.muted = false;
    this.init();
    this.applyGains();
    this.savePrefs();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.applyGains();
    this.savePrefs();
    return this.muted;
  }

  toggleBgm(): boolean {
    this.bgmEnabled = !this.bgmEnabled;
    this.applyGains();
    this.savePrefs();
    return this.bgmEnabled;
  }

  setBgmMode(mode: BgmMode): void {
    this.bgmMode = mode;
  }

  private startBgmScheduler(): void {
    if (this.bgmTimer !== null) return;
    // Cozy starry academy plaza harp/chime loop
    const townArp = [392.0, 493.88, 587.33, 739.99, 659.25, 587.33, 493.88, 0, 329.63, 440.0, 523.25, 659.25, 587.33, 493.88, 440.0, 0];
    const townBass = [196.0, 0, 0, 0, 164.81, 0, 0, 0, 130.81, 0, 0, 0, 146.83, 0, 0, 0];

    const battleBass = [73.42, 73.42, 0, 73.42, 87.31, 0, 98.0, 87.31, 65.41, 65.41, 0, 65.41, 87.31, 98.0, 110.0, 98.0];
    const battleLead = [293.66, 0, 349.23, 0, 440.0, 392.0, 349.23, 0, 329.63, 0, 392.0, 440.0, 523.25, 0, 440.0, 392.0];
    const bossBass = [65.41, 65.41, 73.42, 65.41, 82.41, 65.41, 98.0, 87.31, 65.41, 65.41, 98.0, 87.31, 110.0, 103.83, 98.0, 87.31];
    const bossLead = [523.25, 0, 493.88, 523.25, 587.33, 0, 659.25, 587.33, 523.25, 440.0, 523.25, 0, 659.25, 698.46, 659.25, 587.33];

    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
      if (this.bgmMode === 'idle') return;
      const s = this.bgmStep % 16;
      const bar = Math.floor(this.bgmStep / 16) % 4;

      if (this.bgmMode === 'town') {
        // Slower peaceful academy melody (every other tick)
        if (this.bgmStep % 2 === 0) {
          const ts = Math.floor(this.bgmStep / 2) % 16;
          if (townArp[ts] > 0) this.bgmTone('triangle', townArp[ts], townArp[ts], 0.24, 0.14);
          if (townBass[ts] > 0) this.bgmTone('sine', townBass[ts], townBass[ts], 0.38, 0.18);
        }
        this.bgmStep++;
        return;
      }

      const isBoss = this.bgmMode === 'boss';
      const bass = isBoss ? bossBass : battleBass;
      const lead = isBoss ? bossLead : battleLead;

      if (s % 4 === 0 || (isBoss && s === 14)) this.bgmTone('sine', 135, 38, 0.095, 0.36);
      if (s % 2 === 1) this.bgmNoise(0.025, s % 4 === 3 ? 0.07 : 0.035, 6500);
      if (s === 4 || s === 12) this.bgmNoise(0.08, 0.12, 1800);
      if (bass[s] > 0) this.bgmTone('sawtooth', bass[s], bass[s] * 0.99, 0.095, 0.18);
      if (lead[s] > 0 && (bar % 2 === 1 || isBoss)) {
        const oct = bar === 3 ? 1.5 : 1.0;
        this.bgmTone('square', lead[s] * oct, lead[s] * oct, 0.09, 0.1);
      }
      this.bgmStep++;
    }, 116);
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
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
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
        this.tone('square', 820 * j, 240 * j, 0.055, 0.12);
        this.noise(0.032, 0.085, 3400, 'highpass');
        break;
      case 'slash':
        if (!this.canPlay('slash', 45)) return;
        this.noise(0.095, 0.15, 1900, 'bandpass');
        this.tone('sawtooth', 420 * j, 130 * j, 0.085, 0.11);
        this.tone('triangle', 980 * j, 520 * j, 0.055, 0.07, 0.012);
        break;
      case 'cast_staff':
        if (!this.canPlay('cast_staff', 70)) return;
        this.tone('sine', 340 * j, 760 * j, 0.14, 0.12);
        this.tone('triangle', 680 * j, 1180 * j, 0.12, 0.08, 0.02);
        break;
      case 'hit':
        if (!this.canPlay('hit', 25)) return;
        this.tone('triangle', 220 * j, 75, 0.055, 0.14);
        break;
      case 'hit_sword':
        if (!this.canPlay('hit_sword', 28)) return;
        // Layered blade impact: crisp steel ring + punchy low cleave thud
        this.tone('triangle', 210 * j, 68, 0.07, 0.18);
        this.noise(0.055, 0.13, 2400, 'bandpass');
        this.tone('square', 1120 * j, 620 * j, 0.045, 0.08, 0.006);
        break;
      case 'hit_gun':
        if (!this.canPlay('hit_gun', 24)) return;
        // Tight percussive bullet snap
        this.tone('square', 520 * j, 150, 0.042, 0.12);
        this.noise(0.028, 0.11, 3800, 'highpass');
        break;
      case 'hit_staff':
        if (!this.canPlay('hit_staff', 36)) return;
        // Deep resonant arcane boom + crystal chime
        this.tone('sawtooth', 165 * j, 44, 0.12, 0.19);
        this.tone('triangle', 880 * j, 1320 * j, 0.09, 0.1, 0.015);
        this.noise(0.085, 0.14, 620, 'lowpass');
        break;
      case 'hit_skill':
        if (!this.canPlay('hit_skill', 45)) return;
        this.tone('sawtooth', 260 * j, 62, 0.16, 0.22);
        this.tone('triangle', 740 * j, 1480 * j, 0.12, 0.13, 0.01);
        this.noise(0.11, 0.16, 1200, 'bandpass');
        break;
      case 'crit':
        if (!this.canPlay('crit', 34)) return;
        this.tone('square', 1050 * j, 1600 * j, 0.07, 0.14);
        this.tone('sawtooth', 360, 120, 0.075, 0.14);
        break;
      case 'kill':
        if (!this.canPlay('kill', 32)) return;
        this.tone('square', 340 * j, 680 * j, 0.07, 0.12);
        this.noise(0.05, 0.11, 1200, 'lowpass');
        break;
      case 'pickup':
        if (!this.canPlay('pickup', 36)) return;
        this.tone('sine', 660 * j, 990 * j, 0.07, 0.12);
        break;
      case 'loot_rare':
        if (!this.canPlay('loot_rare', 140)) return;
        // Iconic Diablo-style crystalline purple/gold drop chime!
        [587.33, 880, 1174.66, 1760].forEach((f, i) => this.tone('triangle', f, f * 1.02, 0.28, 0.18, i * 0.055));
        break;
      case 'room_clear':
        if (!this.canPlay('room_clear', 180)) return;
        [523.25, 659.25, 783.99].forEach((f, i) => this.tone('triangle', f, f, 0.18, 0.14, i * 0.06));
        break;
      case 'levelup':
        if (!this.canPlay('levelup', 180)) return;
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone('square', f, f * 1.03, 0.2, 0.14, i * 0.055));
        break;
      case 'forge':
        if (!this.canPlay('forge', 120)) return;
        this.tone('triangle', 880, 1320, 0.14, 0.18);
        this.tone('sine', 1320, 1760, 0.22, 0.16, 0.07);
        break;
      case 'hurt':
        if (!this.canPlay('hurt', 110)) return;
        this.tone('sawtooth', 190, 55, 0.22, 0.24);
        this.noise(0.14, 0.2, 580, 'lowpass');
        break;
      case 'dash':
        if (!this.canPlay('dash', 60)) return;
        this.noise(0.1, 0.14, 2000, 'bandpass');
        this.tone('sine', 260, 720, 0.1, 0.14);
        break;
      case 'ult':
      case 'laser':
        if (!this.canPlay('ult', 140)) return;
        this.tone('sawtooth', 170, 760, 0.28, 0.2);
        break;
      case 'explosion':
        if (!this.canPlay('explosion', 45)) return;
        this.noise(0.22, 0.24, 380, 'lowpass');
        this.tone('sawtooth', 135 * j, 32, 0.24, 0.24);
        break;
      case 'lightning':
        if (!this.canPlay('lightning', 42)) return;
        this.noise(0.08, 0.15, 4600, 'highpass');
        this.tone('sawtooth', 1480 * j, 420, 0.08, 0.11);
        break;
      case 'heal':
        if (!this.canPlay('heal', 80)) return;
        this.tone('sine', 523, 880, 0.12, 0.14);
        this.tone('sine', 784, 1174, 0.12, 0.12, 0.06);
        break;
      case 'boss_die':
        if (!this.canPlay('boss_die', 260)) return;
        this.noise(0.4, 0.28, 320, 'lowpass');
        [523, 659, 784, 1046, 1568].forEach((f, i) => this.tone('triangle', f, f, 0.3, 0.18, 0.1 + i * 0.08));
        break;
      case 'victory':
        if (!this.canPlay('victory', 300)) return;
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('triangle', f, f, 0.28, 0.18, i * 0.09));
        break;
      case 'warp':
        if (!this.canPlay('warp', 220)) return;
        this.tone('sine', 160, 620, 0.42, 0.24);
        this.tone('triangle', 320, 960, 0.36, 0.16, 0.06);
        this.noise(0.28, 0.12, 900, 'bandpass', 0.03);
        break;
    }
  }
}
