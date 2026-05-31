import Phaser from 'phaser';
import { Grid } from '../systems/Board';
import { BoardRenderer, TILE_SIZE, BOARD_SIZE, GAP } from '../ui/BoardRenderer';
import { SaveManager } from '../utils/SaveManager';
import { RankManager } from '../utils/RankManager';

const FONT = "'Nunito', 'Arial Rounded MT Bold', Arial, sans-serif";
const CORNER_R = 14;
const BTN_SQ   = 70;   // 아이콘 버튼 한 변

function calcTileScore(value: number): number {
  if (value < 3) return 0;
  return Math.round(Math.pow(3, Math.log2(value / 3) + 1));
}

// ── 아이콘: 원형 화살표 (로컬 0,0 기준) ─────────────────────────
function drawRefreshIcon(gfx: Phaser.GameObjects.Graphics, sz: number): void {
  const r  = sz * 0.26;
  const lw = sz * 0.082;
  // 약 285° 호 (시계 방향): -90° → 195°
  const startRad = Phaser.Math.DegToRad(-90);
  const endRad   = Phaser.Math.DegToRad(195);

  gfx.lineStyle(lw, 0xffffff, 1);
  gfx.beginPath();
  gfx.arc(0, 0, r, startRad, endRad, false);
  gfx.strokePath();

  // 호 끝점 (195°)
  const ex = Math.cos(endRad) * r;
  const ey = Math.sin(endRad) * r;
  // 시계 방향 접선 = endRad + PI/2
  const tRad = endRad + Math.PI / 2;
  const hs   = sz * 0.10;

  // 화살촉: 접선 방향으로 뾰족한 삼각형
  gfx.fillStyle(0xffffff, 1);
  gfx.fillTriangle(
    ex + Math.cos(tRad + Math.PI / 2) * hs, ey + Math.sin(tRad + Math.PI / 2) * hs, // 왼 날개
    ex + Math.cos(tRad - Math.PI / 2) * hs, ey + Math.sin(tRad - Math.PI / 2) * hs, // 오른 날개
    ex + Math.cos(tRad) * hs * 1.9,         ey + Math.sin(tRad) * hs * 1.9,          // 끝점
  );
}

// ── 아이콘: 집 (로컬 0,0 기준, 수직 중앙 정렬) ──────────────────
function drawHomeIcon(gfx: Phaser.GameObjects.Graphics, sz: number): void {
  // 전체 높이 sz*0.48 → -sz*0.24 ~ +sz*0.24 로 중앙 정렬
  const roofApexY = -sz * 0.240;  // 꼭짓점
  const roofBaseY =  0;            // 지붕 바닥 = 몸체 상단 (중앙)
  const bodyBotY  =  sz * 0.240;  // 몸체 하단

  const rw = sz * 0.36;  // 지붕 반폭
  const bw = sz * 0.27;  // 몸체 반폭

  gfx.fillStyle(0xffffff, 1);
  // 지붕
  gfx.fillTriangle(0, roofApexY, -rw, roofBaseY, rw, roofBaseY);
  // 몸체
  gfx.fillRect(-bw, roofBaseY, bw * 2, bodyBotY - roofBaseY);
  // 문: 반투명 어둠 오버레이 (어떤 배경색에서도 자연스러움)
  gfx.fillStyle(0x000000, 0.20);
  const dw = sz * 0.11, dh = sz * 0.13;
  gfx.fillRect(-dw / 2, bodyBotY - dh, dw, dh);
}

// ── 정사각형 아이콘 버튼 팩토리 ─────────────────────────────────
function makeSqBtn(
  scene: Phaser.Scene, cx: number, cy: number, sz: number,
  bgCol: number, hoverCol: number,
  iconFn: (g: Phaser.GameObjects.Graphics) => void,
  onClick: () => void, depth = 14
): { bg: Phaser.GameObjects.Graphics; icon: Phaser.GameObjects.Graphics } {
  const bg = scene.add.graphics().setPosition(cx, cy).setDepth(depth).setAlpha(0);
  const drawBg = (c: number) => {
    bg.clear();
    bg.fillStyle(c, 1);
    bg.fillRoundedRect(-sz / 2, -sz / 2, sz, sz, 18);
  };
  drawBg(bgCol);

  const icon = scene.add.graphics().setPosition(cx, cy).setDepth(depth + 1).setAlpha(0);
  iconFn(icon);

  const zone = scene.add.zone(cx, cy, sz, sz).setDepth(depth + 2).setInteractive({ useHandCursor: true });
  zone.on('pointerover', () => drawBg(hoverCol));
  zone.on('pointerout',  () => drawBg(bgCol));
  zone.on('pointerdown', () => {
    zone.disableInteractive();
    scene.tweens.add({
      targets: [bg, icon],
      scaleX: 0.86, scaleY: 0.86,
      duration: 75, yoyo: true, ease: 'Sine.easeOut',
      onComplete: onClick,
    });
  });

  return { bg, icon };
}

type ScoringTile = { r: number; c: number; score: number };

export class ScoreRevealScene extends Phaser.Scene {
  private grid!: Grid;
  private boardRenderer!: BoardRenderer;
  private totalText!: Phaser.GameObjects.Text;
  private runningTotal = 0;

  constructor() { super('ScoreRevealScene'); }

  init(data: { grid: Grid }): void {
    this.grid = data.grid;
    this.runningTotal = 0;
  }

  create(): void {
    const { width, height } = this.scale;
    const bx = (width - BOARD_SIZE) / 2;
    const by = (height - BOARD_SIZE) / 2 + 50;

    this.add.rectangle(width / 2, height / 2, width, height, 0xede8e0);

    this.add.text(width / 2, by - 96, '결 과', {
      fontSize: '20px', fontFamily: FONT, color: '#9b8e82', fontStyle: 'bold', letterSpacing: 4,
    }).setOrigin(0.5);

    this.totalText = this.add.text(width / 2, by - 64, '합계: 0', {
      fontSize: '26px', fontFamily: FONT, color: '#f76c5e', fontStyle: 'bold',
    }).setOrigin(0.5);

    this.boardRenderer = new BoardRenderer(this, bx, by);
    this.boardRenderer.drawBackground();
    this.boardRenderer.render(this.grid);

    const tiles: ScoringTile[] = [];
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const tile = this.grid[r][c];
        if (tile && tile.value >= 3)
          tiles.push({ r, c, score: calcTileScore(tile.value) });
      }

    this.playDefeatAnim(bx, by, () => this.revealNext(tiles, 0, bx, by));
  }

  private playDefeatAnim(bx: number, by: number, onDone: () => void): void {
    const { width, height } = this.scale;

    const overlay = this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0).setDepth(8);
    this.tweens.add({ targets: overlay, alpha: 0.52, duration: 280 });

    this.time.delayedCall(200, () => {
      const maskGfx = this.make.graphics({ add: false } as any) as Phaser.GameObjects.Graphics;
      maskGfx.fillStyle(0xffffff, 1);
      maskGfx.fillRoundedRect(bx, by, BOARD_SIZE, BOARD_SIZE, 20);
      const mask = maskGfx.createGeometryMask();

      const shine = this.add.graphics().setDepth(9);
      shine.fillStyle(0xffffff, 0.70);
      shine.fillRect(-70, -700, 110, 1400);
      shine.fillStyle(0xffffff, 0.25);
      shine.fillRect(50, -700, 60, 1400);
      shine.setAngle(-22);
      shine.x = bx - 120;
      shine.y = by + BOARD_SIZE / 2;
      shine.setMask(mask);

      this.tweens.add({
        targets: shine, x: bx + BOARD_SIZE + 140,
        duration: 520, ease: 'Quad.easeIn',
        onComplete: () => { shine.destroy(); maskGfx.destroy(); },
      });
    });

    this.time.delayedCall(330, () => {
      const txt = this.add.text(width / 2, height / 2, '게임 오버', {
        fontSize: '54px', fontFamily: FONT, color: '#ffffff', fontStyle: 'bold',
        stroke: '#00000088', strokeThickness: 6,
      }).setOrigin(0.5).setDepth(10).setAlpha(0).setScale(0.7);

      this.tweens.add({ targets: txt, alpha: 1, scale: 1, duration: 220, ease: 'Back.Out' });

      this.time.delayedCall(820, () => {
        this.tweens.add({
          targets: [overlay, txt], alpha: 0, duration: 320,
          onComplete: () => { overlay.destroy(); txt.destroy(); onDone(); },
        });
      });
    });
  }

  private revealNext(tiles: ScoringTile[], idx: number, bx: number, by: number): void {
    if (idx >= tiles.length) {
      this.time.delayedCall(350, () => this.showResult());
      return;
    }

    const { r, c, score } = tiles[idx];
    const tx = bx + GAP + c * (TILE_SIZE + GAP) + TILE_SIZE / 2;
    const ty = by + GAP + r * (TILE_SIZE + GAP) + TILE_SIZE / 2;

    const hl = this.add.graphics().setDepth(2);
    hl.fillStyle(0xffffff, 0.38);
    hl.fillRoundedRect(tx - TILE_SIZE / 2, ty - TILE_SIZE / 2, TILE_SIZE, TILE_SIZE, CORNER_R);
    this.tweens.add({ targets: hl, alpha: 0, duration: 380, onComplete: () => hl.destroy() });

    const scoreLabel = this.add.text(tx, ty - 8, `+${score}`, {
      fontSize: '28px', fontFamily: FONT, color: '#ffffff',
      fontStyle: 'bold', stroke: '#00000077', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(3).setAlpha(0);

    this.tweens.add({ targets: scoreLabel, y: ty - 62, alpha: 1, duration: 170, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: scoreLabel, alpha: 0, delay: 300, duration: 180, onComplete: () => scoreLabel.destroy() });

    this.runningTotal += score;
    const snap = this.runningTotal;
    this.time.delayedCall(170, () => {
      this.totalText.setText(`합계: ${snap}`);
      this.tweens.add({ targets: this.totalText, scaleX: 1.18, scaleY: 1.18, duration: 80, yoyo: true, ease: 'Sine.easeOut' });
    });

    this.time.delayedCall(370, () => this.revealNext(tiles, idx + 1, bx, by));
  }

  private showResult(): void {
    const { width, height } = this.scale;
    const cx = width / 2, cy = height / 2;

    const save = new SaveManager();
    const playerName = save.loadName();
    const prevBest   = save.loadHighScore();
    const isNewBest  = this.runningTotal > prevBest;
    if (isNewBest) save.saveHighScore(this.runningTotal);
    const best = isNewBest ? this.runningTotal : prevBest;

    RankManager.submit(playerName, this.runningTotal);

    // 오버레이
    const overlay = this.add.rectangle(cx, cy, width, height, 0x000000, 0).setDepth(12);
    this.tweens.add({ targets: overlay, alpha: 0.60, duration: 280 });

    // 패널
    const PW = 420, PH = 310;
    const panelGfx = this.add.graphics().setDepth(13).setAlpha(0);
    panelGfx.fillStyle(0xfaf6f0, 1);
    panelGfx.fillRoundedRect(cx - PW / 2, cy - PH / 2, PW, PH, 26);
    panelGfx.lineStyle(2, 0xe8ddd4, 1);
    panelGfx.strokeRoundedRect(cx - PW / 2, cy - PH / 2, PW, PH, 26);

    const labelScore = this.add.text(cx, cy - 104, '최종 점수', {
      fontSize: '14px', fontFamily: FONT, color: '#9b8e82', letterSpacing: 3,
    }).setOrigin(0.5).setDepth(14).setAlpha(0);

    const numScore = this.add.text(cx, cy - 60, String(this.runningTotal), {
      fontSize: '56px', fontFamily: FONT, color: '#f76c5e', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(14).setAlpha(0);

    const bestLabel = this.add.text(cx, cy + 12, isNewBest ? '최고 점수 갱신!' : `최고 점수: ${best}`, {
      fontSize: '19px', fontFamily: FONT,
      color: isNewBest ? '#f5c840' : '#9b8e82', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(14).setAlpha(0);

    // ── 정사각형 아이콘 버튼 (↺ 재시작 / ⌂ 메인) ─────────────────
    const SQ  = BTN_SQ, GAP_B = 20;
    const btnY = cy + 100;
    const lCx  = cx - SQ / 2 - GAP_B / 2;
    const rCx  = cx + SQ / 2 + GAP_B / 2;

    const { bg: rBg, icon: rIcon } = makeSqBtn(
      this, lCx, btnY, SQ, 0xf76c5e, 0xe04a2a,
      g => drawRefreshIcon(g, SQ),
      () => this.scene.start('GameScene')
    );

    const { bg: mBg, icon: mIcon } = makeSqBtn(
      this, rCx, btnY, SQ, 0x7a6e65, 0x5e5550,
      g => drawHomeIcon(g, SQ),
      () => this.scene.start('MenuScene')
    );

    // 페이드 인
    const els = [panelGfx, labelScore, numScore, bestLabel, rBg, rIcon, mBg, mIcon];
    els.forEach((el, i) => {
      this.tweens.add({
        targets: el, alpha: 1,
        scaleX: { from: 0.82, to: 1 }, scaleY: { from: 0.82, to: 1 },
        delay: 160 + i * 25, duration: 300, ease: 'Back.Out',
      });
    });
  }
}
