import Phaser from 'phaser';
import { Grid } from '../systems/Board';
import { BoardRenderer, BOARD_SIZE } from '../ui/BoardRenderer';
import { SaveManager } from '../utils/SaveManager';
import { RankManager } from '../utils/RankManager';
import { startWithName } from '../utils/NameInput';
import { setupCamera } from '../ui/Camera';
import { Background } from '../fx/Background';
import { Marquee } from '../fx/Marquee';
import { FxDirector } from '../fx/FxDirector';
import { Sfx } from '../fx/Sfx';
import { Music } from '../fx/Music';
import { COLORS, FONT_MONO, VIEW_W, VIEW_H, valueColor, lighten, hex } from '../ui/Theme';
import { panel, txt, BouncyText, chipButton, pixTex, pimg } from '../ui/Pixel';

/** 최종 점수 = 카드 점수 합 × 100, 10만 단위로 반올림 */
export const FINAL_MULT = 100;
export const FINAL_ROUND = 100000;
export function finalScore(sum: number): number {
  return Math.round((sum * FINAL_MULT) / FINAL_ROUND) * FINAL_ROUND;
}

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
  private winShown = false;

  constructor() { super('ScoreRevealScene'); }

  init(data: { grid: Grid }): void {
    this.grid = data.grid;
    this.runningTotal = 0;
    this.shown = { v: 0 };
    this.winShown = false;
  }

  create(): void {
    setupCamera(this);
    new Background(this, 'over');
    this.sfx = new Sfx(this);
    Music.get(this)?.setMode('over');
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
    txt(this, 432, 117, '888888888', { font: FONT_MONO, size: 36, color: '#2e1a0a', shadow: false }).setOrigin(1, 0.5).setDepth(20);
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
      this.time.delayedCall(450, () => this.applyMultiplier());
      return;
    }
    const t = tiles[idx];
    const tx = this.boardRenderer.tileX(t.c), ty = this.boardRenderer.tileY(t.r);
    const spr = this.boardRenderer.getSprite(t.id);
    if (spr) {
      this.tweens.add({ targets: spr.container, scale: 1.18, angle: Phaser.Math.Between(-6, 6), duration: 80, yoyo: true, ease: 'Quad.Out' });
    }
    this.fx.floatText(tx, ty - 30, `+${t.score}`, hex(lighten(valueColor(t.value), 0.45)), t.score >= 243 ? (t.score >= 6561 ? 48 : 36) : 24, 40);
    this.sfx.merge(Math.min(idx, 13), 0.4);
    this.fx.tallyPop(tx, ty, t.value);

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
    // 큰 카드는 한 박자 더 머문다
    const big = t.value >= 192 ? 420 : t.value >= 48 ? 160 : 0;
    this.time.delayedCall(Math.max(90, 320 - idx * 26) + big, () => this.revealNext(tiles, idx + 1));
  }

  /** 집계 끝: '× 100' 배수 도장이 쾅 → 숫자가 100배로 굴러가고 → 10만 단위로 딸깍 반올림 */
  private applyMultiplier(): void {
    const sum = this.runningTotal;
    const multiplied = sum * FINAL_MULT;
    const final = finalScore(sum);
    const stamp = new BouncyText(this, 270, 150, `× ${FINAL_MULT}`, { size: 36, stroke: '#0d0a14', sw: 8, colors: ['#ff5a6e', '#fff8ec'] });
    stamp.setDepth(30).setScale(3).setAlpha(0).setAngle(-8);
    this.tweens.add({
      targets: stamp, scale: 1, alpha: 1, duration: 220, ease: 'Back.Out',
      onComplete: () => {
        this.sfx.play('impact', { volume: 0.7 }); this.sfx.boom(0.8);
        this.fx.shake(10, 200); this.fx.flash(0.15, 0xff5a6e, 150);
        this.fx.fountain(270, 150, 20);
        const roll = { v: sum };
        let k = 0;
        this.tweens.add({
          targets: roll, v: multiplied, duration: 900, ease: 'Cubic.In',
          onUpdate: () => { this.totalText.setText(String(Math.round(roll.v))); if (++k % 2 === 0) this.sfx.roll(k / 2); },
          onComplete: () => {
            this.tweens.add({ targets: stamp, alpha: 0, y: 130, duration: 250, onComplete: () => stamp.destroy() });
            // 반올림: 아래 자리가 0으로 딸깍딸깍 떨어진다
            const label = txt(this, 432, 146, final >= multiplied ? '반올림 ▲' : '반올림 ▼', { size: 12, color: COLORS.goldHex }).setOrigin(1, 0.5).setDepth(30);
            this.time.delayedCall(350, () => {
              this.totalText.setText(String(final));
              this.totalText.setScale(1.35);
              this.tweens.add({ targets: this.totalText, scale: 1, duration: 260, ease: 'Back.Out' });
              this.sfx.coins(8); this.sfx.play('record', { volume: 0.4 });
              this.runningTotal = final;
              this.time.delayedCall(700, () => { label.destroy(); this.showResult(); });
            });
          },
        });
      },
    });
  }

  /** 슬롯머신 BIG WIN: 큰 숫자가 굴러 올라가며 단계가 업그레이드된다 */
  private bigWin(total: number, done: () => void): void {
    const tiers: [number, string][] = [[500000, 'BIG WIN'], [2000000, 'MEGA WIN'], [6000000, 'SUPER WIN'], [15000000, 'EPIC WIN']];
    const reach = tiers.filter(([v]) => total >= v);
    const cx = VIEW_W / 2, cy = VIEW_H / 2;
    const veil = this.add.rectangle(cx, cy, VIEW_W * 1.4, VIEW_H * 1.4, 0x05020d, 1).setAlpha(0).setDepth(40);
    this.tweens.add({ targets: veil, alpha: 0.78, duration: 250 });
    this.fx.godRays(cx, cy - 30, COLORS.gold, 1.6);
    let level = 0;
    let title = new BouncyText(this, cx, cy - 70, reach[0][1], {
      size: 48, stroke: '#0d0a14', sw: 10, colors: ['#ffc93c', '#fff8ec', '#ff5a6e', '#fff8ec'],
    });
    title.setDepth(60).setScale(0.2); title.amp = 6; title.rot = 8; title.speed = 2.5;
    this.tweens.add({ targets: title, scale: 1, duration: 300, ease: 'Back.Out' });
    const num = txt(this, cx, cy + 10, '0', { font: FONT_MONO, size: 48, color: '#ffcf4a', stroke: '#0d0a14', sw: 8 }).setOrigin(0.5).setDepth(60);
    this.fx.winUpgrade(0);
    const music = Music.get(this);
    music?.setMode('game'); music?.setIntensity(3);
    const roll = { v: 0 };
    const dur = 1400 + reach.length * 700;
    let step = 0;
    const fountain = this.time.addEvent({ delay: 120, loop: true, callback: () => this.fx.fountain(cx + Phaser.Math.Between(-120, 120), VIEW_H + 10, 3) });
    this.tweens.add({
      targets: roll, v: total, duration: dur, ease: 'Cubic.In',
      onUpdate: () => {
        num.setText(String(Math.round(roll.v)));
        if (++step % 2 === 0) this.sfx.roll(step / 2);
        const next = reach[level + 1];
        if (next && roll.v >= next[0]) {
          level++;
          title.destroy();
          title = new BouncyText(this, cx, cy - 70, next[1], { size: 48, stroke: '#0d0a14', sw: 10, colors: ['#ffc93c', '#fff8ec', '#3fe0c9', '#fff8ec'] });
          title.setDepth(60).setScale(1.8); title.amp = 6 + level * 2; title.rot = 8 + level * 2; title.speed = 2.5 + level * 0.5;
          this.tweens.add({ targets: title, scale: 1, duration: 260, ease: 'Back.Out' });
          this.fx.winUpgrade(level);
          music?.setIntensity(3 + level);
        }
      },
      onComplete: () => {
        num.setScale(1.4);
        this.tweens.add({ targets: num, scale: 1, duration: 300, ease: 'Back.Out' });
        this.sfx.coins(14); this.fx.coinRain(40 + level * 20);
        this.time.delayedCall(1100, () => {
          fountain.remove();
          music?.setMode('over');
          this.tweens.add({ targets: [veil, num, title], alpha: 0, duration: 300, onComplete: () => { veil.destroy(); num.destroy(); title.destroy(); done(); } });
        });
      },
    });
  }

  private showResult(): void {
    if (this.runningTotal >= 500000 && !this.winShown) { this.winShown = true; this.bigWin(this.runningTotal, () => this.showResult()); return; }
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
      this.sfx.levelUp(true);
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
    const again = chipButton(this, cx - 78, cy + 96, 15, COLORS.teal, '다시', () => startWithName(this, () => this.sfx.coins(6)), {
      size: 24, sfx: () => this.sfx.play('click', { volume: 0.6 }),
    }).setDepth(60).setScale(0);
    const home = chipButton(this, cx + 78, cy + 96, 15, 0x5b4a8a, '메뉴', () => this.scene.start('MenuScene'), {
      size: 24, sfx: () => this.sfx.play('click', { volume: 0.6 }),
    }).setDepth(60).setScale(0);
    this.tweens.add({ targets: [again, home], scale: 1, delay: 250, duration: 300, ease: 'Back.Out' });
    this.input.keyboard?.on('keydown-ENTER', () => { if (!document.getElementById('ni-root')) startWithName(this, () => this.sfx.coins(6)); });
  }
}
