import Phaser from 'phaser';
import { Board, Direction } from '../systems/Board';
import { ScoreManager } from '../systems/ScoreManager';
import { BoardRenderer, BOARD_SIZE } from '../ui/BoardRenderer';
import { NextTileUI } from '../ui/NextTileUI';
import { setupCamera } from '../ui/Camera';
import { COLORS, FONT_NUM, FONT_UI, VIEW_W, VIEW_H, tierOf, valueColor, lighten } from '../ui/Theme';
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
    const by = 212;
    this.boardRenderer = new BoardRenderer(this, bx, by);
    this.boardRenderer.drawBackground();
    this.boardRenderer.render(this.board.getGrid());

    this.fx = new FxDirector(this, this.sfx, {
      left: bx, top: by, size: BOARD_SIZE,
      cellX: c => this.boardRenderer.tileX(c), cellY: r => this.boardRenderer.tileY(r),
    });
    this.fx.onBackgroundPulse = (c, s) => this.bg.pulse(c, s);

    this.nextTileUI = new NextTileUI(this, VIEW_W / 2, 128);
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

  private buildHud(): void {
    const mkLabel = (x: number, t: string) => this.add.text(x, 100, t, {
      fontFamily: FONT_NUM, fontSize: '15px', color: COLORS.textDim,
    }).setOrigin(0.5).setLetterSpacing(3).setDepth(20);
    mkLabel(105, 'SCORE');
    mkLabel(VIEW_W - 105, 'BEST');
    this.scoreText = this.add.text(105, 136, '0', {
      fontFamily: FONT_NUM, fontSize: '40px', color: COLORS.text, stroke: '#0b0718', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(20);
    this.bestText = this.add.text(VIEW_W - 105, 136, String(this.save.loadHighScore()), {
      fontFamily: FONT_NUM, fontSize: '30px', color: COLORS.goldHex, stroke: '#0b0718', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(20);
    this.chainText = this.add.text(VIEW_W / 2, 694, '', {
      fontFamily: FONT_NUM, fontSize: '18px', color: COLORS.textDim,
    }).setOrigin(0.5).setDepth(20).setLetterSpacing(2);

    this.iconButton(36, 40, '←', () => this.scene.start('MenuScene'));
    const mute = this.iconButton(VIEW_W - 36, 40, this.sfx.muted ? '✕' : '♪', () => {
      this.sfx.setMuted(!this.sfx.muted);
      mute.setText(this.sfx.muted ? '✕' : '♪');
      if (!this.sfx.muted) this.sfx.play('click', { volume: 0.5 });
    });
    const fxBtn = this.pillButton(VIEW_W - 130, 40, FX_LABEL[Settings.fxLevel], () => {
      const order: FxLevel[] = ['low', 'normal', 'max'];
      const next = order[(order.indexOf(Settings.fxLevel) + 1) % 3];
      Settings.fxLevel = next;
      fxBtn.setText(FX_LABEL[next]);
      this.sfx.play('click', { volume: 0.5 });
      // 바뀐 강도를 바로 체감하도록 미리보기 폭발
      this.fx.merge({ x: VIEW_W / 2, y: 128, value: next === 'max' ? 96 : next === 'normal' ? 24 : 6, row: 0, col: 0, chain: 0, firstTime: false }, 0);
    });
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
      this.bestText.setText(String(v));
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
      this.chainText.setText(`CHAIN ×${this.chain}`).setColor('#' + col.toString(16).padStart(6, '0')).setAlpha(1);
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
