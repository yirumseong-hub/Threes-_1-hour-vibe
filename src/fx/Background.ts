import Phaser from 'phaser';
import { COLORS, VIEW_W, VIEW_H } from '../ui/Theme';

/** 움직이는 배경: 세로 그라데이션 + 천천히 떠다니는 빛 덩어리 + 비네트. 큰 합체 때 색이 번진다. */
export class Background {
  private scene: Phaser.Scene;
  private blobs: Phaser.GameObjects.Image[] = [];
  private pulseRect: Phaser.GameObjects.Rectangle;
  private baseTints = [0x5b3cc4, 0xff5e8a, 0x2fa8e8, 0x9b5cff];

  constructor(scene: Phaser.Scene, animated = true) {
    this.scene = scene;
    const key = 'bg-grad';
    if (!scene.textures.exists(key)) {
      const tex = scene.textures.createCanvas(key, 4, 256)!;
      const ctx = tex.getContext();
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#' + COLORS.bgTop.toString(16).padStart(6, '0'));
      g.addColorStop(1, '#' + COLORS.bgBottom.toString(16).padStart(6, '0'));
      ctx.fillStyle = g; ctx.fillRect(0, 0, 4, 256);
      tex.refresh();
    }
    scene.add.image(VIEW_W / 2, VIEW_H / 2, key).setDisplaySize(VIEW_W * 1.4, VIEW_H * 1.4).setDepth(-20);

    const spots = [[0.15, 0.2], [0.85, 0.35], [0.3, 0.85], [0.8, 0.9]];
    spots.forEach(([fx, fy], i) => {
      const b = scene.add.image(VIEW_W * fx, VIEW_H * fy, 'fx-light_01')
        .setTint(this.baseTints[i]).setBlendMode('ADD').setAlpha(0.22).setScale(2.4).setDepth(-19);
      this.blobs.push(b);
      if (animated) {
        scene.tweens.add({
          targets: b, x: b.x + Phaser.Math.Between(-60, 60), y: b.y + Phaser.Math.Between(-50, 50),
          scale: 2.4 + Math.random() * 0.8, duration: 5000 + i * 1300, yoyo: true, repeat: -1, ease: 'Sine.InOut',
        });
      }
    });

    // 비네트
    const vk = 'bg-vignette';
    if (!scene.textures.exists(vk)) {
      const t = scene.textures.createCanvas(vk, 256, 256)!;
      const c = t.getContext();
      const rg = c.createRadialGradient(128, 128, 60, 128, 128, 180);
      rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,0,0,0.55)');
      c.fillStyle = rg; c.fillRect(0, 0, 256, 256); t.refresh();
    }
    scene.add.image(VIEW_W / 2, VIEW_H / 2, vk).setDisplaySize(VIEW_W * 1.5, VIEW_H * 1.5).setDepth(-15);

    this.pulseRect = scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W * 1.5, VIEW_H * 1.5, 0xffffff, 0)
      .setBlendMode('ADD').setDepth(-14);
  }

  /** 큰 합체: 배경 전체가 그 색으로 물들었다가 빠진다 */
  pulse(color: number, strength = 1): void {
    this.scene.tweens.killTweensOf(this.pulseRect);
    this.pulseRect.setFillStyle(color, 0.22 * strength);
    this.scene.tweens.add({ targets: this.pulseRect, fillAlpha: 0, duration: 900, ease: 'Quad.Out' });
    for (const b of this.blobs) {
      b.setTint(color);
      this.scene.tweens.add({ targets: b, alpha: 0.4, duration: 120, yoyo: true, hold: 300, onComplete: () => b.setAlpha(0.22) });
    }
    this.scene.time.delayedCall(1400, () => this.blobs.forEach((b, i) => b.setTint(this.baseTints[i])));
  }
}
