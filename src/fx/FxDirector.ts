import Phaser from 'phaser';
import { Sfx } from './Sfx';
import { Tier, tierOf, valueColor, lighten, hex, COLORS, PX, VIEW_W, VIEW_H, RENDER_SCALE } from '../ui/Theme';
import { txt, panelTex, pimg, BouncyText } from '../ui/Pixel';
import { CRTPipeline } from './Shaders';
import type { MarqueeMode } from './Marquee';
import { Settings, FxLevel } from '../utils/SettingsManager';

export const FX_TEXTURES = [
  'circle_02', 'circle_05', 'light_01', 'magic_03', 'star_06', 'star_07', 'star_09',
  'spark_02', 'smoke_07', 'trace_01', 'twirl_01',
] as const;

export function preloadFx(scene: Phaser.Scene): void {
  for (const k of FX_TEXTURES) scene.load.image(`fx-${k}`, `assets/fx/${k}.png`);
}

const LEVEL = {
  low: { particles: 0.35, shake: 0.25, flash: false, zoom: 0.4, beams: false, slowmo: false },
  normal: { particles: 1, shake: 1, flash: true, zoom: 1, beams: true, slowmo: true },
  max: { particles: 1.7, shake: 1.45, flash: true, zoom: 1.35, beams: true, slowmo: true },
} as const;

export interface MergeFxInput {
  x: number; y: number;
  value: number;
  row: number; col: number;
  chain: number;          // 연속 합체 단계 (음높이)
  firstTime: boolean;     // 처음 만든 숫자인가
  target?: Phaser.GameObjects.Container;
}

export interface BoardGeom {
  left: number; top: number; size: number;
  cellX: (c: number) => number; cellY: (r: number) => number;
}

/**
 * 연출 총괄. 티어가 올라갈수록 채널이 '추가'된다 (주스 스택).
 *  T0 스쿼시 + 먼지          T1 + 링 웨이브 + 미세 셰이크 + 점수 팝
 *  T2 + 히트스톱 + 스파크     T3 + 충격파 + 플래시 + 줌 펀치 + 색수차 고스트
 *  T4 + 빛기둥 + 슬로모 + 배경 펄스 + 번개 + 컷인      T5 + 십자 히어로 빔 + 갓레이 + 파티클 폭주
 */
export class FxDirector {
  private scene: Phaser.Scene;
  readonly sfx: Sfx;
  private geom: BoardGeom;
  private emitters: Record<string, Phaser.GameObjects.Particles.ParticleEmitter> = {};
  private flashTimes: number[] = [];
  private stopUntil = 0;
  private baseZoom = RENDER_SCALE;
  private zoomProxy = { z: 1 };
  private layer: Phaser.GameObjects.Layer;
  private top: Phaser.GameObjects.Layer;
  onBackgroundPulse?: (color: number, strength: number) => void;
  onMarquee?: (mode: MarqueeMode, ms: number) => void;

  constructor(scene: Phaser.Scene, sfx: Sfx, geom: BoardGeom) {
    this.scene = scene;
    this.sfx = sfx;
    this.geom = geom;
    this.layer = scene.add.layer().setDepth(40);
    this.top = scene.add.layer().setDepth(80);
    this.makeEmitters();
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tickStop);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { scene.events.off(Phaser.Scenes.Events.UPDATE, this.tickStop); this.stopUntil = 0; this.fades = []; });
  }

  get level(): FxLevel { return Settings.fxLevel; }
  private get L() { return LEVEL[this.level]; }

  // ── 파티클 ───────────────────────────────────────────────────

  private makeEmitters(): void {
    const mk = (name: string, tex: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig) => {
      const e = this.scene.add.particles(0, 0, tex, { emitting: false, ...cfg });
      this.layer.add(e);
      this.emitters[name] = e;
    };
    // 픽셀 파티클 (NEAREST 텍스처라 네모 그대로 커진다)
    mk('dust', 'px-sq', { speed: { min: 60, max: 180 }, scale: { start: 6, end: 0 }, lifespan: { min: 220, max: 420 }, quantity: 1 });
    mk('spark', 'px-star', { speed: { min: 180, max: 560 }, scale: { start: 3, end: 0 }, lifespan: { min: 300, max: 700 }, gravityY: 500, blendMode: 'ADD' });
    mk('star', 'px-spark', { speed: { min: 60, max: 280 }, scale: { start: 3, end: 0 }, lifespan: { min: 500, max: 1000 }, blendMode: 'ADD' });
    mk('ember', 'px-sq', { speed: { min: 200, max: 900 }, scale: { start: 6, end: 0 }, lifespan: { min: 500, max: 1300 }, gravityY: 700 });
    mk('coin', 'px-coin', { speed: { min: 250, max: 700 }, angle: { min: 220, max: 320 }, scale: 3, lifespan: { min: 900, max: 1600 }, gravityY: 1300, rotate: 0 });
    mk('rain', 'px-coin', { speedY: { min: 200, max: 500 }, speedX: { min: -40, max: 40 }, scale: 3, lifespan: 2400, gravityY: 400 });
    mk('bolt', 'fx-spark_02', { speed: { min: 0, max: 40 }, scale: { min: 0.3, max: 0.7 }, lifespan: { min: 120, max: 260 }, rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0 }, blendMode: 'ADD' });
    mk('smoke', 'fx-smoke_07', { speed: { min: 20, max: 90 }, scale: { start: 0.4, end: 1.2 }, lifespan: { min: 600, max: 1000 }, alpha: { start: 0.25, end: 0 }, rotate: { min: 0, max: 360 } });
    mk('confetti', 'px-sq', { speed: { min: 300, max: 1000 }, angle: { min: 200, max: 340 }, scale: { min: 6, max: 9 }, lifespan: { min: 1200, max: 2200 }, gravityY: 900, rotate: { min: 0, max: 360 } });
  }

  private get crt(): CRTPipeline | undefined {
    const p = this.scene.cameras.main.getPostPipeline(CRTPipeline);
    return (Array.isArray(p) ? p[0] : p) as CRTPipeline | undefined;
  }

  private burst(name: string, n: number, x: number, y: number, tint?: number | number[]): void {
    const e = this.emitters[name];
    if (!e) return;
    const count = Math.max(1, Math.round(n * this.L.particles));
    if (Array.isArray(tint)) {
      const per = Math.ceil(count / tint.length);
      for (const t of tint) { e.particleTint = t; e.explode(per, x, y); }
    } else {
      e.particleTint = tint ?? 0xffffff;
      e.explode(count, x, y);
    }
  }

  // ── 시간 조작 ────────────────────────────────────────────────

  /** 게임 루프 시각 (실시간과 같은 흐름, 히트스톱·슬로모에 영향받지 않음) */
  private now(): number { return this.scene.game.loop.time; }

  /** 히트스톱(scale≈0) / 슬로모(scale<1). 루프 시각 기준으로 복구한다. */
  timeStop(ms: number, scale = 0.02): void {
    if (ms <= 0) return;
    const until = this.now() + ms;
    this.stopUntil = Math.max(this.stopUntil, until);
    this.applyTimeScale(Math.min(scale, this.scene.tweens.timeScale));
  }
  private applyTimeScale(s: number): void {
    this.scene.tweens.timeScale = s;
    this.scene.time.timeScale = s;
    for (const e of Object.values(this.emitters)) e.timeScale = s;
  }
  /** 히트스톱·슬로모와 무관하게 실시간으로 사라지는 오브젝트 (플래시 지속시간 보장 = 광과민 안전) */
  private fades: { obj: Phaser.GameObjects.Graphics | Phaser.GameObjects.Rectangle; t0: number; dur: number; a0: number }[] = [];
  private realtimeFade(obj: Phaser.GameObjects.Graphics | Phaser.GameObjects.Rectangle, dur: number): void {
    this.fades.push({ obj, t0: this.now(), dur, a0: obj.alpha });
  }
  private tickStop = (): void => {
    if (this.stopUntil && this.now() >= this.stopUntil) this.clearStop();
    if (this.fades.length) {
      const now = this.now();
      this.fades = this.fades.filter(f => {
        if (!f.obj.active) return false;
        const k = (now - f.t0) / f.dur;
        if (k >= 1) { f.obj.destroy(); return false; }
        f.obj.setAlpha(f.a0 * (1 - k) * (1 - k));
        return true;
      });
    }
  };
  private clearStop(): void {
    this.stopUntil = 0;
    if (this.scene.sys.isActive()) this.applyTimeScale(1);
  }

  // ── 화면 채널 ────────────────────────────────────────────────

  shake(px: number, ms: number): void {
    const p = px * this.L.shake;
    if (p < 0.5) return;
    this.scene.cameras.main.shake(ms, p / (VIEW_W), true);
  }

  /** 접근성: 화면 전체 번쩍임은 초당 3회 이하, '약하게'에서는 끔 */
  flash(alpha: number, color = 0xffffff, ms = 180): void {
    if (!this.L.flash) return;
    const now = this.now();
    this.flashTimes = this.flashTimes.filter(t => now - t < 1000);
    if (this.flashTimes.length >= 3) return;
    this.flashTimes.push(now);
    const r = this.scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W * 1.4, VIEW_H * 1.4, color, 1).setBlendMode('ADD').setAlpha(alpha);
    this.top.add(r);
    this.realtimeFade(r, ms);
  }

  zoomPunch(amount: number, ms = 220): void {
    const cam = this.scene.cameras.main;
    const a = amount * this.L.zoom;
    this.scene.tweens.killTweensOf(this.zoomProxy);
    this.zoomProxy.z = 1 + a;
    cam.setZoom(this.baseZoom * this.zoomProxy.z);
    this.scene.tweens.add({
      targets: this.zoomProxy, z: 1, duration: ms, ease: 'Expo.Out',
      onUpdate: () => cam.setZoom(this.baseZoom * this.zoomProxy.z),
    });
  }

  /** 이동 방향으로 보드를 살짝 밀었다 되돌리는 반동 */
  nudge(target: Phaser.GameObjects.Container, dx: number, dy: number): void {
    this.scene.tweens.killTweensOf(target);
    target.setPosition(0, 0);
    this.scene.tweens.add({ targets: target, x: dx * 4, y: dy * 4, duration: 55, yoyo: true, ease: 'Quad.Out' });
  }

  /** 막힌 방향으로 밀었을 때: 보드가 그 축으로 짧게 떨린다 */
  blocked(target: Phaser.GameObjects.Container, dx: number, dy: number): void {
    this.scene.tweens.killTweensOf(target);
    target.setPosition(0, 0);
    this.scene.tweens.add({ targets: target, x: dx * 7, y: dy * 7, duration: 45, yoyo: true, repeat: 1, ease: 'Sine.InOut', onComplete: () => target.setPosition(0, 0) });
    this.sfx.play('blocked', { volume: 0.25 });
  }

  private ring(x: number, y: number, color: number, toScale: number, ms: number, tex = 'circle_02', alpha = 0.9): void {
    const img = this.scene.add.image(x, y, `fx-${tex}`).setTint(color).setBlendMode('ADD').setScale(0.2).setAlpha(alpha);
    this.layer.add(img);
    this.scene.tweens.add({ targets: img, scale: toScale, alpha: 0, duration: ms, ease: 'Cubic.Out', onComplete: () => img.destroy() });
  }

  floatText(x: number, y: number, text: string, color: string, size = 24, rise = 52): void {
    const t = txt(this.scene, x, y, text, { size, color, stroke: '#0d0a14', sw: 6 }).setOrigin(0.5).setScale(0.4);
    this.top.add(t);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: t, y: y - rise, alpha: 0, delay: 300, duration: 420, ease: 'Quad.In', onComplete: () => t.destroy() });
  }

  // ── 합체 ─────────────────────────────────────────────────────

  merge(m: MergeFxInput, score: number): void {
    const tier = tierOf(m.value);
    const col = valueColor(m.value);
    const light = lighten(col, 0.35);
    const { x, y } = m;
    const full = m.firstTime;           // 첫 도달 = 풀 연출, 반복 = 단축판

    // 공통: 타일 펀치 스케일 (티어가 높을수록 크게)
    if (m.target) {
      const k = 1.2 + tier * 0.05;
      this.tileFlash(m.target, tier);
      this.scene.tweens.add({ targets: m.target, scaleX: k, scaleY: 2 - k, duration: 70, yoyo: true, ease: 'Quad.Out' });
    }
    this.sfx.merge(m.chain, 0.55 + tier * 0.05);

    // T0: 먼지 + 작은 링
    this.burst('dust', 10 + tier * 3, x, y, [light, 0xffffff]);
    this.ring(x, y, light, 1.0 + tier * 0.3, 300 + tier * 40, 'circle_02', 0.45 + tier * 0.1);
    if (tier === 0) return;

    // T1: 점수 팝 + 미세 셰이크 + 반짝이
    this.burst('star', 3 + tier * 2, x, y, [col, 0xffffff]);
    this.floatText(x, y - (tier >= 3 ? 64 : 34), `+${score}`, hex(light), tier >= 3 ? 36 : 24, tier >= 3 ? 30 : 52);
    this.shake(1.5 + tier, 90 + tier * 30);
    if (tier === 1) return;

    // T2: 히트스톱 + 스파크
    this.timeStop(40 + tier * 12);
    this.burst('spark', 10 + tier * 5, x, y, [col, light, 0xffffff]);
    this.sfx.play('sparkle', { volume: 0.35, detune: tier * 100 });
    if (tier === 2) return;

    // T3: 충격파 + 플래시 + 줌 펀치 + 색수차 고스트 + 저음
    this.ring(x, y, 0xffffff, 6, 420, 'circle_02', 0.7);
    this.ring(x, y, col, 3.2, 600, 'light_01', 0.8);
    this.flash(0.16 + (tier - 3) * 0.06);
    this.zoomPunch(0.03 + (tier - 3) * 0.015);
    this.ghost(m);
    this.burst('star', 8 + tier * 3, x, y, [col, 0xffffff]);
    this.sfx.play('impact', { volume: 0.6 });
    this.sfx.boom(0.6 + (tier - 3) * 0.2);
    this.crt?.punch(4 + (tier - 3) * 5);
    this.onMarquee?.('race', 500 + (tier - 3) * 400);
    if (tier === 3) return;

    // T4 (384–768): 뇌절 입문
    const beams = this.L.beams && (tier >= 5 || this.level === 'max');
    if (!beams) this.onBackgroundPulse?.(col, full ? 1 : 0.6);
    this.pillar(x, y, col);
    this.onMarquee?.('rainbow', full ? 2200 : 1200);
    this.burst('coin', full ? 22 : 10, x, y);
    this.sfx.coins(full ? 10 : 5);
    this.burst('bolt', 10, x, y, [light, 0xffffff]);
    this.burst('ember', 40, x, y, [col, light, 0xffffff]);
    this.burst('smoke', 6, x, y, col);
    this.shake(14, 380);
    if (this.L.slowmo && full) this.timeStop(260, 0.3);
    this.sfx.play('whoosh', { volume: 0.4 });
    if (full || this.level === 'max') this.cutIn(m.value, full, tier);
    if (tier === 4 && !(this.level === 'max')) return;

    // T5 (1536+) — 또는 '뇌절' 설정에서는 T4부터: 히어로 빔 + 갓레이 + 파티클 폭주
    if (!this.L.beams) return;
    this.heroBeams(m, col);
    this.godRays(x, y, col, tier === 5 ? 1.0 : 0.6);
    if (tier === 5) {
      this.burst('ember', 120, x, y, [col, light, 0xffffff, 0xff5e8a, 0x4cc9f0]);
      this.coinRain(40);
      this.crt?.punch(16);
      this.burst('confetti', 60, VIEW_W * 0.2, VIEW_H + 20, [0xff5e8a, 0xffd166, 0x4cc9f0, 0x9b5cff, 0x7ccf2e]);
      this.burst('confetti', 60, VIEW_W * 0.8, VIEW_H + 20, [0xff5e8a, 0xffd166, 0x4cc9f0, 0x9b5cff, 0x7ccf2e]);
      this.shake(22, 700);
      this.sfx.chord(130.8, [0, 7, 12, 16, 19, 24], 1.8, 0.1);
      this.sfx.play('shimmer', { volume: 0.5 });
      this.sfx.play('fanfare', { volume: 0.5 });
    }
  }

  /** 합체 순간 타일 윗면이 하얗게 번쩍 (타일 국소: 화면 플래시 제한과 무관) */
  private tileFlash(target: Phaser.GameObjects.Container, tier: Tier): void {
    const f = this.scene.add.graphics().setBlendMode('ADD');
    f.fillStyle(0xffffff, tier >= 4 ? 0.55 : 0.85); f.fillRoundedRect(-50, -50, 100, 100, 16);
    target.add(f);
    this.realtimeFade(f, Math.min(170, 110 + tier * 15));
  }

  /** 색수차 흉내: 붉은/푸른 잔상이 좌우로 벌어졌다 사라짐 */
  private ghost(m: MergeFxInput): void {
    for (const [dx, tint] of [[-7, 0xff3355], [7, 0x33ccff]] as const) {
      const g = this.scene.add.image(m.x, m.y, `fx-light_01`).setTint(tint).setBlendMode('ADD').setScale(0.55).setAlpha(0.7);
      this.layer.add(g);
      this.scene.tweens.add({ targets: g, x: m.x + dx * 3, alpha: 0, duration: 200, ease: 'Quad.Out', onComplete: () => g.destroy() });
    }
  }

  /** 빛기둥: 타일에서 위로 솟는 광선 */
  private pillar(x: number, y: number, col: number): void {
    const p = this.scene.add.image(x, y, 'fx-trace_01').setOrigin(0.5, 1).setTint(col).setBlendMode('ADD')
      .setDisplaySize(140, 20).setAlpha(1);
    const core = this.scene.add.image(x, y, 'fx-trace_01').setOrigin(0.5, 1).setTint(0xffffff).setBlendMode('ADD')
      .setDisplaySize(50, 20).setAlpha(1);
    this.layer.add([p, core]);
    this.scene.tweens.add({ targets: [p, core], displayHeight: y + 120, duration: 140, ease: 'Expo.Out' });
    this.scene.tweens.add({ targets: [p, core], alpha: 0, scaleX: 0.01, delay: 260, duration: 420, ease: 'Quad.In', onComplete: () => { p.destroy(); core.destroy(); } });
  }

  /** 십자 히어로 빔: 타일의 행과 열을 관통하는 광선 + 번개 */
  private heroBeams(m: MergeFxInput, col: number): void {
    const { left, top, size } = this.geom;
    const thick = 60;
    // 세계를 어둡게 → 빔만 빛난다 (필살기 연출 문법)
    const dim = this.scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W * 1.5, VIEW_H * 1.5, 0x05020d, 0).setDepth(35);
    this.scene.tweens.add({ targets: dim, fillAlpha: 0.62, duration: 90, ease: 'Quad.Out' });
    this.scene.tweens.add({ targets: dim, fillAlpha: 0, delay: 1150, duration: 450, onComplete: () => dim.destroy() });
    if (m.target) {
      // 주인공 타일은 어둠 위로 끌어올린다
      // (보드 컨테이너는 원점에 있으므로 로컬 좌표 = 월드 좌표, 이동 트윈도 그대로 유효)
      const t = m.target, parent = t.parentContainer, depth = t.depth;
      parent?.remove(t);
      this.scene.add.existing(t);
      t.setDepth(36);
      this.scene.time.delayedCall(1550, () => {
        if (!t.active) return;
        t.setDepth(depth);
        if (parent && parent.active) { this.scene.children.remove(t); parent.add(t); }
      });
    }
    const mk = (horizontal: boolean, tint: number, w: number) => {
      const img = this.scene.add.image(m.x, m.y, 'fx-trace_01').setTint(tint).setBlendMode('ADD');
      if (horizontal) img.setAngle(90);
      img.setDisplaySize(1, VIEW_H * 1.6); // trace는 세로 텍스처: 회전 후 높이가 빔 길이
      img.displayWidth = 1;
      this.layer.add(img);
      this.scene.tweens.add({ targets: img, displayWidth: w, duration: 90, ease: 'Expo.Out' });
      // 굵기 진동(밝기 깜빡임 아님 → 광과민 안전)
      this.scene.tweens.add({ targets: img, displayWidth: w * 0.8, duration: 200, yoyo: true, repeat: 2, delay: 90, ease: 'Sine.InOut' });
      this.scene.tweens.add({ targets: img, displayWidth: 0, alpha: 0, delay: 1100, duration: 300, ease: 'Quad.In', onComplete: () => img.destroy() });
      return img;
    };
    for (const h of [true, false]) { mk(h, col, thick * 1.6); mk(h, 0xffffff, thick * 0.5); }
    // 빔을 따라 번개
    for (let i = 0; i < 4; i++) {
      const bx = left + (i + 0.5) * (size / 4), by = top + (i + 0.5) * (size / 4);
      this.scene.time.delayedCall(60 + i * 50, () => {
        this.burst('bolt', 3, bx, m.y, [0xffffff, lighten(col, 0.4)]);
        this.burst('bolt', 3, m.x, by, [0xffffff, lighten(col, 0.4)]);
      });
    }
    this.sfx.riser(0.35, 0.18);
    this.scene.time.delayedCall(120, () => { this.sfx.boom(1.2); this.flash(0.12, 0xffffff, 200); this.zoomPunch(0.05, 380); });
  }

  /** 회전하는 갓레이 */
  private godRays(x: number, y: number, col: number, k: number): void {
    const a = this.scene.add.image(x, y, 'fx-magic_03').setTint(col).setBlendMode('ADD').setScale(0.2).setAlpha(0.6);
    const b = this.scene.add.image(x, y, 'fx-star_09').setTint(0xffffff).setBlendMode('ADD').setScale(0.2).setAlpha(0.8);
    const c = this.scene.add.image(x, y, 'fx-twirl_01').setTint(lighten(col, 0.3)).setBlendMode('ADD').setScale(0.3).setAlpha(0.45);
    this.layer.add([c, a, b]);
    this.scene.tweens.add({ targets: a, scale: 4.5 * k, angle: 90, duration: 1300, ease: 'Cubic.Out' });
    this.scene.tweens.add({ targets: b, scale: 3.2 * k, angle: -60, duration: 1300, ease: 'Cubic.Out' });
    this.scene.tweens.add({ targets: c, scale: 3.8 * k, angle: 360, duration: 1500, ease: 'Cubic.Out' });
    this.scene.tweens.add({ targets: [a, b, c], alpha: 0, delay: 700, duration: 700, onComplete: () => { a.destroy(); b.destroy(); c.destroy(); } });
  }

  /** 컷인: 전구 박힌 카지노 간판이 기울어져 날아들고 큰 글자가 통통 튄다 */
  announce(big: string, label: string, col: number, fill: number, hold: number, bigSize = 48): void {
    const cy = 150;
    const W = 480, H = 108;
    const sign = this.scene.add.container(-W, cy).setAngle(-4);
    const plate = pimg(this.scene, 0, 0, panelTex(this.scene, `cut-${fill}`, W / PX, H / PX, {
      r: 4, fill, lip: 3, trim: COLORS.brass, rivets: COLORS.brass,
    }), 0.5, 0.5);
    const top = txt(this.scene, 0, -34, label, { size: 12, color: COLORS.goldHex }).setOrigin(0.5);
    const bt = new BouncyText(this.scene, 0, 8, big, { size: bigSize, color: '#ffffff', stroke: hex(lighten(col, 0.1)), sw: 8 });
    bt.amp = 4; bt.rot = 6; bt.speed = 2;
    sign.add([plate, top, bt]);
    this.top.add(sign);
    this.scene.tweens.add({ targets: sign, x: VIEW_W / 2, angle: -2, duration: 220, ease: 'Back.Out',
      onComplete: () => { this.sfx.play('impact', { volume: 0.7 }); this.shake(8, 150); this.crt?.punch(6); } });
    this.scene.tweens.add({
      targets: sign, x: VIEW_W * 1.8, angle: 6, delay: hold, duration: 260, ease: 'Back.In',
      onComplete: () => sign.destroy(true),
    });
  }

  cutIn(value: number, firstTime: boolean, tier: Tier): void {
    const label = tier >= 5 ? 'JACKPOT!!' : value >= 96 ? 'MEGA!' : 'EPIC!';
    this.announce(String(value), label + (firstTime ? '  ·  이번 판 첫 달성' : ''), valueColor(value),
      tier >= 5 ? COLORS.red : 0x2a1b4a, firstTime ? 1200 : 750);
    if (firstTime) this.sfx.play('record', { volume: 0.55 });
  }

  /** 조커가 낀 합체: 무지개 별 + 글자 */
  joker(x: number, y: number): void {
    this.burst('star', 16, x, y, [0xff3fb4, 0xffc93c, 0x3fe0c9, 0x9b5cff]);
    this.floatText(x, y + 34, 'JOKER!', '#ff8fd8', 24, 30);
    this.sfx.coins(4);
  }

  /** 하트 소모 예고 */
  lastChance(left: number): void {
    this.announce('♥ -1', `${left > 0 ? `남은 하트 ${left}개` : '마지막 하트!'}  ·  1·2·3 카드를 치웁니다`, 0xff3355, 0x2a1b4a, 1000, 48);
    this.onMarquee?.('race', 1400);
  }

  /** 하트가 천사 날개를 달고 하늘로 올라간다 */
  angel(x: number, y: number): void {
    const halo = this.scene.add.image(0, -21, 'halo').setScale(PX);
    const heart = this.scene.add.image(0, 0, 'heart').setScale(PX);
    const wl = this.scene.add.image(-9, -3, 'wing').setScale(PX).setOrigin(1, 0.7).setFlipX(true);
    const wr = this.scene.add.image(9, -3, 'wing').setScale(PX).setOrigin(0, 0.7);
    const glow = this.scene.add.image(0, 0, 'fx-light_01').setBlendMode('ADD').setScale(0.9).setAlpha(0.6).setTint(0xfff0c0);
    const a = this.scene.add.container(x, y, [glow, wl, wr, heart, halo]).setScale(0.6).setDepth(95);
    wl.setScale(PX, 0); wr.setScale(PX, 0); halo.setAlpha(0);
    // ① 하트가 판 한가운데로 툭 떨어지고 → ② 날개가 펴지며 후광 → ③ 파닥이며 살랑살랑 하늘로
    const cx = VIEW_W / 2, cy = this.geom.top + this.geom.size / 2;
    this.scene.tweens.add({ targets: a, x: cx, y: cy, scale: 2, duration: 320, ease: 'Quad.In' });
    this.scene.tweens.add({ targets: [wl, wr], scaleY: PX, delay: 320, duration: 240, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: halo, alpha: 1, y: -24, delay: 380, duration: 300, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: wl, angle: { from: 18, to: -24 }, duration: 140, yoyo: true, repeat: 10, delay: 560, ease: 'Sine.InOut' });
    this.scene.tweens.add({ targets: wr, angle: { from: -18, to: 24 }, duration: 140, yoyo: true, repeat: 10, delay: 560, ease: 'Sine.InOut' });
    this.scene.time.delayedCall(330, () => { this.burst('star', 18, cx, cy, [0xffffff, 0xfff0a0, 0xffc0d0]); this.ring(cx, cy, 0xfff0c0, 3, 500, 'circle_02', 0.8); });
    const sway = { t: 0 };
    this.scene.tweens.add({
      targets: sway, t: 1, delay: 620, duration: 2200, ease: 'Sine.In',
      onUpdate: () => {
        a.y = cy - sway.t * (cy + 120);
        a.x = cx + Math.sin(sway.t * Math.PI * 3) * 50;
        if (Math.random() < 0.45) this.burst('star', 1, a.x + (Math.random() - 0.5) * 30, a.y + 10, [0xffffff, 0xfff0a0, 0xffc0d0]);
      },
      onComplete: () => a.destroy(true),
    });
    this.scene.tweens.add({ targets: a, alpha: 0, delay: 2400, duration: 420 });
    this.burst('star', 10, x, y, [0xffffff, 0xff3355]);
    this.scene.time.delayedCall(320, () => this.sfx.angel());
  }

  /** 카드 하나가 칩처럼 튕겨 나가며 사라짐 */
  flyAway(c: Phaser.GameObjects.Container, delay: number): void {
    this.scene.tweens.add({
      targets: c, y: c.y - 140 - Math.random() * 60, x: c.x + (Math.random() - 0.5) * 160,
      angle: (Math.random() - 0.5) * 540, alpha: 0, scale: 0.6, delay, duration: 520, ease: 'Cubic.In',
      onStart: () => { this.burst('coin', 6, c.x, c.y); this.burst('dust', 8, c.x, c.y, 0xffffff); this.sfx.blip(600 + Math.random() * 400, 0.06, 0.05); },
      onComplete: () => c.destroy(),
    });
  }

  /** 한 번의 이동에서 합체가 여러 번: 콤보 표시 */
  combo(count: number, x: number, y: number): void {
    if (count < 2) return;
    const colors = ['#ffd166', '#ff9f1c', '#ff5e8a', '#9b5cff', '#4cc9f0'];
    this.floatText(x, y, `COMBO ×${count}`, colors[Math.min(count - 2, colors.length - 1)], count >= 3 ? 36 : 24, 40);
    this.onMarquee?.('race', 300 + count * 150);
    this.shake(2 + count * 1.5, 160);
    if (count >= 3) this.burst('star', 6 * count, x, y, [0xffd166, 0xffffff]);
  }

  /** 첫 기록 달성(최고 타일 갱신) 시 화면 아래에서 폭죽 */
  celebrate(): void {
    const cols = [0xff5e8a, 0xffd166, 0x4cc9f0, 0x9b5cff, 0x7ccf2e];
    this.burst('confetti', 40, VIEW_W * 0.15, VIEW_H + 20, cols);
    this.burst('confetti', 40, VIEW_W * 0.85, VIEW_H + 20, cols);
  }

  /** 동전 비 (메뉴/결과 화면용) */
  coinRain(n: number): void {
    const e = this.emitters.rain;
    const count = Math.round(n * this.L.particles);
    for (let i = 0; i < count; i++) e.explode(1, Math.random() * VIEW_W, -20 - Math.random() * 120);
  }
}
