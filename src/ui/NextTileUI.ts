import Phaser from 'phaser';
import type { NextPreview } from '../systems/Board';
import { COLORS, FONT_NUM, lighten, valueColor } from './Theme';
import { tileTexture, tileOrigin, numberColor, numberStroke, numberFontSize, TEX_SCALE } from './TileTextures';

const CARD = 64;

/** 다음 타일 예고 카드. 보너스일 때는 후보 최대 3개를 나란히 보여준다 (원작 방식). */
export class NextTileUI {
  private scene: Phaser.Scene;
  private root: Phaser.GameObjects.Container;
  private items: Phaser.GameObjects.Container;
  private tag: Phaser.GameObjects.Text;
  private glow: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.scene = scene;
    this.root = scene.add.container(x, y).setDepth(20);
    const label = scene.add.text(0, -CARD / 2 - 18, 'NEXT', {
      fontFamily: FONT_NUM, fontSize: '15px', color: COLORS.textDim,
    }).setOrigin(0.5).setLetterSpacing(4);
    this.glow = scene.add.image(0, 0, 'fx-light_01').setBlendMode('ADD').setScale(0.9).setAlpha(0);
    this.items = scene.add.container(0, 0);
    this.tag = scene.add.text(0, CARD / 2 + 16, 'BONUS', {
      fontFamily: FONT_NUM, fontSize: '14px', color: COLORS.goldHex,
    }).setOrigin(0.5).setLetterSpacing(3).setAlpha(0);
    this.root.add([this.glow, label, this.items, this.tag]);
  }

  get x(): number { return this.root.x; }
  get y(): number { return this.root.y; }

  private mini(v: number, size: number, x: number): Phaser.GameObjects.Container {
    const img = this.scene.add.image(0, 0, tileTexture(this.scene, v, size));
    const [ox, oy] = tileOrigin(size);
    img.setOrigin(ox, oy).setScale(1 / TEX_SCALE);
    const t = this.scene.add.text(0, -1, String(v), {
      fontFamily: FONT_NUM, fontSize: `${numberFontSize(v, size)}px`, color: numberColor(v),
      stroke: numberStroke(v), strokeThickness: v <= 2 || v >= 384 ? 5 : 0,
    }).setOrigin(0.5);
    return this.scene.add.container(x, 0, [img, t]);
  }

  /** 하위 호환 */
  update(value: number): void { this.updatePreview({ value, bonus: false, candidates: [value] }); }

  updatePreview(p: NextPreview): void {
    this.items.removeAll(true);
    if (p.bonus && p.candidates.length > 1) {
      const n = p.candidates.length;
      const size = 48, step = 54;
      p.candidates.forEach((v, i) => this.items.add(this.mini(v, size, (i - (n - 1) / 2) * step)));
      this.tag.setText('BONUS').setAlpha(1);
    } else {
      this.items.add(this.mini(p.value, CARD, 0));
      this.tag.setAlpha(p.bonus ? 1 : 0).setText('BONUS');
    }
    const col = p.bonus ? COLORS.gold : valueColor(p.value);
    this.glow.setTint(lighten(col, 0.2));
    this.scene.tweens.killTweensOf([this.items, this.glow]);
    this.items.setScale(0.6).setAngle(p.bonus ? -8 : 0);
    this.scene.tweens.add({ targets: this.items, scale: 1, angle: 0, duration: 220, ease: 'Back.Out' });
    this.glow.setAlpha(p.bonus ? 0.9 : 0.35);
    this.scene.tweens.add({ targets: this.glow, alpha: p.bonus ? 0.45 : 0.12, duration: 500 });
  }
}
