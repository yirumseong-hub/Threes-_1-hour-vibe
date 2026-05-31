import Phaser from 'phaser';
import { getTileColor, getTileTextColor } from './BoardRenderer';

const FONT = "'Nunito', 'Arial Rounded MT Bold', Arial, sans-serif";
const BOX = 60;
const R = 12;
const BORDER_PX = 4;

function borderColor(hex: number, v: number): number {
  const factor = v <= 2 ? 0.80 : 0.88;
  const r = Math.floor(((hex >> 16) & 0xff) * factor);
  const g = Math.floor(((hex >> 8)  & 0xff) * factor);
  const b = Math.floor((hex & 0xff)          * factor);
  return (r << 16) | (g << 8) | b;
}

export class NextTileUI {
  private gfx: Phaser.GameObjects.Graphics;
  private valueText: Phaser.GameObjects.Text;
  private bx: number;
  private by: number;
  private _scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this._scene = scene;
    this.bx = x;
    this.by = y + 54;

    scene.add.text(x, y, 'NEXT', {
      fontSize: '13px', fontFamily: FONT,
      color: '#9b8e82', fontStyle: 'bold', letterSpacing: 3,
    }).setOrigin(0.5);

    this.gfx = scene.add.graphics();
    this.drawBox(1);

    this.valueText = scene.add.text(this.bx, this.by, '', {
      fontSize: '28px', fontFamily: FONT,
      color: '#9b8e82', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(1);
  }

  private drawBox(value: number): void {
    const col = getTileColor(value);
    this.gfx.clear();
    this.gfx.fillStyle(col, 1);
    this.gfx.fillRoundedRect(this.bx - BOX / 2, this.by - BOX / 2, BOX, BOX, R);
    this.gfx.lineStyle(BORDER_PX, borderColor(col, value), 1);
    this.gfx.strokeRoundedRect(this.bx - BOX / 2, this.by - BOX / 2, BOX, BOX, R);
  }

  update(value: number): void {
    this.drawBox(value);
    this.valueText.setText(String(value));
    this.valueText.setColor(getTileTextColor(value));
    this._scene.tweens.add({
      targets: this.valueText, scaleX: 1.25, scaleY: 1.25,
      duration: 90, yoyo: true, ease: 'Sine.easeOut',
    });
  }
}
