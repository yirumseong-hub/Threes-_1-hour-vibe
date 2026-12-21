import Phaser from 'phaser';
import { COLORS, PX, hsv } from '../ui/Theme';
import { Settings } from '../utils/SettingsManager';

export type MarqueeMode = 'chase' | 'alt' | 'rainbow' | 'race';

interface Bulb { off: Phaser.GameObjects.Image; on: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image }

/**
 * 카지노 간판의 전구 테두리. 사각형 둘레를 따라 전구를 박고 패턴으로 점멸한다.
 *  chase: 3칸씩 흘러가는 기본    alt: 짝/홀 교대    race: 빠른 질주(콤보)    rainbow: 무지개 질주(뇌절)
 */
export class Marquee {
  private scene: Phaser.Scene;
  private bulbs: Bulb[] = [];
  private phase = 0;
  private base: MarqueeMode;
  private mode: MarqueeMode;
  private until = 0;
  private color: number;

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, spacing: number, depth: number,
    o: { color?: number; mode?: MarqueeMode } = {}) {
    this.scene = scene;
    this.color = o.color ?? COLORS.brass;
    this.base = this.mode = o.mode ?? 'chase';
    const pts: [number, number][] = [];
    const nx = Math.max(2, Math.round(w / spacing)), ny = Math.max(2, Math.round(h / spacing));
    for (let i = 0; i < nx; i++) pts.push([x + (i * w) / nx, y]);
    for (let i = 0; i < ny; i++) pts.push([x + w, y + (i * h) / ny]);
    for (let i = 0; i < nx; i++) pts.push([x + w - (i * w) / nx, y + h]);
    for (let i = 0; i < ny; i++) pts.push([x, y + h - (i * h) / ny]);
    const glowOk = scene.game.renderer.type === Phaser.WEBGL;
    for (const [bx, by] of pts) {
      const rx = Math.round(bx / PX) * PX, ry = Math.round(by / PX) * PX;
      const off = scene.add.image(rx, ry, 'bulb-off').setScale(PX).setDepth(depth);
      const glow = scene.add.image(rx, ry, 'fx-light_01').setBlendMode('ADD').setScale(0.2).setAlpha(glowOk ? 0.5 : 0).setDepth(depth);
      const on = scene.add.image(rx, ry, 'bulb-on').setScale(PX).setDepth(depth + 0.1);
      this.bulbs.push({ off, on, glow });
    }
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, this.tick, this));
  }

  /** 잠시 다른 패턴으로 */
  burst(mode: MarqueeMode, ms: number): void {
    this.mode = mode;
    this.until = this.scene.game.loop.time + ms;
  }

  setBase(mode: MarqueeMode): void { this.base = mode; }

  private tick(_t: number, dt: number): void {
    const now = this.scene.game.loop.time;
    if (this.until && now > this.until) { this.mode = this.base; this.until = 0; }
    const low = Settings.fxLevel === 'low';
    const speed = { chase: 7, alt: 2.6, race: 22, rainbow: 16 }[this.mode] * (low ? 0.5 : 1);
    this.phase += (dt / 1000) * speed;
    const n = this.bulbs.length;
    const step = Math.floor(this.phase);
    this.bulbs.forEach((b, i) => {
      let lit: boolean;
      let col = this.color;
      switch (this.mode) {
        case 'alt': lit = (i + step) % 2 === 0; break;
        case 'race': lit = ((i - step) % 6 + 6) % 6 < 2; break;
        case 'rainbow':
          lit = ((i - step) % 4 + 4) % 4 < 3;
          col = hsv(((i / n) + this.phase * 0.02) % 1, 0.75, 1);
          break;
        default: lit = ((i - step) % 3 + 3) % 3 !== 0;
      }
      b.on.setVisible(lit).setTint(lit ? col : 0xffffff);
      b.glow.setVisible(lit).setTint(col);
    });
  }
}
