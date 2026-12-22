import Phaser from 'phaser';
import { VIEW_W, VIEW_H, COLORS, lighten } from '../ui/Theme';
import { swirlShader, vec3, Vec3 } from './Shaders';
import { Settings } from '../utils/SettingsManager';

export interface BgPalette { c1: number; c2: number; c3: number; spin: number; twinkle: number }

export const PALETTES: Record<string, BgPalette> = {
  menu: { c1: 0xc2104f, c2: 0x2a2fb8, c3: 0x14081f, spin: 1.1, twinkle: 1 },
  game: { c1: 0x6e0f2c, c2: 0x0d4c55, c3: 0x0c0713, spin: 0.55, twinkle: 0.35 },
  rank: { c1: 0x0e5a39, c2: 0x8a5a0c, c3: 0x07110b, spin: 0.7, twinkle: 0.8 },
  over: { c1: 0x3a0d5e, c2: 0x7a0f2e, c3: 0x0a0612, spin: 0.5, twinkle: 0.5 },
};

const isWebGL = (s: Phaser.Scene) => s.game.renderer.type === Phaser.WEBGL;

/**
 * 배경: WebGL이면 소용돌이 셰이더, 아니면 그라데이션.
 * 위에 픽셀 별이 반짝반짝 (카지노 조명). 큰 합체 때 색이 번지고 회전이 빨라진다.
 */
export class Background {
  private scene: Phaser.Scene;
  private shader?: Phaser.GameObjects.Shader;
  private pal: BgPalette;
  private cur: { c1: Vec3; c2: Vec3; c3: Vec3; spin: number };
  private target: { c1: Vec3; c2: Vec3; c3: Vec3; spin: number };
  private twinkleTimer = 0;

  constructor(scene: Phaser.Scene, palette: keyof typeof PALETTES = 'game') {
    this.scene = scene;
    this.pal = PALETTES[palette];
    const low = Settings.fxLevel === 'low';
    this.cur = { c1: vec3(this.pal.c1), c2: vec3(this.pal.c2), c3: vec3(this.pal.c3), spin: this.pal.spin * (low ? 0.4 : 1) };
    this.target = { ...this.cur };

    if (isWebGL(scene)) {
      this.shader = scene.add.shader(swirlShader(this.pal.c1, this.pal.c2, this.pal.c3), VIEW_W / 2, VIEW_H / 2, VIEW_W * 1.2, VIEW_H * 1.2).setDepth(-20);
    } else {
      // Canvas 대체: 그라데이션 캔버스 텍스처 + 천천히 떠도는 색 덩어리
      const key = `bg-${palette}`;
      if (!scene.textures.exists(key)) {
        const t = scene.textures.createCanvas(key, 64, 96)!;
        const ctx = t.getContext();
        const h = (c: number) => '#' + c.toString(16).padStart(6, '0');
        const g = ctx.createRadialGradient(20, 30, 4, 32, 48, 70);
        g.addColorStop(0, h(this.pal.c1)); g.addColorStop(0.55, h(this.pal.c2)); g.addColorStop(1, h(this.pal.c3));
        ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 96); t.refresh();
      }
      const img = scene.add.image(VIEW_W / 2, VIEW_H / 2, key).setDisplaySize(VIEW_W * 1.3, VIEW_H * 1.3).setDepth(-20);
      scene.tweens.add({ targets: img, angle: 6, scale: img.scale * 1.08, duration: 6000, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, this.tick, this));
  }

  private mix(a: Vec3, b: Vec3, k: number): Vec3 {
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
  }

  private tick(_t: number, dt: number): void {
    const k = 1 - Math.pow(0.02, dt / 1000);
    this.cur.c1 = this.mix(this.cur.c1, this.target.c1, k);
    this.cur.c2 = this.mix(this.cur.c2, this.target.c2, k);
    this.cur.c3 = this.mix(this.cur.c3, this.target.c3, k);
    this.cur.spin += (this.target.spin - this.cur.spin) * k;
    if (this.shader) {
      this.shader.setUniform('uC1.value', this.cur.c1);
      this.shader.setUniform('uC2.value', this.cur.c2);
      this.shader.setUniform('uC3.value', this.cur.c3);
      this.shader.setUniform('uSpin.value', this.cur.spin);
    }
    // 반짝이: 화면 아무 데나 픽셀 별이 피었다 진다
    const rate = this.pal.twinkle * (Settings.fxLevel === 'low' ? 0.3 : 1);
    this.twinkleTimer -= dt;
    if (rate > 0 && this.twinkleTimer <= 0) {
      this.twinkleTimer = 140 / rate + (Math.random() * 160) / rate;
      this.twinkle();
    }
  }

  private twinkle(): void {
    const x = Math.random() * VIEW_W, y = Math.random() * VIEW_H;
    const s = this.scene.add.image(x, y, Math.random() < 0.7 ? 'px-star' : 'px-spark')
      .setScale(0).setDepth(-10).setTint([0xffffff, COLORS.brass, 0xff8fb0, 0x8fe6ff][Math.floor(Math.random() * 4)]);
    const peak = 3 * (1 + Math.floor(Math.random() * 2));
    this.scene.tweens.add({ targets: s, scale: peak, duration: 260, yoyo: true, hold: 200, ease: 'Stepped', easeParams: [3], onComplete: () => s.destroy() });
  }

  /** 큰 합체: 배경이 그 색으로 물들고 소용돌이가 빨라졌다가 돌아온다 */
  pulse(color: number, strength = 1): void {
    const base = this.pal;
    this.target = { c1: vec3(color), c2: vec3(lighten(color, 0.35)), c3: vec3(base.c3), spin: base.spin * (2 + 3 * strength) };
    this.cur.spin = this.target.spin;
    this.scene.time.delayedCall(900 + 900 * strength, () => {
      this.target = { c1: vec3(base.c1), c2: vec3(base.c2), c3: vec3(base.c3), spin: base.spin };
    });
  }
}
