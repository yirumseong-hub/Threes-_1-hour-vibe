import Phaser from 'phaser';
import type { NextPreview } from '../systems/Board';
import { COLORS, PX, lighten, valueColor, tileLabel, JOKER } from './Theme';
import { tileTexture, tileOrigin, numberColor, numberStroke, numberFontSize, numberFont, TEX_SCALE } from './TileTextures';
import { txt } from './Pixel';

const CARD = 66;

/** 다음 타일 예고 카드. 보너스일 때는 후보 최대 3개를 부채꼴로 펼쳐 보여준다 (원작 방식). */
export class NextTileUI {
  private scene: Phaser.Scene;
  private root: Phaser.GameObjects.Container;
  private items: Phaser.GameObjects.Container;
  private tag: Phaser.GameObjects.Text;
  private glow: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.scene = scene;
    this.root = scene.add.container(x, y).setDepth(20);
    this.glow = scene.add.image(0, 0, 'fx-light_01').setBlendMode('ADD').setScale(0.75).setAlpha(0);
    this.items = scene.add.container(0, 0);
    this.tag = txt(scene, 0, CARD / 2 + 12, 'BONUS!', { size: 12, color: COLORS.goldHex, stroke: '#0d0a14', sw: 4 }).setOrigin(0.5).setAlpha(0);
    this.root.add([this.glow, this.items, this.tag]);
    // 보너스 태그는 계속 깜빡이지 않고 좌우로 흔들림 (광과민 안전)
    scene.tweens.add({ targets: this.tag, angle: { from: -6, to: 6 }, duration: 260, yoyo: true, repeat: -1 });
  }

  get x(): number { return this.root.x; }
  get y(): number { return this.root.y; }

  private mini(v: number, size: number, x: number, angle = 0): Phaser.GameObjects.Container {
    const img = this.scene.add.image(0, 0, tileTexture(this.scene, v, size));
    const [ox, oy] = tileOrigin(size);
    img.setOrigin(ox, oy).setScale(1 / TEX_SCALE);
    const t = txt(this.scene, 0, -PX, tileLabel(v), {
      font: numberFont(v), size: Math.max(12, numberFontSize(v, size)), color: numberColor(v), stroke: numberStroke(v), sw: size >= 60 ? 6 : 4,
    }).setOrigin(0.5);
    return this.scene.add.container(x, 0, [img, t]).setAngle(angle);
  }

  /** 하위 호환 */
  update(value: number): void { this.updatePreview({ value, bonus: false, candidates: [value] }); }

  updatePreview(p: NextPreview): void {
    this.items.removeAll(true);
    if (p.bonus && p.candidates.length > 1) {
      const n = p.candidates.length;
      p.candidates.forEach((v, i) => {
        const k = i - (n - 1) / 2;
        const c = this.mini(v, 42, k * 26, k * 10);
        c.y = Math.abs(k) * 4;
        this.items.add(c);
      });
    } else {
      this.items.add(this.mini(p.value, CARD, 0));
    }
    this.tag.setText(p.value === JOKER ? 'JOKER!' : 'BONUS!').setAlpha(p.bonus || p.value === JOKER ? 1 : 0);
    const col = p.bonus ? COLORS.gold : valueColor(p.value);
    if (p.value === JOKER) this.tag.setColor('#ff8fd8');
    else this.tag.setColor(COLORS.goldHex);
    this.glow.setTint(lighten(col, 0.2));
    this.scene.tweens.killTweensOf([this.items, this.glow]);
    // 카드가 뒤집혀 나오는 느낌: 가로로 접혔다 펴짐
    this.items.setScale(0.1, 1).setY(-6);
    this.scene.tweens.add({ targets: this.items, scaleX: 1, y: 0, duration: 200, ease: 'Back.Out' });
    this.glow.setAlpha(p.bonus || p.value === JOKER ? 0.9 : 0.45);
    this.scene.tweens.add({ targets: this.glow, alpha: p.bonus ? 0.5 : 0.18, duration: 500 });
  }
}
