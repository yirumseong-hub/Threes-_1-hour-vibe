import Phaser from 'phaser';
import { Grid } from '../systems/Board';
import { BoardRenderer, BOARD_SIZE } from '../ui/BoardRenderer';
import { SaveManager } from '../utils/SaveManager';
import { RankManager } from '../utils/RankManager';
import { setupCamera } from '../ui/Camera';
import { Background } from '../fx/Background';
import { Marquee } from '../fx/Marquee';
import { FxDirector } from '../fx/FxDirector';
import { Sfx } from '../fx/Sfx';
import { COLORS, FONT_MONO, VIEW_W, VIEW_H, valueColor, lighten, hex } from '../ui/Theme';
import { panel, txt, BouncyText, chipButton, pixTex, pimg } from '../ui/Pixel';

function calcTileScore(value: number): number {
  if (value < 3) return 0;
  return Math.round(Math.pow(3, Math.log2(value / 3) + 1));
}

type ScoringTile = { r: number; c: number; score: number; value: number; id: string };

export class ScoreRevealScene extends Phaser.Scene {
  private grid!: Grid;
  private boardRenderer!: BoardRenderer;
  private totalText!: Phaser.GameObjects.Text;
  private runningTotal = 0;
  private sfx!: Sfx;
  private fx!: FxDirector;
  private shown = { v: 0 };

  constructor() { super('ScoreRevealScene'); }

  init(data: { grid: Grid }): void {
    this.grid = data.grid;
    this.runningTotal = 0;
    this.shown = { v: 0 };
  }

  create(): void {
    setupCamera(this);
    new Background(this, 'over');
    this.sfx = new Sfx(this);
    const bx = (VIEW_W - BOARD_SIZE) / 2, by = 213;
    this.fx = new FxDirector(this, this.sfx, { left: bx, top: by, size: BOARD_SIZE, cellX: c => c, cellY: r => r });

    // 상단: GAME OVER + 합계 표시창
    const title = new BouncyText(this, VIEW_W / 2, 30, 'GAME OVER', { size: 36, stroke: '#0d0a14', sw: 8, colors: ['#ff5a6e', '#fff8ec'] });
    title.setDepth(20); title.amp = 3;
    panel(this, 81, 63, 378, 102, 'total', { fill: COLORS.panel, trim: COLORS.brass, rivets: COLORS.brass, lip: 3 }).setDepth(19);
    pimg(this, 99, 93, pixTex(this, 'lcd-total', 114, 16, p => {
      p.shape(0, 0, 114, 16, 2, COLORS.ink); p.shape(1, 1, 112, 14, 1, 0x170d06);
      for (let y = 2; y < 15; y += 2) p.rect(2, y, 110, 1, 0x000000, 0.35);
    })).setDepth(19);
    txt(this, 99, 80, 'PAYOUT', { size: 12, color: COLORS.goldHex }).setOrigin(0, 0.5).setDepth(20);
    txt(this, 432, 117, '88888888', { font: FONT_MONO, size: 36, color: '#2e1a0a', shadow: false }).setOrigin(1, 0.5).setDepth(20);
    this.totalText = txt(this, 432, 117, '0', { font: FONT_MONO, size: 36, color: '#ffcf4a', shadow: false }).setOrigin(1, 0.5).setDepth(21);
    this.totalText.setShadow(0, 0, '#ff8a00', 10, false, true);

    this.boardRenderer = new BoardRenderer(this, bx, by);
    this.boardRenderer.drawBackground(true);
    this.boardRenderer.marquee?.setBase('alt');
    this.boardRenderer.render(this.grid);

    const tiles: ScoringTile[] = [];
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const tile = this.grid[r][c];
        if (tile && tile.value >= 3) tiles.push({ r, c, score: calcTileScore(tile.value), value: tile.value, id: tile.id });
      }
    // 작은 카드부터 세서 마지막이 가장 크게 터지도록
    tiles.sort((a, b) => a.score - b.score);
    this.time.delayedCall(500, () => this.revealNext(tiles, 0));
  }

  private revealNext(tiles: ScoringTile[], idx: number): void {
    if (idx >= tiles.length) {
      this.time.delayedCall(450, () => this.showResult());
      return;
    }
    const t = tiles[idx];
    const tx = this.boardRenderer.tileX(t.c), ty = this.boardRenderer.tileY(t.r);
    const spr = this.boardRenderer.getSprite(t.id);
    if (spr) {
      this.tweens.add({ targets: spr.container, scale: 1.18, angle: Phaser.Math.Between(-6, 6), duration: 80, yoyo: true, ease: 'Quad.Out' });
    }
    this.fx.floatText(tx, ty - 30, `+${t.score}`, hex(lighten(valueColor(t.value), 0.45)), t.score >= 243 ? 36 : 24, 40);
    this.sfx.merge(Math.min(idx, 13), 0.4);
    if (t.value >= 48) { this.sfx.coins(3); this.fx.shake(3, 120); }

    this.runningTotal += t.score;
    this.tweens.killTweensOf(this.shown);
    this.tweens.add({
      targets: this.shown, v: this.runningTotal, duration: 160,
      onUpdate: () => { this.totalText.setText(String(Math.round(this.shown.v))); this.sfx.tick(); },
    });
    this.tweens.killTweensOf(this.totalText);
    this.totalText.setScale(1.2);
    this.tweens.add({ targets: this.totalText, scale: 1, duration: 120 });

    // 갈수록 빨라지는 집계 (발라트로식 가속)
    this.time.delayedCall(Math.max(90, 320 - idx * 26), () => this.revealNext(tiles, idx + 1));
  }

  private showResult(): void {
    const cx = VIEW_W / 2, cy = VIEW_H / 2 + 60;
    const save = new SaveManager();
    const prevBest = save.loadHighScore();
    const isNewBest = this.runningTotal > prevBest;
    if (isNewBest) save.saveHighScore(this.runningTotal);
    const best = isNewBest ? this.runningTotal : prevBest;
    RankManager.submit(save.loadName(), this.runningTotal);

    const veil = this.add.rectangle(cx, VIEW_H / 2, VIEW_W * 1.4, VIEW_H * 1.4, 0x05020d, 1).setAlpha(0).setDepth(40);
    this.tweens.add({ targets: veil, alpha: 0.6, duration: 260 });

    const box = this.add.container(cx, cy + 40).setDepth(50).setAlpha(0);
    const W = 420, H = 276;
    const plate = panel(this, -W / 2, -H / 2, W, H, 'result', { fill: isNewBest ? COLORS.red : COLORS.panel, trim: COLORS.brass, rivets: COLORS.brass, lip: 4, r: 4 });
    box.add(plate);
    if (isNewBest) {
      this.time.delayedCall(330, () => new Marquee(this, cx - W / 2 + 12, cy - H / 2 + 12, W - 24, H - 30, 30, 51, { mode: 'rainbow' }));
      this.fx.coinRain(60); this.sfx.coins(14); this.sfx.play('record', { volume: 0.6 }); this.sfx.play('fanfare', { volume: 0.5 });
      this.fx.celebrate();
    } else this.sfx.play('whoosh', { volume: 0.35 });

    const head = isNewBest
      ? new BouncyText(this, 0, -H / 2 + 48, 'JACKPOT!', { size: 48, stroke: '#0d0a14', sw: 8, colors: ['#ffc93c', '#fff8ec'] })
      : new BouncyText(this, 0, -H / 2 + 48, 'FINAL SCORE', { size: 36, stroke: '#0d0a14', sw: 8, colors: ['#fff8ec'] });
    const num = txt(this, 0, -12, String(this.runningTotal), { font: FONT_MONO, size: 48, color: '#ffcf4a', stroke: '#0d0a14', sw: 8 }).setOrigin(0.5);
    const sub = txt(this, 0, 36, isNewBest ? '★ 최고 점수 갱신! ★' : `BEST ${best}`, { size: 12, color: isNewBest ? '#fff8ec' : COLORS.textDim }).setOrigin(0.5);
    box.add([head, num, sub]);
    this.tweens.add({ targets: box, alpha: 1, y: cy, duration: 320, ease: 'Back.Out' });

    // 버튼: 칩 두 개
    const again = chipButton(this, cx - 78, cy + 96, 15, COLORS.teal, '다시', () => this.scene.start('GameScene'), {
      size: 24, sfx: () => this.sfx.play('click', { volume: 0.6 }),
    }).setDepth(60).setScale(0);
    const home = chipButton(this, cx + 78, cy + 96, 15, 0x5b4a8a, '메뉴', () => this.scene.start('MenuScene'), {
      size: 24, sfx: () => this.sfx.play('click', { volume: 0.6 }),
    }).setDepth(60).setScale(0);
    this.tweens.add({ targets: [again, home], scale: 1, delay: 250, duration: 300, ease: 'Back.Out' });
    this.input.keyboard?.once('keydown-ENTER', () => this.scene.start('GameScene'));
  }
}
