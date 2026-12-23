import Phaser from 'phaser';
import { Board, Direction, BALANCE, WILD } from '../systems/Board';
import { ScoreManager } from '../systems/ScoreManager';
import { BoardRenderer, BOARD_SIZE } from '../ui/BoardRenderer';
import { NextTileUI } from '../ui/NextTileUI';
import { setupCamera } from '../ui/Camera';
import { COLORS, FONT_MONO, PX, VIEW_W, VIEW_H, tierOf, valueColor, lighten, hex, TIER_GATES, fmtScore } from '../ui/Theme';
import { panel, txt, keyButton, BouncyText, pixTex, pimg } from '../ui/Pixel';
import { Background } from '../fx/Background';
import { FxDirector } from '../fx/FxDirector';
import { Sfx } from '../fx/Sfx';
import { Music } from '../fx/Music';
import { SaveManager } from '../utils/SaveManager';
import { Settings, FX_LABEL, FxLevel } from '../utils/SettingsManager';

const DELTA: Record<Direction, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const KEYMAP: Record<string, Direction> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};
const NEXT_X = 456, NEXT_Y = 126;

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
  private hearts = 0;
  private heartIcons: Phaser.GameObjects.Image[] = [];

  private scoreText!: Phaser.GameObjects.Text;
  private bestText!: Phaser.GameObjects.Text;
  private chainText!: Phaser.GameObjects.Text;
  private milestoneFill!: Phaser.GameObjects.Image;
  private milestoneText!: Phaser.GameObjects.Text;
  private shownScore = { v: 0 };

  private swipeStart: { x: number; y: number } | null = null;

  constructor() { super('GameScene'); }

  create(): void {
    setupCamera(this);
    this.isAnimating = false;
    this.buffered = null;
    this.chain = 0;
    this.gameOver = false;
    this.quitBox = null;
    this.tutorial = null;
    this.shownScore.v = 0;
    this.hearts = BALANCE.rescueStart;

    this.bg = new Background(this, 'game');
    this.sfx = new Sfx(this);
    this.board = new Board();
    Music.get(this)?.setMode('game');
    Music.get(this)?.intensityFor(this.board.getMaxTileValue());
    this.runBestTile = this.board.getMaxTileValue();

    const bx = (VIEW_W - BOARD_SIZE) / 2;   // 42
    const by = 213;
    this.boardRenderer = new BoardRenderer(this, bx, by);
    this.boardRenderer.drawBackground();
    this.boardRenderer.render(this.board.getGrid());

    this.fx = new FxDirector(this, this.sfx, {
      left: bx, top: by, size: BOARD_SIZE,
      cellX: c => this.boardRenderer.tileX(c), cellY: r => this.boardRenderer.tileY(r),
    });
    this.fx.onBackgroundPulse = (c, s) => this.bg.pulse(c, s);
    this.fx.onMarquee = (m, ms) => this.boardRenderer.marquee?.burst(m, ms);
    // 768+: 판 위 카드가 합체 지점에서 퍼지는 파도처럼 튀어오른다
    this.fx.onWave = (x, y, power) => {
      for (const s of this.boardRenderer.allSprites()) {
        const c = s.container;
        const d = Math.hypot(c.x - x, c.y - y);
        this.tweens.add({ targets: c, y: c.y - (10 + power * 4), angle: Phaser.Math.Between(-8, 8), delay: d * 0.9, duration: 120, yoyo: true, ease: 'Quad.Out',
          onComplete: () => c.setAngle(0) });
      }
    };

    this.buildHud();
    this.nextTileUI = new NextTileUI(this, NEXT_X, NEXT_Y);
    this.nextTileUI.updatePreview(this.board.nextPreview);

    this.bindInput();
    this.setupDebug();

    // 시작 연출: 카드를 딜러가 한 장씩 돌린다
    let i = 0;
    for (const s of this.boardRenderer.allSprites()) {
      const c = s.container;
      const tx = c.x, ty = c.y;
      c.setPosition(NEXT_X, NEXT_Y).setAlpha(0).setScale(0.5).setAngle(-30);
      this.tweens.add({
        targets: c, x: tx, y: ty, alpha: 1, scale: 1, angle: 0, delay: 120 + i * 70, duration: 280, ease: 'Back.Out',
        onStart: () => this.sfx.play('slide', { volume: 0.2, detune: i * 80 }),
      });
      i++;
    }
    this.setScore(this.scoreMgr.boardScore(this.board.getGrid()), false);
    if (!Settings.tutorialDone) this.time.delayedCall(2400, () => { if (!this.board.lastMove) this.showTutorial(); });
  }

  // ── 첫 판 안내 ───────────────────────────────────────────────

  private tutorial: Phaser.GameObjects.Container | null = null;

  /** 처음 하는 사람에게: 어떻게 미는지 + 1+2=3 규칙을 보드 위에 띄운다. 첫 이동에서 사라짐 */
  private showTutorial(): void {
    if (this.tutorial || this.gameOver || this.quitBox) return;
    const cx = VIEW_W / 2, cy = this.boardRenderer.centerY;
    const plate = panel(this, -210, -54, 420, 108, 'tut', { fill: COLORS.panel, trim: COLORS.brass, lip: 3, r: 4 });
    const t1 = txt(this, 0, -22, '스와이프 또는 방향키로 밀어요', { size: 24, color: COLORS.text }).setOrigin(0.5);
    const t2 = txt(this, 0, 16, '1+2=3 · 같은 수(3 이상)끼리 합체 · 한 칸씩 이동', { size: 12, color: COLORS.goldHex }).setOrigin(0.5);
    const arrows = new BouncyText(this, 0, 44, '◀  ▲  ▼  ▶', { size: 12, color: COLORS.tealHex });
    arrows.amp = 3;
    this.tutorial = this.add.container(cx, cy, [plate, t1, t2, arrows]).setDepth(60).setAlpha(0).setScale(0.8);
    this.tweens.add({ targets: this.tutorial, alpha: 1, scale: 1, duration: 260, ease: 'Back.Out' });
  }

  private hideTutorial(): void {
    if (!this.tutorial) return;
    const t = this.tutorial;
    this.tutorial = null;
    Settings.tutorialDone = true;
    this.tweens.add({ targets: t, alpha: 0, y: t.y - 20, duration: 200, onComplete: () => t.destroy(true) });
  }

  // ── HUD ─────────────────────────────────────────────────────

  private buildHud(): void {
    // 상단 바
    keyButton(this, 33, 30, 42, '←', () => this.openQuit(), { sfx: () => this.sfx.play('click', { volume: 0.5 }) }).c.setDepth(30);
    const logo = new BouncyText(this, 186, 29, 'THREES', {
      size: 24, colors: ['#ff5a6e', '#ffc93c', '#3fe0c9'], stroke: '#0d0a14', sw: 6,
    });
    logo.setDepth(20); logo.amp = 2;
    const ICON = { all: '♫', sfx: '♪', off: '✕' } as const;
    const mute = keyButton(this, VIEW_W - 33, 30, 42, ICON[this.sfx.audioState], () => {
      const st = this.sfx.cycleAudio();
      mute.t.setText(ICON[st]);
      Music.get(this)?.applyVolume();
      if (st !== 'off') this.sfx.play('click', { volume: 0.5 });
      this.fx.floatText(VIEW_W - 70, 70, st === 'all' ? '음악+효과음' : st === 'sfx' ? '효과음만' : '소리 끔', COLORS.text, 12, 16);
    });
    const fx = keyButton(this, VIEW_W - 129, 30, 42, FX_LABEL[Settings.fxLevel], () => {
      const order: FxLevel[] = ['low', 'normal', 'max'];
      const next = order[(order.indexOf(Settings.fxLevel) + 1) % 3];
      Settings.fxLevel = next;
      fx.t.setText(FX_LABEL[next]);
      this.sfx.play('click', { volume: 0.5 });
      this.fx.merge({ x: NEXT_X, y: NEXT_Y, value: next === 'max' ? 24 : next === 'normal' ? 12 : 6, row: 0, col: 0, chain: 0, firstTime: false }, 0);
    }, { w: 132, size: 12, fill: COLORS.redLo });
    mute.c.setDepth(30); fx.c.setDepth(30);

    // 점수: 슬롯머신 크레딧 표시창
    panel(this, 21, 57, 360, 126, 'hud-score', { fill: COLORS.panel, trim: COLORS.brass, rivets: COLORS.brass, lip: 3 }).setDepth(19);
    const lcd = pixTex(this, 'lcd', 104, 16, p => {
      p.shape(0, 0, 104, 16, 2, COLORS.ink);
      p.shape(1, 1, 102, 14, 1, 0x170d06);
      for (let y = 2; y < 15; y += 2) p.rect(2, y, 100, 1, 0x000000, 0.35);
    });
    pimg(this, 45, 90, lcd).setDepth(19);
    txt(this, 45, 77, 'SCORE', { size: 12, color: COLORS.goldHex }).setOrigin(0, 0.5).setDepth(20);
    // 꺼진 세그먼트 잔상 + 실제 숫자 (오른쪽 정렬)
    txt(this, 348, 114, '88888888', { font: FONT_MONO, size: 36, color: '#2e1a0a', shadow: false }).setOrigin(1, 0.5).setDepth(20);
    this.scoreText = txt(this, 348, 114, '0', { font: FONT_MONO, size: 36, color: '#ffcf4a', shadow: false }).setOrigin(1, 0.5).setDepth(21);
    this.scoreText.setShadow(0, 0, '#ff8a00', 10, false, true);
    this.bestText = txt(this, 45, 156, `BEST ${fmtScore(this.save.loadHighScore())}`, { size: 12, color: COLORS.textDim }).setOrigin(0, 0.5).setDepth(20);
    // 다음 연출 단계 진행도
    pimg(this, 186, 156, pixTex(this, 'mbar', 54, 5, p => { p.shape(0, 0, 54, 5, 1, COLORS.ink); p.rect(1, 1, 52, 3, 0x170d06); })).setDepth(20);
    this.milestoneFill = pimg(this, 189, 159, 'px-sq').setDepth(21).setScale(0, PX * 3);
    this.milestoneText = txt(this, 348, 143, '', { size: 12, color: COLORS.goldHex }).setOrigin(1, 0.5).setDepth(21);
    this.chainText = txt(this, 348, 77, '', { size: 12, color: COLORS.redHex }).setOrigin(1, 0.5).setDepth(21).setAlpha(0);
    // 하트 (목숨)
    this.heartIcons = [];
    for (let i = 0; i < BALANCE.rescueStart; i++) {
      this.heartIcons.push(this.add.image(126 + i * 27, 77, 'heart').setScale(2).setDepth(21));
    }
    this.updateHearts();
    this.updateMilestone(false);

    // NEXT 카드 홀더 (펠트)
    panel(this, 393, 57, 126, 126, 'hud-next', { fill: COLORS.felt, trim: COLORS.brass, rivets: COLORS.brass, lip: 3 }).setDepth(19);
    txt(this, NEXT_X, 76, 'NEXT', { size: 12, color: COLORS.goldHex }).setOrigin(0.5).setDepth(20);
  }

  private updateHearts(): void {
    this.heartIcons.forEach((h, i) => h.setTexture(i < this.hearts ? 'heart' : 'heart-empty'));
  }

  /** 막혔을 때: 하트 하나를 쓰고 1·2·3 카드를 치운 뒤 계속 */
  private doRescue(): void {
    this.isAnimating = true;
    this.buffered = null;
    this.hearts--;
    const icon = this.heartIcons[this.hearts];
    // 아이콘이 부르르 떨다가 비고, 그 자리에서 천사가 날아오른다
    if (icon) {
      this.tweens.add({ targets: icon, x: icon.x + 3, duration: 40, yoyo: true, repeat: 3,
        onComplete: () => { this.updateHearts(); this.fx.angel(icon.x, icon.y); } });
    }
    this.sfx.play('blocked', { volume: 0.4, rate: 0.7 });
    Music.get(this)?.muffle(2600);
    Music.get(this)?.tapeWarp(-200, 900);
    const limit = this.board.clearLimit();
    this.time.delayedCall(450, () => this.fx.lastChance(this.hearts, limit));
    this.fx.shake(6, 300);
    this.time.delayedCall(1100, () => {
      const removed = this.board.rescue();
      removed.forEach((t, i) => {
        const c = this.boardRenderer.detach(t.id);
        if (c) this.fx.flyAway(c, i * 50);
      });
      this.sfx.coins(Math.min(12, removed.length * 2));
      this.time.delayedCall(removed.length * 50 + 450, () => {
        this.boardRenderer.render(this.board.getGrid());
        this.setScore(this.scoreMgr.boardScore(this.board.getGrid()));
        this.isAnimating = false;
      });
    });
  }

  /** 점수창 아래 진행도: 지금 최고 타일 → 다음 연출 단계 */
  private updateMilestone(animate = true): void {
    const max = this.board.getMaxTileValue();
    const goal = TIER_GATES.find(v => v > max);
    let k = 1;
    if (goal) {
      const prev = [...TIER_GATES].reverse().find(v => v <= max) ?? 3;
      k = Math.max(0.05, Math.min(1, (Math.log2(max) - Math.log2(prev)) / (Math.log2(goal) - Math.log2(prev))));
      this.milestoneText.setText(goal >= 48 ? `다음 ▶ ${goal} 뇌절` : `다음 ▶ ${goal}`);
    } else this.milestoneText.setText('★ 풀 뇌절 개방 ★');
    const col = valueColor(goal ?? max);
    const target = Math.max(1, Math.round(52 * k)) * PX;
    this.milestoneFill.setTint(col);
    this.milestoneText.setColor(hex(lighten(col, 0.35)));
    this.tweens.killTweensOf(this.milestoneFill);
    if (animate) this.tweens.add({ targets: this.milestoneFill, scaleX: target, duration: 300, ease: 'Stepped', easeParams: [6] });
    else this.milestoneFill.scaleX = target;
  }

  private setScore(v: number, animate = true): void {
    const from = this.shownScore.v;
    const gain = v - from;
    this.tweens.killTweensOf(this.shownScore);
    if (!animate || gain <= 0) {
      this.shownScore.v = v;
      this.scoreText.setText(fmtScore(v));
      return;
    }
    this.tweens.add({
      targets: this.shownScore, v, duration: Math.min(700, 180 + Math.log10(gain + 1) * 140), ease: 'Cubic.Out',
      onUpdate: () => { this.scoreText.setText(fmtScore(this.shownScore.v)); this.sfx.tick(); },
    });
    const k = Math.min(1.35, 1.05 + Math.log10(gain + 1) * 0.08);
    this.tweens.killTweensOf(this.scoreText);
    this.scoreText.setScale(1);
    this.tweens.add({ targets: this.scoreText, scale: k, duration: 80, yoyo: true, ease: 'Quad.Out' });
    if (v > this.save.loadHighScore()) this.bestText.setText(`BEST ${fmtScore(v)}`).setColor(COLORS.goldHex);
  }

  // ── 입력 ─────────────────────────────────────────────────────

  private bindInput(): void {
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      if (this.quitBox) { if (e.code === 'Escape') this.closeQuit(); return; }
      if (e.code === 'Escape') { this.openQuit(); return; }
      const d = KEYMAP[e.code];
      if (d) {
        e.preventDefault();
        if (e.repeat) return;          // 꾹 누르고 있을 때 자동 반복 입력은 무시 (실수 방지)
        this.handleMove(d);
      }
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { if (!this.quitBox) this.swipeStart = { x: p.worldX, y: p.worldY }; });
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

  // ── 나가기 확인 ───────────────────────────────────────────────

  private quitBox: Phaser.GameObjects.Container | null = null;

  /** 판 도중 나가기: 실수로 날리지 않게 한 번 묻는다 */
  private openQuit(): void {
    if (this.quitBox || this.gameOver) return;
    if (this.tutorial) this.tutorial.setVisible(false);
    const cx = VIEW_W / 2, cy = VIEW_H / 2;
    const veil = this.add.rectangle(cx, cy, VIEW_W * 1.4, VIEW_H * 1.4, 0x05020d, 1).setAlpha(0.7).setInteractive();
    const plate = panel(this, -186, -96, 372, 192, 'quit', { fill: COLORS.panel, trim: COLORS.brass, rivets: COLORS.brass, lip: 4, r: 4 });
    const t1 = txt(this, 0, -52, '게임을 그만둘까요?', { size: 24, color: COLORS.text }).setOrigin(0.5);
    const t2 = txt(this, 0, -18, '지금 판의 점수는 기록되지 않아요', { size: 12, color: COLORS.textDim }).setOrigin(0.5);
    const keep = keyButton(this, -78, 46, 48, '계속하기', () => this.closeQuit(), { w: 138, size: 12, fill: COLORS.felt, sfx: () => this.sfx.play('click', { volume: 0.5 }) });
    const quit = keyButton(this, 78, 46, 48, '그만두기', () => { this.sfx.play('blocked', { volume: 0.4 }); this.scene.start('MenuScene'); }, { w: 138, size: 12, fill: COLORS.redLo, sfx: () => this.sfx.play('click', { volume: 0.5 }) });
    const box = this.add.container(cx, cy, [plate, t1, t2, keep.c, quit.c]).setScale(0.6).setAlpha(0);
    this.quitBox = this.add.container(0, 0, [veil, box]).setDepth(200);
    this.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 180, ease: 'Back.Out' });
    this.swipeStart = null;
  }

  private closeQuit(): void {
    this.quitBox?.destroy(true);
    this.quitBox = null;
    this.tutorial?.setVisible(true);
  }

  private handleMove(dir: Direction): void {
    if (this.gameOver || this.quitBox) return;
    // 굵은 연출이 나오는 동안은 조작 불가 (입력도 쌓아두지 않는다)
    if (this.fx.busy) { this.buffered = null; return; }
    if (this.isAnimating) { this.buffered = dir; return; }

    const [dx, dy] = DELTA[dir];
    if (!this.board.slide(dir)) {
      this.fx.blocked(this.boardRenderer.root, dx, dy);
      return;
    }
    this.isAnimating = true;
    this.hideTutorial();
    const move = this.board.lastMove!;
    this.fx.nudge(this.boardRenderer.root, dx, dy);
    this.sfx.play('slide', { volume: 0.22, detune: -100 + Math.random() * 100 });

    this.boardRenderer.animateMove(this.board.getGrid(), move, () => {
      this.onArrive(move.merges, dir);
    });
  }

  private onArrive(merges: { id: string; value: number; r: number; c: number; joker: boolean }[], dir: Direction): void {
    const grid = this.board.getGrid();

    // 연쇄(연속 이동에서 합체가 이어짐) 카운트
    if (merges.length > 0) this.chain++; else this.chain = 0;
    this.updateChainText();

    // 작은 값부터 순서대로 터뜨려 큰 합체가 마지막에 덮도록
    const sorted = [...merges].sort((a, b) => a.value - b.value);
    const bestBefore = Settings.bestTile;
    const runBefore = this.runBestTile;
    let newMax = 0;
    sorted.forEach((m, i) => {
      const s = this.boardRenderer.getSprite(m.id);
      // 이번 판에서 처음 만든 숫자 = 풀 연출 (컷인·슬로모). 같은 판에서 반복되면 단축판.
      const firstTime = m.value > runBefore && m.value >= 6;
      if (m.value > newMax) newMax = m.value;
      const fire = () => this.fx.merge({
        x: this.boardRenderer.tileX(m.c), y: this.boardRenderer.tileY(m.r),
        value: m.value, row: m.r, col: m.c, chain: this.chain - 1 + i,
        firstTime, target: s?.container,
      }, this.scoreMgr.calcMergeScore(m.value));
      if (i === 0) fire(); else this.time.delayedCall(i * 55, fire);
      if (m.joker) this.time.delayedCall(i * 55 + 40, () => this.fx.joker(this.boardRenderer.tileX(m.c), this.boardRenderer.tileY(m.r)));
    });
    if (merges.length >= 2) {
      const cx = merges.reduce((a, m) => a + this.boardRenderer.tileX(m.c), 0) / merges.length;
      const cy = merges.reduce((a, m) => a + this.boardRenderer.tileY(m.r), 0) / merges.length;
      this.time.delayedCall(merges.length * 55, () => this.fx.combo(merges.length, cx, cy - 40));
    }
    if (newMax > bestBefore && newMax >= 6) {
      Settings.bestTile = newMax;
      if (tierOf(newMax) >= 3) {
        this.fx.celebrate();
        this.time.delayedCall(400, () => this.fx.floatText(VIEW_W / 2, 206, `★ 최고 기록 ${newMax} ★`, COLORS.goldHex, 24, 20));
      }
    }
    if (newMax > this.runBestTile) this.runBestTile = newMax;
    if (merges.length) {
      const before = TIER_GATES.filter(g => g <= runBefore).length;
      this.updateMilestone(true);
      Music.get(this)?.intensityFor(this.board.getMaxTileValue());
      // 다음 연출 단계 개방: 레벨업 징글
      if (TIER_GATES.filter(g => g <= this.runBestTile).length > before) this.time.delayedCall(250, () => this.sfx.levelUp(this.runBestTile >= 192));
    }

    this.setScore(this.scoreMgr.boardScore(grid));

    // 새 타일 등장
    const spawn = this.board.spawnNextTile();
    this.nextTileUI.updatePreview(this.board.nextPreview);
    if (!spawn) { this.finishMove(); return; }
    const sp = this.boardRenderer.animateSpawn(spawn, dir, () => this.finishMove());
    this.sfx.play('slide', { volume: 0.1, detune: 500 + Math.random() * 200 });
    if (spawn.bonus) {
      const x = this.boardRenderer.tileX(spawn.c), y = this.boardRenderer.tileY(spawn.r);
      this.time.delayedCall(90, () => {
        this.fx.floatText(x, y - 36, 'BONUS!', COLORS.goldHex, 24, 30);
        this.sfx.coins(4);
        this.tweens.add({ targets: sp.container, angle: { from: -12, to: 0 }, duration: 300, ease: 'Back.Out' });
      });
    }
  }

  private updateChainText(): void {
    if (this.chain >= 2) {
      const col = lighten(valueColor([3, 6, 12, 24, 48, 96, 192, 384][Math.min(this.chain - 2, 7)]), 0.25);
      this.chainText.setText(`CHAIN ×${this.chain}`).setColor(hex(col)).setAlpha(1);
      this.tweens.killTweensOf(this.chainText);
      this.chainText.setScale(1.5);
      this.tweens.add({ targets: this.chainText, scale: 1, duration: 180, ease: 'Back.Out' });
    } else if (this.chainText.alpha > 0) {
      this.tweens.add({ targets: this.chainText, alpha: 0, duration: 200 });
    }
  }

  private finishMove(): void {
    this.isAnimating = false;
    if (this.board.isGameOver()) {
      if (this.hearts > 0) this.doRescue(); else this.onGameOver();
      return;
    }
    if (this.buffered) {
      const d = this.buffered;
      this.buffered = null;
      if (!this.fx.busy) this.handleMove(d);
    }
  }

  private onGameOver(): void {
    this.gameOver = true;
    this.buffered = null;
    this.sfx.play('blocked', { volume: 0.5, rate: 0.6 });
    this.sfx.boom(0.6);
    Music.get(this)?.tapeWarp(-400, 1400);
    Music.get(this)?.setMode('over');
    this.sfx.gameOverJingle();
    this.fx.shake(6, 300);
    this.boardRenderer.marquee?.setBase('alt');
    // 카드가 하나씩 기울며 주저앉음
    let i = 0;
    for (const s of this.boardRenderer.allSprites()) {
      this.tweens.add({ targets: s.container, angle: Phaser.Math.Between(-8, 8), y: s.container.y + 6, delay: 300 + i * 30, duration: 300, ease: 'Quad.In' });
      i++;
    }
    const veil = this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W * 1.4, VIEW_H * 1.4, 0x0b0718, 1).setAlpha(0).setDepth(70);
    this.tweens.add({ targets: veil, alpha: 0.55, delay: 500, duration: 500 });
    this.time.delayedCall(1150, () => {
      this.scene.start('ScoreRevealScene', { grid: this.board.getGrid() });
    });
  }

  // ── 디버그 (?debug) ──────────────────────────────────────────

  private setupDebug(): void {
    if (!new URLSearchParams(location.search).has('debug')) return;
    // 숫자키 = 왼쪽으로 밀면 만들어질 결과값
    const presets: Record<string, number> = { Digit0: 3, Digit1: 6, Digit2: 12, Digit3: 24, Digit4: 48, Digit5: 96, Digit6: 192, Digit7: 384, Digit8: 768, Digit9: 1536, KeyK: 3072, KeyL: 6144 };
    const setup = (v: number) => {
      const a = v === 3 ? 1 : v / 2;
      const b = v === 3 ? 2 : v / 2;
      this.board.setValues([[a, b, 0, 1], [3, 6, 12, 2], [0, 24, 0, 0], [0, 0, 48, 0]]);
      this.boardRenderer.render(this.board.getGrid());
      this.nextTileUI.updatePreview(this.board.nextPreview);
      this.runBestTile = Math.min(this.runBestTile, 3);
      this.updateMilestone(false);
      this.isAnimating = false;
      this.gameOver = false;
    };
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      if (presets[e.code]) setup(presets[e.code]);
      if (e.code === 'KeyB') { this.board.forceNext(24); this.nextTileUI.updatePreview({ value: 24, bonus: true, candidates: [12, 24, 48] }); }
      if (e.code === 'KeyR') { Settings.bestTile = 0; this.runBestTile = 0; }
      if (e.code === 'KeyJ') { this.board.forceNext(WILD); this.nextTileUI.updatePreview(this.board.nextPreview); }
    });
    const w = window as unknown as Record<string, unknown>;
    w.__threes = {
      setup, board: this.board, scene: this,
      move: (d: Direction) => this.handleMove(d),
      stuck: () => {
        // 왼쪽으로 밀면 꽉 막히는 판 (하트 소모 확인용)
        this.board.setValues([[3, 6, 3, 6], [6, 1, 6, 3], [3, 6, 2, 6], [0, 6, 3, 6]]);
        this.board.forceNext(12);
        this.boardRenderer.render(this.board.getGrid());
      },
      resetBest: () => { Settings.bestTile = 0; this.runBestTile = 0; },
    };
  }
}
