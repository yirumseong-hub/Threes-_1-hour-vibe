import Phaser from 'phaser';
import { SaveManager } from '../utils/SaveManager';
import { startWithName } from '../utils/NameInput';
import { setupCamera } from '../ui/Camera';
import { Background } from '../fx/Background';
import { Marquee } from '../fx/Marquee';
import { FxDirector } from '../fx/FxDirector';
import { Sfx } from '../fx/Sfx';
import { Music } from '../fx/Music';
import { fmtScore } from '../ui/Theme';
import { COLORS, PX, VIEW_W, tileLabel } from '../ui/Theme';
import { tileTexture, tileOrigin, numberColor, numberStroke, numberFontSize, numberFont, TEX_SCALE } from '../ui/TileTextures';
import { panel, txt, BouncyText, chipButton, ticketButton } from '../ui/Pixel';
import { Settings } from '../utils/SettingsManager';

export class MenuScene extends Phaser.Scene {
  private save = new SaveManager();
  private sfx!: Sfx;
  private fx!: FxDirector;
  private demoStep = 0;

  constructor() { super('MenuScene'); }

  private card(x: number, y: number, v: number, size = 99): Phaser.GameObjects.Container {
    const img = this.add.image(0, 0, tileTexture(this, v, size));
    const [ox, oy] = tileOrigin(size);
    img.setOrigin(ox, oy).setScale(1 / TEX_SCALE);
    const t = txt(this, 0, -PX, tileLabel(v), {
      font: numberFont(v), size: numberFontSize(v, size), color: numberColor(v), stroke: numberStroke(v), sw: 6,
    }).setOrigin(0.5);
    return this.add.container(x, y, [img, t]).setDepth(15);
  }

  create(): void {
    setupCamera(this);
    new Background(this, 'menu');
    this.sfx = new Sfx(this);
    Music.get(this)?.setMode('menu');
    this.fx = new FxDirector(this, this.sfx, { left: 0, top: 0, size: VIEW_W, cellX: c => c, cellY: r => r });
    const cx = VIEW_W / 2;

    // ── 간판: 붉은 판 + 황동 테 + 전구 ──
    const sx = 30, sy = 30, sw = 480, sh = 174;
    panel(this, sx, sy, sw, sh, 'sign', { fill: COLORS.red, trim: COLORS.brass, rivets: COLORS.brass, lip: 4, r: 4 }).setDepth(10);
    new Marquee(this, sx + 12, sy + 12, sw - 24, sh - 30, 30, 12, { mode: 'chase' });
    const title = new BouncyText(this, cx, sy + 72, 'THREES', {
      size: 60, stroke: '#0d0a14', sw: 10, colors: ['#fff8ec', '#ffc93c', '#fff8ec', '#ffc93c', '#fff8ec', '#ffc93c'],
    });
    title.setDepth(14); title.amp = 5; title.rot = 4;
    const sub = txt(this, cx, sy + 126, '♦ PIXEL CASINO EDITION ♦', { size: 12, color: COLORS.goldHex }).setOrigin(0.5).setDepth(14);
    this.tweens.add({ targets: sub, scale: 1.06, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    title.setScale(0.2);
    this.tweens.add({ targets: title, scale: 1, duration: 500, ease: 'Back.Out', onStart: () => this.sfx.coins(6) });

    // ── 합체 시연: 1 + 2 → 3, 3 + 3 → 6 … 반복 ──
    this.demoLoop(cx, 288);

    // ── 규칙 카드 (펠트) ──
    const ry = 354;
    panel(this, 30, ry, 480, 180, 'rules', { fill: COLORS.felt, trim: COLORS.brass, lip: 3 }).setDepth(10);
    txt(this, cx, ry + 21, 'HOW TO PLAY', { size: 12, color: COLORS.goldHex }).setOrigin(0.5).setDepth(11);
    const lines: [string, string][] = [
      ['♠', '밀면 모든 카드가 딱 한 칸만 움직여요'],
      ['♥', '1+2=3, 그다음은 같은 수(3 이상)끼리 합체'],
      ['♦', '새 카드는 밀린 줄의 반대편에서 등장해요'],
      ['★', '조커는 아무 카드와 합체해 두 배로!'],
      ['♥', '하트 3개: 막히면 하나 쓰고 작은 카드 싹 정리'],
    ];
    lines.forEach(([s, l], i) => {
      txt(this, 57, ry + 50 + i * 24, s, { size: 12, color: i === 1 || i === 4 ? COLORS.redHex : i === 3 ? COLORS.goldHex : '#fff8ec' }).setOrigin(0.5).setDepth(11);
      txt(this, 72, ry + 50 + i * 24, l, { size: 12, color: '#fff8ec' }).setOrigin(0, 0.5).setDepth(11);
    });

    // ── 버튼: 칩(PLAY) + 티켓(RANKING) ──
    const by = 612;
    const play = chipButton(this, 168, by, 19, COLORS.red, 'PLAY', () => this.play(), {
      size: 24, sfx: () => this.sfx.play('click', { volume: 0.6 }),
    }).setDepth(20);
    this.tweens.add({ targets: play, y: by - 6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    ticketButton(this, 381, by - 3, 210, 78, COLORS.brass, 'RANKING', () => this.scene.start('RankingScene'), {
      size: 24, sfx: () => this.sfx.play('click', { volume: 0.6 }),
    }).setDepth(20).setAngle(-4);

    const best = this.save.loadHighScore();
    const bestTile = Settings.bestTile;
    txt(this, cx, 700, best > 0 ? `BEST ${fmtScore(best)}${bestTile ? `  ·  최고 카드 ${bestTile}` : ''}` : '첫 판을 시작해 보세요!', {
      size: 12, color: COLORS.goldHex,
    }).setOrigin(0.5).setDepth(11);

    // 가끔 동전 비
    this.time.addEvent({ delay: 4200, loop: true, callback: () => { this.fx.coinRain(14); this.sfx.coins(5); } });
    this.time.delayedCall(700, () => this.fx.coinRain(20));

    this.input.keyboard?.on('keydown-ENTER', () => this.play());
    this.input.keyboard?.on('keydown-SPACE', () => this.play());
  }

  /** 매 판 이름을 적어야 시작 */
  private play(): void {
    if (document.getElementById('ni-root')) return;
    startWithName(this, () => this.sfx.coins(6));
  }

  private demoLoop(cx: number, cy: number): void {
    const pairs: [number, number, number][] = [[1, 2, 3], [3, 3, 6], [24, 24, 48]];
    const [a, b, r] = pairs[this.demoStep % pairs.length];
    this.demoStep++;
    const L = this.card(cx - 126, cy, a).setAngle(-10).setAlpha(0);
    const R = this.card(cx + 126, cy, b).setAngle(10).setAlpha(0);
    const plus = txt(this, cx, cy - 3, '+', { size: 36, color: COLORS.goldHex, stroke: '#0d0a14', sw: 6 }).setOrigin(0.5).setDepth(15).setAlpha(0);
    this.tweens.add({ targets: [L, R, plus], alpha: 1, duration: 200 });
    this.tweens.add({ targets: L, x: cx - 4, angle: 0, delay: 650, duration: 220, ease: 'Back.In' });
    this.tweens.add({
      targets: R, x: cx + 4, angle: 0, delay: 650, duration: 220, ease: 'Back.In',
      onStart: () => plus.destroy(),
      onComplete: () => {
        L.destroy(); R.destroy();
        const res = this.card(cx, cy, r).setScale(1.3);
        this.tweens.add({ targets: res, scale: 1, duration: 260, ease: 'Back.Out' });
        this.fx.merge({ x: cx, y: cy, value: r, row: 0, col: 0, chain: this.demoStep % 6, firstTime: false, target: res }, 0);
        this.tweens.add({
          targets: res, y: cy - 8, alpha: 0, delay: 1100, duration: 260,
          onComplete: () => { res.destroy(); this.demoLoop(cx, cy); },
        });
      },
    });
  }
}
