import Phaser from 'phaser';
import { Settings } from '../utils/SettingsManager';

// ─────────────────────────────────────────────────────────────
//  절차적 배경음악: 취한 듯 음이 살짝 출렁이는 카지노 라운지 그루브.
//  (발라트로 같은 '흐느적거리는 신스 라운지' 분위기를 직접 작곡한 원곡)
//  재즈 코드 진행 + 워킹 베이스 + 스윙 드럼 + 일렉피아노 컴핑.
//  게임 진행(최고 카드)에 따라 악기가 한 겹씩 더해지고, 큰 합체 땐 테이프처럼 휘청인다.
// ─────────────────────────────────────────────────────────────

export type MusicMode = 'menu' | 'game' | 'over' | 'rank';

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** 8마디 루프: Am9 Am9 Dm9 G13 | Cmaj9 Fmaj7 Dm9 E7(b9) */
const BARS: { root: number; chord: number[]; scale: number[] }[] = [
  { root: 45, chord: [57, 60, 64, 67, 71], scale: [69, 72, 74, 76, 79, 81] },
  { root: 45, chord: [57, 60, 64, 67, 71], scale: [69, 72, 74, 76, 79, 81] },
  { root: 38, chord: [60, 64, 65, 69], scale: [69, 72, 74, 77, 81, 84] },
  { root: 43, chord: [59, 64, 65, 69], scale: [71, 74, 76, 77, 79, 83] },
  { root: 48, chord: [59, 62, 64, 67], scale: [71, 72, 74, 76, 79, 83] },
  { root: 41, chord: [57, 60, 64, 65], scale: [69, 72, 76, 77, 81, 84] },
  { root: 38, chord: [60, 64, 65, 69], scale: [69, 72, 74, 77, 81, 84] },
  { root: 40, chord: [56, 59, 62, 65], scale: [68, 71, 74, 76, 77, 80] },
];

const MODE: Record<MusicMode, { tempo: number; base: number; cutoff: number; vol: number }> = {
  menu: { tempo: 92, base: 1, cutoff: 5200, vol: 1 },
  game: { tempo: 100, base: 1, cutoff: 6000, vol: 0.9 },
  over: { tempo: 80, base: 0, cutoff: 900, vol: 0.85 },
  rank: { tempo: 88, base: 1, cutoff: 3200, vol: 0.9 },
};

let instance: Music | null = null;

export class Music {
  private ctx: AudioContext;
  private out: GainNode;
  private duckG: GainNode;
  private lp: BiquadFilterNode;
  private wobble: GainNode;          // 키·리드의 음정을 출렁이게 하는 LFO 깊이(센트)
  private warp: ConstantSourceNode | null = null;
  private noise: AudioBuffer;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;                  // 16분음표 단위, 8마디 = 128
  private mode: MusicMode = 'menu';
  private intensity = 1;
  private tempo = 92;
  private sm: Phaser.Sound.WebAudioSoundManager;

  static get(scene: Phaser.Scene): Music | null {
    const sm = scene.sound as Phaser.Sound.WebAudioSoundManager;
    if (!('context' in sm) || !sm.context) return null;
    if (!instance) instance = new Music(sm);
    return instance;
  }

  private constructor(sm: Phaser.Sound.WebAudioSoundManager) {
    this.sm = sm;
    const ctx = (this.ctx = sm.context);
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.duckG = ctx.createGain();
    this.lp = ctx.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.lp.frequency.value = 5200;
    this.lp.Q.value = 0.7;
    this.out.connect(this.duckG).connect(this.lp).connect(sm.destination ?? ctx.destination);

    // 워블: 아주 느린 사인 LFO가 음정을 ±센트로 흔든다
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.31;
    this.wobble = ctx.createGain();
    this.wobble.gain.value = 9;
    lfo.connect(this.wobble);
    lfo.start();
    if (typeof ctx.createConstantSource === 'function') {
      this.warp = ctx.createConstantSource();
      this.warp.offset.value = 0;
      this.warp.start();
    }

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.timer = window.setInterval(() => this.pump(), 25);
    this.applyVolume();
  }

  // ── 외부 제어 ────────────────────────────────────────────────

  setMode(mode: MusicMode): void {
    this.mode = mode;
    const m = MODE[mode];
    this.tempo = m.tempo;
    this.intensity = m.base;
    const t = this.ctx.currentTime;
    this.lp.frequency.cancelScheduledValues(t);
    this.lp.frequency.setTargetAtTime(m.cutoff, t, 0.4);
    this.applyVolume();
  }

  /** 0~5: 악기가 한 겹씩 더해진다 */
  setIntensity(n: number): void { this.intensity = Math.max(0, Math.min(5, n)); }

  /** 최고 카드 값으로 강도 결정 */
  intensityFor(maxTile: number): void {
    this.setIntensity(maxTile >= 768 ? 5 : maxTile >= 192 ? 4 : maxTile >= 48 ? 3 : maxTile >= 12 ? 2 : 1);
  }

  get enabled(): boolean { return Settings.musicOn && !Settings.muted; }

  applyVolume(): void {
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(this.enabled ? 0.34 * MODE[this.mode].vol : 0, t, 0.15);
  }

  /** 큰 연출 동안 음악을 잠깐 줄인다 */
  duck(ms: number, depth = 0.35): void {
    const t = this.ctx.currentTime;
    this.duckG.gain.cancelScheduledValues(t);
    this.duckG.gain.setTargetAtTime(depth, t, 0.03);
    this.duckG.gain.setTargetAtTime(1, t + ms / 1000, 0.25);
  }

  /** 테이프가 늘어지듯 음정이 푹 꺼졌다 돌아온다 (큰 합체) */
  tapeWarp(cents = -120, ms = 500): void {
    if (!this.warp) return;
    const t = this.ctx.currentTime;
    const o = this.warp.offset;
    o.cancelScheduledValues(t);
    o.setValueAtTime(0, t);
    o.linearRampToValueAtTime(cents, t + ms / 2000);
    o.linearRampToValueAtTime(0, t + ms / 1000);
  }

  /** 하트를 잃었을 때: 물속처럼 먹먹해졌다 돌아온다 */
  muffle(ms: number): void {
    const t = this.ctx.currentTime;
    const f = this.lp.frequency;
    f.cancelScheduledValues(t);
    f.setTargetAtTime(500, t, 0.05);
    f.setTargetAtTime(MODE[this.mode].cutoff, t + ms / 1000, 0.4);
  }

  // ── 스케줄러 ─────────────────────────────────────────────────

  private pump(): void {
    const ctx = this.ctx;
    if (ctx.state !== 'running') { this.nextTime = ctx.currentTime + 0.05; return; }
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.12) {
      if (this.enabled) this.playStep(this.step, this.nextTime);
      const s16 = 60 / this.tempo / 4;
      this.nextTime += s16;
      this.step = (this.step + 1) % 128;
    }
  }

  private playStep(step: number, t0: number): void {
    const s16 = 60 / this.tempo / 4;
    const inBar = step % 16;
    const bar = BARS[Math.floor(step / 16)];
    const next = BARS[(Math.floor(step / 16) + 1) % 8];
    // 스윙: 8분음표 뒷박을 늦춘다
    const t = t0 + (inBar % 4 === 2 ? s16 * 0.34 : 0);
    const I = this.intensity;
    const over = this.mode === 'over';

    // 베이스: 4분음표 워킹 (근음 → 5도/3도 → 옥타브 → 다음 근음 반음 접근)
    if (inBar % 4 === 0) {
      const beat = inBar / 4;
      const r = bar.root;
      const walk = [r, r + 7, r + 12, next.root + (next.root > r ? -1 : 1)];
      const n = walk[beat];
      this.bass(n, t, s16 * (over ? 3.6 : 3.2), beat === 0 ? 0.5 : 0.38);
    }

    // 일렉피아노 컴핑 (스윙 뒷박 위주)
    const comp = I <= 1 ? [0, 10] : I === 2 ? [0, 6, 10] : [0, 6, 10, 14];
    if (comp.includes(inBar)) {
      const len = inBar === 0 ? s16 * 5 : s16 * 2.2;
      bar.chord.forEach((n, i) => this.keys(n, t + i * 0.008, len, inBar === 0 ? 0.11 : 0.075));
    }

    // 드럼
    if (I >= 1 && inBar % 2 === 0) this.hat(t, inBar % 4 === 2 ? 0.05 : 0.035, inBar === 14 && I >= 3);
    if (I >= 2 && (inBar === 0 || inBar === 8 || (I >= 4 && inBar === 7))) this.kick(t, inBar === 7 ? 0.35 : 0.55);
    if (I >= 2 && (inBar === 4 || inBar === 12)) this.snare(t, 0.22);
    if (I >= 3 && (inBar === 15) && Math.random() < 0.5) this.snare(t, 0.08);

    // 리드: 화음 음으로 아르페지오 (강도 4부터), 5면 16분음표
    if (I >= 4 && !over) {
      const every = I >= 5 ? 1 : 2;
      if (inBar % every === 0) {
        const sc = bar.scale;
        const idx = (step * 3 + Math.floor(step / 16)) % sc.length;
        const n = sc[(inBar / every) % 2 === 0 ? idx : sc.length - 1 - idx];
        this.lead(n, t, s16 * (every * 0.9), I >= 5 ? 0.05 : 0.045);
      }
    }
    // 패드: 강도 5에서 화음을 한 옥타브 위로 길게
    if (I >= 5 && inBar === 0) bar.chord.slice(1).forEach(n => this.pad(n + 12, t, s16 * 15.5));
  }

  // ── 악기 ─────────────────────────────────────────────────────

  private env(g: GainNode, t: number, peak: number, attack: number, dur: number, rel = 0.08): void {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * 0.35), t + Math.max(attack + 0.01, dur * 0.6));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
  }

  private wobbly(o: OscillatorNode): void {
    this.wobble.connect(o.detune);
    this.warp?.connect(o.detune);
    // 끝난 음표는 LFO 연결을 끊어 메모리에 남지 않게
    o.onended = () => {
      try { this.wobble.disconnect(o.detune); this.warp?.disconnect(o.detune); } catch { /* 이미 끊김 */ }
    };
  }

  private keys(note: number, t: number, dur: number, vel: number): void {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;
    for (const [type, det, v] of [['sine', -7, 1], ['triangle', 7, 0.5]] as const) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = mtof(note); o.detune.value = det;
      this.wobbly(o);
      const og = ctx.createGain(); og.gain.value = v;
      o.connect(og).connect(f); o.start(t); o.stop(t + dur + 0.15);
    }
    // 트레몰로 (일렉피아노 특유의 출렁임)
    const trem = ctx.createOscillator(); trem.frequency.value = 5.2;
    const tg = ctx.createGain(); tg.gain.value = vel * 0.25;
    trem.connect(tg).connect(g.gain); trem.start(t); trem.stop(t + dur + 0.15);
    f.connect(g).connect(this.out);
    this.env(g, t, vel, 0.008, dur);
  }

  private bass(note: number, t: number, dur: number, vel: number): void {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
    for (const [type, mul, v] of [['triangle', 1, 1], ['sine', 0.5, 0.6]] as const) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = mtof(note) * mul;
      const og = ctx.createGain(); og.gain.value = v;
      o.connect(og).connect(f); o.start(t); o.stop(t + dur + 0.1);
    }
    f.connect(g).connect(this.out);
    this.env(g, t, vel, 0.01, dur, 0.05);
  }

  private lead(note: number, t: number, dur: number, vel: number): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = mtof(note);
    this.wobbly(o);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1900; f.Q.value = 3;
    const g = ctx.createGain();
    o.connect(f).connect(g).connect(this.out);
    o.start(t); o.stop(t + dur + 0.1);
    this.env(g, t, vel, 0.005, dur, 0.04);
  }

  private pad(note: number, t: number, dur: number): void {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100;
    for (const det of [-10, 10]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(note); o.detune.value = det;
      this.wobbly(o);
      o.connect(f); o.start(t); o.stop(t + dur + 0.3);
    }
    f.connect(g).connect(this.out);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.025, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3);
  }

  private kick(t: number, vel: number): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.25);
  }

  private noiseHit(t: number, dur: number, type: BiquadFilterType, freq: number, vel: number): void {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  private snare(t: number, vel: number): void {
    this.noiseHit(t, 0.14, 'bandpass', 1900, vel);
    const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(190, t);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vel * 0.6, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.1);
  }

  private hat(t: number, vel: number, open: boolean): void {
    this.noiseHit(t, open ? 0.16 : 0.035, 'highpass', 7500, vel);
  }

  destroy(): void {
    if (this.timer !== null) clearInterval(this.timer);
    instance = null;
    void this.sm;
  }
}
