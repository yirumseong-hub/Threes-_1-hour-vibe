import Phaser from 'phaser';
import { Settings } from '../utils/SettingsManager';
import { ButtonSound } from '../ui/Pixel';

/** 샘플(Kenney CC0) + Web Audio 합성 레이어 */
export const SFX_KEYS = ['slide', 'merge', 'sparkle', 'shimmer', 'impact', 'record', 'whoosh', 'blocked', 'tick', 'click', 'fanfare'] as const;
export type SfxKey = typeof SFX_KEYS[number];

export function preloadSfx(scene: Phaser.Scene): void {
  for (const k of SFX_KEYS) scene.load.audio(`sfx-${k}`, `assets/sfx/${k}.mp3`);
}

// 펜타토닉: 연쇄가 이어질수록 음이 계단식으로 올라간다
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31];

export class Sfx {
  private scene: Phaser.Scene;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private lastTick = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const sm = scene.sound as Phaser.Sound.WebAudioSoundManager;
    if ('context' in sm && sm.context) {
      this.ctx = sm.context;
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(sm.destination ?? this.ctx.destination);
    }
    scene.sound.mute = Settings.muted;
    ButtonSound.hover = () => this.blip(1400, 0.025, 0.025);
    ButtonSound.ui = kind => {
      if (kind === 'open') this.notes([72, 79], 0.07, 'square', 0.05);
      else if (kind === 'confirm') { this.notes([72, 76, 79, 84], 0.06, 'square', 0.05); this.coins(4); }
      else if (kind === 'error') this.notes([52, 48], 0.09, 'square', 0.06);
      else this.blip(900 + Math.random() * 300, 0.02, 0.02);
    };
  }

  get muted(): boolean { return this.scene.sound.mute; }
  setMuted(m: boolean): void { this.scene.sound.mute = m; Settings.muted = m; }

  /** 소리 버튼: 전부 켬(♫) → 효과음만(♪) → 전부 끔(✕) */
  get audioState(): 'all' | 'sfx' | 'off' { return this.muted ? 'off' : Settings.musicOn ? 'all' : 'sfx'; }
  cycleAudio(): 'all' | 'sfx' | 'off' {
    const st = this.audioState;
    if (st === 'all') { Settings.musicOn = false; }
    else if (st === 'sfx') { this.setMuted(true); }
    else { this.setMuted(false); Settings.musicOn = true; }
    return this.audioState;
  }

  /** 8비트 음표 나열 */
  notes(midis: number[], step: number, type: OscillatorType = 'square', vol = 0.06, from = 0): void {
    if (!this.ready()) return;
    const ctx = this.ctx!, t0 = ctx.currentTime + from;
    midis.forEach((m, i) => {
      const t = t0 + i * step;
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + step * 1.6);
      o.connect(g).connect(this.master!); o.start(t); o.stop(t + step * 1.7);
    });
  }

  /** 게임 오버: '빠밤빠~' 하강 트롬본 (비브라토) */
  gameOverJingle(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!, t0 = ctx.currentTime + 0.1;
    [[62, 0.32], [61, 0.32], [60, 0.32], [59, 1.1]].reduce((t, [m, d]) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
      const v = ctx.createOscillator(); v.frequency.value = d > 1 ? 6 : 0.01;
      const vg = ctx.createGain(); vg.gain.value = d > 1 ? 18 : 0; v.connect(vg).connect(o.detune);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(f).connect(g).connect(this.master!); o.start(t); v.start(t); o.stop(t + d + 0.05); v.stop(t + d + 0.05);
      return t + d * 0.92;
    }, t0);
  }

  /** 새 기록 / 다음 연출 단계 개방: 상승 아르페지오 */
  levelUp(big = false): void {
    this.notes(big ? [72, 76, 79, 84, 88, 91, 96] : [72, 76, 79, 84], big ? 0.06 : 0.07, 'square', 0.05);
    this.notes(big ? [60, 64, 67, 72] : [60, 67], big ? 0.12 : 0.14, 'triangle', 0.07);
  }

  play(key: SfxKey, opts: { volume?: number; detune?: number; rate?: number } = {}): void {
    if (this.muted) return;
    const full = `sfx-${key}`;
    if (!this.scene.cache.audio.exists(full)) return;
    try {
      this.scene.sound.play(full, { volume: opts.volume ?? 0.6, detune: opts.detune ?? 0, rate: opts.rate ?? 1 });
    } catch { /* 오디오 잠김 등 무시 */ }
  }

  /** 합체음: 연쇄 단계로 음높이 상승 */
  merge(chainStep: number, volume = 0.7): void {
    const semis = PENTA[Math.min(chainStep, PENTA.length - 1)];
    this.play('merge', { detune: semis * 100 - 200, volume });
  }

  tick(): void {
    const now = performance.now();
    if (now - this.lastTick < 45) return;
    this.lastTick = now;
    this.play('tick', { volume: 0.18, detune: Math.random() * 200 });
  }

  // ── 합성 레이어 ──────────────────────────────────────────────

  private ready(): boolean {
    if (!this.ctx || !this.master || this.muted) return false;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => undefined);
    return true;
  }

  /** 저음 쿵: 피치가 떨어지는 사인 + 짧은 노이즈 클릭 */
  boom(strength = 1): void {
    if (!this.ready()) return;
    const ctx = this.ctx!, t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.35);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9 * strength, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g).connect(this.master!);
    o.start(t); o.stop(t + 0.55);
    this.noiseBurst(0.06, 2500, 0.35 * strength);
  }

  private noiseBuffer(): AudioBuffer {
    const ctx = this.ctx!;
    const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  private _noise: AudioBuffer | null = null;

  private noiseBurst(dur: number, freq: number, vol: number): void {
    const ctx = this.ctx!, t = ctx.currentTime;
    this._noise ??= this.noiseBuffer();
    const s = ctx.createBufferSource(); s.buffer = this._noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master!);
    s.start(t); s.stop(t + dur + 0.02);
  }

  /** 상승하는 노이즈 스윕 (빔/컷인 직전) */
  riser(dur = 0.5, vol = 0.25): void {
    if (!this.ready()) return;
    const ctx = this.ctx!, t = ctx.currentTime;
    this._noise ??= this.noiseBuffer();
    const s = ctx.createBufferSource(); s.buffer = this._noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(6000, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    s.connect(f).connect(g).connect(this.master!);
    s.start(t); s.stop(t + dur + 0.1);
  }

  /** 동전 쏟아지는 소리: 높은 사각파 '띵'이 빠르게 여러 번 (슬롯머신 잭팟) */
  coins(n = 6): void {
    if (!this.ready()) return;
    const ctx = this.ctx!, t0 = ctx.currentTime;
    for (let i = 0; i < n; i++) {
      const t = t0 + i * 0.055 + Math.random() * 0.02;
      const f = 1800 + Math.random() * 900;
      for (const [mul, vol] of [[1, 0.07], [1.5, 0.04]] as const) {
        const o = ctx.createOscillator(); o.type = 'square';
        o.frequency.setValueAtTime(f * mul, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        o.connect(g).connect(this.master!); o.start(t); o.stop(t + 0.14);
      }
    }
  }

  /** 짧은 8비트 효과음 (UI 호버 등) */
  blip(freq = 880, dur = 0.05, vol = 0.05): void {
    if (!this.ready()) return;
    const ctx = this.ctx!, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 1.5, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master!); o.start(t); o.stop(t + dur + 0.02);
  }

  /** 천사: 부드러운 합창(사인파 화음) + 하프 글리산도 */
  angel(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!, t0 = ctx.currentTime;
    // 합창: 천천히 차오르는 사인 + 비브라토
    for (const semi of [0, 4, 7, 11, 14]) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.value = 523.25 * Math.pow(2, semi / 12);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5 + Math.random();
      const lg = ctx.createGain(); lg.gain.value = 4;
      lfo.connect(lg).connect(o.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.9);
      o.connect(g).connect(this.master!);
      o.start(t0); lfo.start(t0); o.stop(t0 + 2); lfo.stop(t0 + 2);
    }
    // 하프: 위로 올라가는 아르페지오
    [0, 4, 7, 12, 16, 19, 24, 28].forEach((semi, i) => {
      const t = t0 + 0.05 + i * 0.06;
      const o = ctx.createOscillator(); o.type = 'triangle';
      o.frequency.value = 659.25 * Math.pow(2, semi / 12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g).connect(this.master!); o.start(t); o.stop(t + 0.55);
    });
  }

  /** 번개 지직 */
  crackle(): void {
    if (!this.ready()) return;
    for (let i = 0; i < 3; i++) this.noiseBurst(0.04 + Math.random() * 0.05, 3000 + Math.random() * 4000, 0.25);
  }

  /** 불꽃놀이 펑 */
  pop(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!, t = ctx.currentTime;
    this.noiseBurst(0.25, 900, 0.35);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.25);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(this.master!); o.start(t); o.stop(t + 0.32);
  }

  /** 슬롯머신 롤링: 짧은 틱이 점점 높아짐 */
  roll(step: number): void { this.blip(300 + Math.min(step, 40) * 25, 0.035, 0.04); }

  /** 화음 패드: 전설 합체용 (톱니파 + 로우패스 = 신스 코러스 느낌) */
  chord(rootHz: number, semis: number[], dur = 1.4, vol = 0.12): void {
    if (!this.ready()) return;
    const ctx = this.ctx!, t = ctx.currentTime;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(4200, t + 0.25);
    f.frequency.exponentialRampToValueAtTime(900, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g).connect(this.master!);
    for (const s of semis) for (const det of [-7, 7]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.value = rootHz * Math.pow(2, s / 12); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur + 0.05);
    }
  }
}
