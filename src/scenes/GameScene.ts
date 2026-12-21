import Phaser from 'phaser';
import { Board, Direction } from '../systems/Board';
import { ScoreManager } from '../systems/ScoreManager';
import { BoardRenderer, BOARD_SIZE } from '../ui/BoardRenderer';
import { NextTileUI } from '../ui/NextTileUI';
import { setupCamera } from '../ui/Camera';
import { COLORS, FONT_NUM, FONT_UI, VIEW_W, VIEW_H, tierOf, valueColor, lighten, TIER_GATES } from '../ui/Theme';
import { Background } from '../fx/Background';
import { FxDirector } from '../fx/FxDirector';
import { Sfx } from '../fx/Sfx';
import { SaveManager } from '../utils/SaveManager';
import { Settings, FX_LABEL, FxLevel } from '../utils/SettingsManager';

const DELTA: Record<Direction, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const KEYMAP: Record<string, Direction> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};

export class GameScene extends Phaser.Scene {
  private board!: Board;
  private boardRenderer!: BoardRenderer;
  private nextTileUI!: NextTileUI;
  private fx!: FxDirector;
  private sfx!: Sfx;
  private bg!: Background;
  private scoreMgr = new ScoreManager();
  private save = new SaveManager();

  private isAnimating = false;
  private buffered: Direction | null = null;
  private chain = 0;
  private gameOver = false;
  private runBestTile = 0;

  private scoreText!: Phaser.GameObjects.Text;
  private bestText!: Phaser.GameObjects.Text;
  private chainText!: Phaser.GameObjects.Text;
  private shownScore = { v: 0 };

  private swipeStart: { x: number; y: number } | null = null;

  constructor() { super('GameScene'); }

  create(): void {
    setupCamera(this);
    this.isAnimating = false;
    this.buffered = null;
    this.chain = 0;
    this.gameOver = false;
    this.shownScore.v = 0;

    this.bg = new Background(this);
    this.sfx = new Sfx(this);
    this.board = new Board();
    this.runBestTile = this.board.getMaxTileValue();

    const bx = (VIEW_W - BOARD_SIZE) / 2;
    const by = 218;
    this.boardRenderer = new BoardRenderer(this, bx, by);
    this.boardRenderer.drawBackground();
    this.boardRenderer.render(this.board.getGrid());

    this.fx = new FxDirector(this, this.sfx, {
      left: bx, top: by, size: BOARD_SIZE,
      cellX: c => this.boardRenderer.tileX(c), cellY: r => this.boardRenderer.tileY(r),
    });
    this.fx.onBackgroundPulse = (c, s) => this.bg.pulse(c, s);

    this.nextTileUI = new NextTileUI(this, VIEW_W - 95, 136);
    this.nextTileUI.updatePreview(this.board.nextPreview);

    this.buildHud();
    this.bindInput();
    this.setupDebug();

    // 시작 연출: 타일이 한 장씩 떨어지며 깔린다
    let i = 0;
    for (const s of this.boardRenderer.allSprites()) {
      const c = s.container;
      const ty = c.y;
      c.setY(ty - 40).setAlpha(0).setScale(0.6);
      this.tweens.add({ targets: c, y: ty, alpha: 1, scale: 1, delay: 80 + i * 45, duration: 260, ease: 'Back.Out',
        onStart: () => this.sfx.play('slide', { volume: 0.15, detune: i * 60 }) });
      i++;
    }
    this.setScore(this.scoreMgr.boardScore(this.board.getGrid()), false);
  }

  // ── HUD ─────────────────────────────────────────────────────

  private milestoneFill!: Phaser.GameObjects.Graphics;
  private milestoneText!: Phaser.GameObjects.Text;
  private milestoneGoal!: Phaser.GameObjects.Text;

  private buildHud(): void {
    // 상단 HUD 카드: 왼쪽 점수, 가운데 체인, 오른쪽 NEXT 슬롯
    const L = 45, R = VIEW_W - 45, T = 74, H = 112;
    const g = this.add.graphics().setDepth(19);
    g.fillStyle(0x000000, 0.3); g.fillRoundedRect(L, T + 6, R - L, H, 22);
    g.fillStyle(COLORS.panelEdge, 1); g.fillRoundedRect(L, T + 4, R - L, H, 22);
    g.fillStyle(COLORS.panel, 1); g.fillRoundedRect(L, T, R - L, H, 22);
    g.fillStyle(0xffffff, 0.05); g.fillRoundedRect(L + 4, T + 4, R - L - 8, H * 0.42, 18);
    // NEXT 슬롯 (움푹 들어간 칸)
    g.fillStyle(COLORS.cell, 1); g.fillRoundedRect(R - 112, T + 10, 100, H - 20, 16);
    g.lineStyle(2, COLORS.cellEdge, 1); g.strokeRoundedRect(R - 112, T + 10, 100, H - 20, 16);

    this.add.text(L + 22, T + 20, 'SCORE', { fontFamily: FONT_NUM, fontSize: '14px', color: COLORS.textDim }).setLetterSpacing(3).setDepth(20);
    this.scoreText = this.add.text(L + 20, T + 62, '0', {
      fontFamily: FONT_NUM, fontSize: '50px', color: '#ffffff', stroke: '#0b0718', strokeThickness: 4,
    }).setOrigin(0, 0.5).setDepth(20);
    this.bestText = this.add.text(L + 22, T + 94, `BEST ${this.save.loadHighScore()}`, {
      fontFamily: FONT_NUM, fontSize: '15px', color: COLORS.goldHex,
    }).setOrigin(0, 0.5).setDepth(20).setLetterSpacing(1);
    this.chainText = this.add.text(R - 150, T + 62, '', {
      fontFamily: FONT_NUM, fontSize: '20px', color: COLORS.textDim, align: 'right',
    }).setOrigin(1, 0.5).setDepth(20).setLetterSpacing(1);

    // 하단: 다음 연출 단계까지 진행도
    const by = 694, bl = 150, br = VIEW_W - 150;
    const track = this.add.graphics().setDepth(20);
    track.fillStyle(COLORS.cell, 1); track.fillRoundedRect(bl, by - 6, br - bl, 12, 6);
    track.lineStyle(1.5, COLORS.cellEdge, 1); track.strokeRoundedRect(bl, by - 6, br - bl, 12, 6);
    this.milestoneFill = this.add.graphics().setDepth(21);
    this.milestoneText = this.add.text(bl - 12, by, '', { fontFamily: FONT_UI, fontSize: '15px', color: COLORS.text }).setOrigin(1, 0.5).setDepth(21);
    this.milestoneGoal = this.add.text(br + 12, by, '', { fontFamily: FONT_UI, fontSize: '15px', color: COLORS.goldHex }).setOrigin(0, 0.5).setDepth(21);
    this.updateMilestone(false);

    // 상단 바
    this.iconButton(36, 36, '←', () => this.scene.start('MenuScene'));
    const mute = this.iconButton(VIEW_W - 36, 36, this.sfx.muted ? '✕' : '♪', () => {
      this.sfx.setMuted(!this.sfx.muted);
      mute.setText(this.sfx.muted ? '✕' : '♪');
      if (!this.sfx.muted) this.sfx.play('click', { volume: 0.5 });
    });
    const fxBtn = this.pillButton(VIEW_W - 128, 36, FX_LABEL[Settings.fxLevel], () => {
      const order: FxLevel[] = ['low', 'normal', 'max'];
      const next = order[(order.indexOf(Settings.fxLevel) + 1) % 3];
      Settings.fxLevel = next;
      fxBtn.setText(FX_LABEL[next]);
      this.sfx.play('click', { volume: 0.5 });
      this.fx.merge({ x: VIEW_W - 95, y: 130, value: next === 'max' ? 48 : next === 'normal' ? 12 : 6, row: 0, col: 0, chain: 0, firstTime: false }, 0);
    });
    this.add.text(VIEW_W / 2, 36, 'THREES!', { fontFamily: FONT_NUM, fontSize: '22px', color: '#ffffff', stroke: COLORS.accentHex, strokeThickness: 6 })
      .setOrigin(0.5).setDepth(20);
  }

  /** 하단 진행도: 지금 최고 타일 → 다음 연출 단계 */
  private updateMilestone(animate = true): void {
    const max = this.board.getMaxTileValue();
    const goal = TIER_GATES.find(v => v > max);
    const bl = 150, br = VIEW_W - 150, by = 694;
    this.milestoneText.setText(`최고 ${max}`);
    let k = 1;
    if (goal) {
      const prev = [...TIER_GATES].reverse().find(v => v <= max) ?? 3;
      k = Math.max(0.04, Math.min(1, (Math.log2(max) - Math.log2(prev)) / (Math.log2(goal) - Math.log2(prev))));
      this.milestoneGoal.setText(goal >= 192 ? `${goal} 뇌절` : String(goal));
    } else this.milestoneGoal.setText('MAX');
    const col = valueColor(goal ?? max);
    this.milestoneFill.clear();
    this.milestoneFill.fillStyle(col, 1);
    this.milestoneFill.fillRoundedRect(bl + 2, by - 4, Math.max(8, (br - bl - 4) * k), 8, 4);
    this.milestoneGoal.setColor('#' + lighten(col, 0.3).toString(16).padStart(6, '0'));
    if (animate) {
      this.tweens.killTweensOf(this.milestoneText);
      this.milestoneText.setScale(1.4);
      this.tweens.add({ targets: this.milestoneText, scale: 1, duration: 200, ease: 'Back.Out' });
    }
  }

  private iconButton(x: number, y: number, label: string, onTap: () => void): Phaser.GameObjects.Text {
    const bg = this.add.graphics().setPosition(x, y).setDepth(30);
    bg.fillStyle(COLORS.panelEdge, 1); bg.fillRoundedRect(-22, -20, 44, 44, 12);
    bg.fillStyle(COLORS.panel, 1); bg.fillRoundedRect(-22, -22, 44, 42, 12);
    const t = this.add.text(x, y - 1, label, { fontFamily: FONT_UI, fontSize: '22px', color: COLORS.text }).setOrigin(0.5).setDepth(31);
    const z = this.add.zone(x, y, 48, 48).setDepth(32).setInteractive({ useHandCursor: true });
    z.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      this.swipeStart = null;
      this.tweens.add({ targets: [bg, t], scale: 0.85, duration: 60, yoyo: true, onComplete: onTap });
    });
    return t;
  }

  private pillButton(x: number, y: number, label: string, onTap: () => void): Phaser.GameObjects.Text {
    const t = this.add.text(x, y - 1, label, {
      fontFamily: FONT_UI, fontSize: '16px', color: COLORS.text,
      backgroundColor: '#241a45', padding: { x: 12, y: 9 },
    }).setOrigin(0.5).setDepth(31).setInteractive({ useHandCursor: true });
    t.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      this.swipeStart = null;
      this.tweens.add({ targets: t, scale: 0.88, duration: 60, yoyo: true, onComplete: onTap });
    });
    return t;
  }

  private setScore(v: number, animate = true): void {
    const from = this.shownScore.v;
    const gain = v - from;
    this.tweens.killTweensOf(this.shownScore);
    if (!animate || gain <= 0) {
      this.shownScore.v = v;
      this.scoreText.setText(String(v));
      return;
    }
    this.tweens.add({
      targets: this.shownScore, v, duration: Math.min(700, 180 + Math.log10(gain + 1) * 140), ease: 'Cubic.Out',
      onUpdate: () => { this.scoreText.setText(String(Math.round(this.shownScore.v))); this.sfx.tick(); },
    });
    const k = Math.min(1.55, 1.08 + Math.log10(gain + 1) * 0.12);
    this.tweens.killTweensOf(this.scoreText);
    this.scoreText.setScale(1);
    this.tweens.add({ targets: this.scoreText, scale: k, duration: 80, yoyo: true, ease: 'Quad.Out' });
    if (v > this.save.loadHighScore()) {
      this.bestText.setText(`BEST ${v}`);
    }
  }

  // ── 입력 ─────────────────────────────────────────────────────

  private bindInput(): void {
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      const d = KEYMAP[e.code];
      if (d) { e.preventDefault(); this.handleMove(d); }
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { this.swipeStart = { x: p.worldX, y: p.worldY }; });
    const tryFire = (p: Phaser.Input.Pointer, final: boolean) => {
      if (!this.swipeStart) return;
      const dx = p.worldX - this.swipeStart.x, dy = p.worldY - this.swipeStart.y;
      const dist = Math.hypot(dx, dy);
      if (dist < (final ? 24 : 44)) { if (final) this.swipeStart = null; return; }
      this.swipeStart = null;
      if (Math.abs(dx) > Math.abs(dy)) this.handleMove(dx > 0 ? 'right' : 'left');
      else this.handleMove(dy > 0 ? 'down' : 'up');
    };
    // 손가락을 다 떼기 전에 일정 거리만 넘으면 바로 반응 (손맛)
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown) tryFire(p, false); });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => tryFire(p, true));
    this.input.on('pointerupoutside', () => { this.swipeStart = null; });
  }

  // ── 이동 처리 ────────────────────────────────────────────────

  private handleMove(dir: Direction): void {
    if (this.gameOver) return;
    if (this.isAnimating) { this.buffered = dir; return; }

    const [dx, dy] = DELTA[dir];
    if (!this.board.slide(dir)) {
      this.fx.blocked(this.boardRenderer.root, dx, dy);
      return;
    }
    this.isAnimating = true;
    const move = this.board.lastMove!;
    this.fx.nudge(this.boardRenderer.root, dx, dy);
    this.sfx.play('slide', { volume: 0.22, detune: -100 + Math.random() * 100 });

    this.boardRenderer.animateMove(this.board.getGrid(), move, () => {
      this.onArrive(move.merges, dir);
    });
  }

  private onArrive(merges: { id: string; value: number; r: number; c: number }[], dir: Direction): void {
    const grid = this.board.getGrid();

    // 연쇄(연속 이동에서 합체가 이어짐) 카운트
    if (merges.length > 0) this.chain++; else this.chain = 0;
    this.updateChainText();

    // 큰 값부터 연출 (작은 합체가 큰 합체를 가리지 않도록 순서 조정)
    const sorted = [...merges].sort((a, b) => a.value - b.value);
    const bestBefore = Settings.bestTile;
    let newRecord = 0;
    sorted.forEach((m, i) => {
      const s = this.boardRenderer.getSprite(m.id);
      const firstTime = m.value > bestBefore && m.value >= 6;
      if (m.value > newRecord) newRecord = m.value;
      const fire = () => this.fx.merge({
        x: this.boardRenderer.tileX(m.c), y: this.boardRenderer.tileY(m.r),
        value: m.value, row: m.r, col: m.c, chain: this.chain - 1 + i,
        firstTime, target: s?.container,
      }, this.scoreMgr.calcMergeScore(m.value));
      if (i === 0) fire(); else this.time.delayedCall(i * 55, fire);
    });
    if (merges.length >= 2) {
      const cx = merges.reduce((a, m) => a + this.boardRenderer.tileX(m.c), 0) / merges.length;
      const cy = merges.reduce((a, m) => a + this.boardRenderer.tileY(m.r), 0) / merges.length;
      this.time.delayedCall(merges.length * 55, () => this.fx.combo(merges.length, cx, cy - 40));
    }
    if (newRecord > bestBefore && newRecord >= 6) {
      Settings.bestTile = newRecord;
      if (tierOf(newRecord) >= 3) this.fx.celebrate();
    }
    if (newRecord > this.runBestTile) this.runBestTile = newRecord;
    if (merges.length) this.updateMilestone(newRecord >= this.board.getMaxTileValue());

    this.setScore(this.scoreMgr.boardScore(grid));

    // 새 타일 등장
    const spawn = this.board.spawnNextTile();
    this.nextTileUI.updatePreview(this.board.nextPreview);
    if (!spawn) { this.finishMove(); return; }
    const sp = this.boardRenderer.animateSpawn(spawn, dir, () => this.finishMove());
    if (spawn.bonus) {
      const x = this.boardRenderer.tileX(spawn.c), y = this.boardRenderer.tileY(spawn.r);
      this.time.delayedCall(90, () => {
        this.fx.floatText(x, y - 36, 'BONUS!', COLORS.goldHex, 20, 30);
        this.sfx.play('sparkle', { volume: 0.4, detune: 500 });
        this.tweens.add({ targets: sp.container, angle: { from: -12, to: 0 }, duration: 300, ease: 'Back.Out' });
      });
    }
  }

  private updateChainText(): void {
    if (this.chain >= 2) {
      const col = lighten(valueColor([3, 6, 12, 24, 48, 96, 192, 384][Math.min(this.chain - 2, 7)]), 0.2);
      this.chainText.setText(`CHAIN\n×${this.chain}`).setColor('#' + col.toString(16).padStart(6, '0')).setAlpha(1);
      this.tweens.killTweensOf(this.chainText);
      this.chainText.setScale(1.3);
      this.tweens.add({ targets: this.chainText, scale: 1, duration: 160, ease: 'Back.Out' });
    } else if (this.chainText.alpha > 0) {
      this.tweens.add({ targets: this.chainText, alpha: 0, duration: 200 });
    }
  }

  private finishMove(): void {
    this.isAnimating = false;
    if (this.board.isGameOver()) { this.onGameOver(); return; }
    if (this.buffered) {
      const d = this.buffered;
      this.buffered = null;
      this.handleMove(d);
    }
  }

  private onGameOver(): void {
    this.gameOver = true;
    this.buffered = null;
    this.sfx.play('blocked', { volume: 0.5, rate: 0.6 });
    this.sfx.boom(0.6);
    this.fx.shake(6, 300);
    // 타일이 하나씩 어두워지며 무너짐
    let i = 0;
    for (const s of this.boardRenderer.allSprites()) {
      this.tweens.add({ targets: s.container, angle: Phaser.Math.Between(-6, 6), y: s.container.y + 6, delay: 300 + i * 30, duration: 300, ease: 'Quad.In' });
      i++;
    }
    const veil = this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W * 1.4, VIEW_H * 1.4, 0x0b0718, 0).setDepth(70);
    this.tweens.add({ targets: veil, fillAlpha: 0.55, delay: 500, duration: 500 });
    this.time.delayedCall(1150, () => {
      this.scene.start('ScoreRevealScene', { grid: this.board.getGrid() });
    });
  }

  // ── 디버그 (?debug) ──────────────────────────────────────────

  private setupDebug(): void {
    if (!new URLSearchParams(location.search).has('debug')) return;
    // 숫자키 = 왼쪽으로 밀면 만들어질 결과값
    const presets: Record<string, number> = { Digit0: 3, Digit1: 6, Digit2: 24, Digit3: 96, Digit4: 192, Digit5: 384, Digit6: 768, Digit7: 1536, Digit8: 3072 };
    const setup = (v: number) => {
      const a = v === 3 ? 1 : v / 2;
      const b = v === 3 ? 2 : v / 2;
      this.board.setValues([[a, b, 0, 1], [3, 6, 12, 2], [0, 24, 0, 0], [0, 0, 48, 0]]);
      this.boardRenderer.render(this.board.getGrid());
      this.nextTileUI.updatePreview(this.board.nextPreview);
      this.updateMilestone(false);
      this.isAnimating = false;
      this.gameOver = false;
    };
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      if (presets[e.code]) setup(presets[e.code]);
      if (e.code === 'KeyB') { this.board.forceNext(24); this.nextTileUI.updatePreview({ value: 24, bonus: true, candidates: [12, 24, 48] }); }
      if (e.code === 'KeyR') Settings.bestTile = 0;
    });
    const w = window as unknown as Record<string, unknown>;
    w.__threes = {
      setup, board: this.board, scene: this,
      move: (d: Direction) => this.handleMove(d),
      resetBest: () => { Settings.bestTile = 0; },
    };
    this.add.text(VIEW_W / 2, VIEW_H - 8, 'DEBUG: 0–8 티어 세팅 후 ←, B 보너스, R 기록 초기화', {
      fontFamily: FONT_UI, fontSize: '11px', color: '#9d8fcf',
    }).setOrigin(0.5, 1).setDepth(90);
  }
}
