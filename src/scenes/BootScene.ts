import Phaser from 'phaser';
import { preloadFx } from '../fx/FxDirector';
import { preloadSfx } from '../fx/Sfx';
import { setupCamera } from '../ui/Camera';
import { COLORS, FONT_NUM, VIEW_W, VIEW_H } from '../ui/Theme';

/** 에셋 로드. 실패한 파일이 있어도 게임은 진행한다 (연출만 빠짐). */
export class BootScene extends Phaser.Scene {
  constructor() { super('BootScene'); }

  preload(): void {
    setupCamera(this);
    const bar = this.add.rectangle(VIEW_W / 2 - 120, VIEW_H / 2 + 30, 0, 6, COLORS.accent).setOrigin(0, 0.5);
    this.add.rectangle(VIEW_W / 2, VIEW_H / 2 + 30, 240, 6, COLORS.panel).setDepth(-1);
    this.add.text(VIEW_W / 2, VIEW_H / 2 - 10, 'THREES!', { fontFamily: FONT_NUM, fontSize: '44px', color: COLORS.text }).setOrigin(0.5);
    this.load.on('progress', (p: number) => { bar.width = 240 * p; });
    this.load.on('loaderror', (f: Phaser.Loader.File) => console.warn('에셋 로드 실패:', f.key));
    preloadFx(this);
    preloadSfx(this);
  }

  create(): void {
    this.scene.start('MenuScene');
  }
}
