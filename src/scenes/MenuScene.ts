import Phaser from 'phaser';
import { SaveManager } from '../utils/SaveManager';
import { openNameInput } from '../utils/NameInput';
import { setupCamera } from '../ui/Camera';
import { Background } from '../fx/Background';
import { Sfx } from '../fx/Sfx';
import { COLORS, FONT_NUM, FONT_UI, VIEW_W, isLegendary } from '../ui/Theme';
import { tileTexture, tileOrigin, numberColor, numberStroke, numberFontSize, TEX_SCALE } from '../ui/TileTextures';
import { Settings } from '../utils/SettingsManager';

export class MenuScene extends Phaser.Scene {
  private save = new SaveManager();
  private greetingText!: Phaser.GameObjects.Text;
  private sfx!: Sfx;

  constructor() { super('MenuScene'); }

  private tile(x: number, y: number, v: number, size: number): Phaser.GameObjects.Container {
    const img = this.add.image(0, 0, tileTexture(this, v, size));
    const [ox, oy] = tileOrigin(size);
    img.setOrigin(ox, oy).setScale(1 / TEX_SCALE);
    const t = this.add.text(0, -1, String(v), {
      fontFamily: FONT_NUM, fontSize: `${numberFontSize(v, size)}px`, color: numberColor(v),
      stroke: numberStroke(v), strokeThickness: v <= 2 || isLegendary(v) ? 5 : 0,
    }).setOrigin(0.5);
    return this.add.container(x, y, [img, t]);
  }

  create(): void {
    setupCamera(this);
    new Background(this);
    this.sfx = new Sfx(this);
    const cx = VIEW_W / 2;

    // ── 상단 바 ──
    this.greetingText = this.add.text(20, 26, `${this.save.loadName()}님 환영합니다!`, {
      fontFamily: FONT_UI, fontSize: '17px', color: COLORS.textDim,
    });
    const nameBtn = this.add.text(VIEW_W - 20, 22, '이름 바꾸기', {
      fontFamily: FONT_UI, fontSize: '15px', color: COLORS.text, backgroundColor: '#241a45', padding: { x: 12, y: 7 },
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    nameBtn.on('pointerdown', () => {
      this.sfx.play('click', { volume: 0.5 });
      this.input.enabled = false;
      openNameInput(this.save.loadName(),
        n => { this.input.enabled = true; this.save.saveName(n); this.greetingText.setText(`${n}님 환영합니다!`); },
        () => { this.input.enabled = true; });
    });

    // ── 타이틀: 타일 1·2·3이 통통 튀며 등장 ──
    const ty = 150;
    [1, 2, 3].forEach((v, i) => {
      const t = this.tile(cx - 92 + i * 92, ty - 40, v, 78).setScale(0).setAngle(-15 + i * 15);
      this.tweens.add({ targets: t, scale: 1, angle: (i - 1) * 6, delay: 120 + i * 110, duration: 420, ease: 'Back.Out',
        onStart: () => this.sfx.merge(i * 2, 0.5) });
      this.tweens.add({ targets: t, y: ty - 48, duration: 900 + i * 120, delay: 600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    });
    const title = this.add.text(cx, ty + 52, 'THREES!', {
      fontFamily: FONT_NUM, fontSize: '68px', color: '#ffffff', stroke: '#ff5e8a', strokeThickness: 12,
    }).setOrigin(0.5).setShadow(0, 6, '#0b0718', 0, true, true).setScale(0.3).setAlpha(0);
    this.tweens.add({ targets: title, scale: 1, alpha: 1, delay: 450, duration: 380, ease: 'Back.Out' });

    // ── 규칙 카드 ──
    const ry = 300, rw = 420, rh = 196;
    const g = this.add.graphics();
    g.fillStyle(COLORS.panelEdge, 1); g.fillRoundedRect(cx - rw / 2, ry + 4, rw, rh, 20);
    g.fillStyle(COLORS.panel, 1); g.fillRoundedRect(cx - rw / 2, ry, rw, rh, 20);
    this.add.text(cx, ry + 22, '규칙', { fontFamily: FONT_UI, fontSize: '16px', color: COLORS.textDim }).setOrigin(0.5);

    const row = (y: number, a: number, b: number, r: number) => {
      [a, '+', b, '=', r].forEach((it, i) => {
        const x = cx - 182 + i * 34;
        if (typeof it === 'number') this.tile(x, y, it, 32);
        else this.add.text(x, y - 2, it, { fontFamily: FONT_NUM, fontSize: '20px', color: COLORS.textDim }).setOrigin(0.5);
      });
    };
    row(ry + 64, 1, 2, 3);
    row(ry + 112, 3, 3, 6);
    const tip = (y: number, s: string) => this.add.text(cx - 2, y, s, {
      fontFamily: FONT_UI, fontSize: '15px', color: COLORS.text, lineSpacing: 4,
    }).setOrigin(0, 0.5);
    tip(ry + 56, '밀면 모든 타일이\n딱 한 칸만 움직여요');
    tip(ry + 112, '같은 수(3 이상)끼리\n또는 1과 2가 합쳐져요');
    this.add.text(cx, ry + 164, '새 타일은 밀린 줄의 반대편에서 등장 · 위의 NEXT를 보고 계획하세요', {
      fontFamily: FONT_UI, fontSize: '13px', color: COLORS.textDim, wordWrap: { width: rw - 30 }, align: 'center',
    }).setOrigin(0.5);

    // ── 버튼 ──
    const by = 580;
    this.bigButton(cx - 60, by, 104, COLORS.accent, 0xd13358, '▶', () => this.scene.start('GameScene'));
    this.bigButton(cx + 64, by, 80, COLORS.panelEdge, COLORS.panel, '🏆', () => this.scene.start('RankingScene'));

    const best = this.save.loadHighScore();
    const bestTile = Settings.bestTile;
    this.add.text(cx, 664, best > 0 ? `최고 점수 ${best}${bestTile ? `  ·  최고 타일 ${bestTile}` : ''}` : '첫 판을 시작해 보세요!', {
      fontFamily: FONT_UI, fontSize: '16px', color: COLORS.goldHex,
    }).setOrigin(0.5);

    this.input.keyboard?.on('keydown-ENTER', () => this.scene.start('GameScene'));
    this.input.keyboard?.on('keydown-SPACE', () => this.scene.start('GameScene'));
  }

  private bigButton(x: number, y: number, size: number, face: number, lip: number, icon: string, onTap: () => void): void {
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(lip, 1); g.fillRoundedRect(-size / 2, -size / 2 + 7, size, size, 24);
    g.fillStyle(face, 1); g.fillRoundedRect(-size / 2, -size / 2, size, size, 24);
    g.fillStyle(0xffffff, 0.18); g.fillRoundedRect(-size / 2 + 8, -size / 2 + 6, size - 16, size * 0.3, 14);
    const t = this.add.text(0, -2, icon, { fontFamily: FONT_UI, fontSize: `${Math.round(size * 0.42)}px`, color: '#ffffff' }).setOrigin(0.5);
    c.add([g, t]);
    c.setSize(size, size).setInteractive({ useHandCursor: true });
    c.on('pointerover', () => this.tweens.add({ targets: c, scale: 1.06, duration: 120 }));
    c.on('pointerout', () => this.tweens.add({ targets: c, scale: 1, duration: 120 }));
    c.on('pointerdown', () => {
      c.disableInteractive();
      this.sfx.play('click', { volume: 0.6 });
      this.tweens.add({ targets: c, scale: 0.88, duration: 70, yoyo: true, ease: 'Quad.Out', onComplete: onTap });
    });
  }
}
