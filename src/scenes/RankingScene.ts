import Phaser from 'phaser';
import { RankManager, RankEntry } from '../utils/RankManager';
import { setupCamera } from '../ui/Camera';
import { Background } from '../fx/Background';
import { COLORS, FONT_UI, FONT_NUM } from '../ui/Theme';

const FONT = FONT_UI;

const GOLD   = 0xffd700;
const SILVER = 0xc0c0c0;
const BRONZE = 0xcd7f32;
const PODIUM_COLORS   = [GOLD, SILVER, BRONZE];
const PLATFORM_FILLS  = [0xffe566, 0xd8d8d8, 0xe8a060];
const PLATFORM_BORDER = [0xe8c000, 0xa0a0a0, 0xb87030];

// 왕관 그리기
function drawCrown(
  gfx: Phaser.GameObjects.Graphics,
  cx: number, cy: number,
  color: number, sc = 1
): void {
  const w = 22 * sc, h = 16 * sc;
  gfx.fillStyle(color, 1);
  // 베이스 바
  gfx.fillRect(cx - w, cy - 5 * sc, w * 2, 7 * sc);
  // 왼쪽 스파이크
  gfx.fillTriangle(
    cx - w,          cy - 5 * sc,
    cx - w,          cy - h,
    cx - w * 0.55,   cy - 5 * sc,
  );
  // 가운데 스파이크 (가장 높음)
  gfx.fillTriangle(
    cx - w * 0.18,   cy - 5 * sc,
    cx + w * 0.18,   cy - 5 * sc,
    cx,              cy - h * 1.6,
  );
  // 오른쪽 스파이크
  gfx.fillTriangle(
    cx + w,          cy - 5 * sc,
    cx + w,          cy - h,
    cx + w * 0.55,   cy - 5 * sc,
  );
  // 보석 (흰 점)
  gfx.fillStyle(0xffffff, 0.9);
  gfx.fillCircle(cx, cy - h * 1.6, 2.5 * sc);
  gfx.fillCircle(cx - w, cy - h, 2 * sc);
  gfx.fillCircle(cx + w, cy - h, 2 * sc);
}

export class RankingScene extends Phaser.Scene {
  constructor() { super('RankingScene'); }

  create(): void {
    setupCamera(this);
    const width = 540, height = 720;

    // 배경
    new Background(this);

    // ── 뒤로 가기 화살표 ─────────────────────────────────────────
    const arrowBg = this.add.graphics().setPosition(32, 32).setDepth(5);
    arrowBg.fillStyle(COLORS.panel, 1);
    arrowBg.fillRoundedRect(-22, -22, 44, 44, 11);
    const arrowTxt = this.add.text(32, 32, '←', {
      fontSize: '22px', fontFamily: FONT, color: COLORS.text,
    }).setOrigin(0.5).setDepth(6);
    const backZone = this.add.zone(32, 32, 44, 44).setDepth(7).setInteractive({ useHandCursor: true });
    backZone.on('pointerdown', () => {
      backZone.disableInteractive();
      this.tweens.add({
        targets: [arrowBg, arrowTxt], scaleX: 0.82, scaleY: 0.82,
        duration: 70, yoyo: true, ease: 'Sine.easeOut',
        onComplete: () => this.scene.start('MenuScene'),
      });
    });

    // ── 제목 ────────────────────────────────────────────────────
    this.add.text(width / 2, 38, 'RANKING', {
      fontSize: '30px', fontFamily: FONT_NUM, color: '#ffffff', stroke: COLORS.accentHex, strokeThickness: 8, letterSpacing: 4,
    }).setOrigin(0.5);

    // ── 랭킹 데이터 로드 ─────────────────────────────────────────
    const top = RankManager.getTop(10);

    if (top.length === 0) {
      this.add.text(width / 2, height / 2, '아직 기록이 없습니다.\n게임을 플레이해 보세요!', {
        fontSize: '20px', fontFamily: FONT, color: COLORS.textDim,
        align: 'center', lineSpacing: 10,
      }).setOrigin(0.5);
    } else {
      this.drawPodium(top, width);
      this.drawList(top, width);
    }

    // ── 컨페티 입장 효과 ─────────────────────────────────────────
    this.spawnConfetti(width, height);
  }

  private drawPodium(top: RankEntry[], width: number): void {
    // 플랫폼 중심 x 좌표 (2nd, 1st, 3rd)
    const CX  = [130, 270, 410];
    const BASE_Y = 308;               // 플랫폼 바닥 y
    const PW  = 118;                  // 플랫폼 너비
    const PH  = [115, 80, 58];        // 1st, 2nd, 3rd 높이 (index=rank-1)
    // order: 1st→index0, 2nd→index1, 3rd→index2
    // 화면 배치 순서: 2nd(left), 1st(center), 3rd(right)
    const ORDER = [1, 0, 2];          // [왼쪽=2등, 중앙=1등, 오른쪽=3등] 의 데이터 인덱스

    const gfx = this.add.graphics().setDepth(1);

    for (let slot = 0; slot < 3; slot++) {
      const rankIdx = ORDER[slot];           // 데이터 인덱스 (0=1등, 1=2등, 2=3등)
      const cx = CX[slot];
      const ph = PH[rankIdx];
      const topY = BASE_Y - ph;

      // 플랫폼 배경
      gfx.fillStyle(PLATFORM_FILLS[rankIdx], 1);
      gfx.fillRoundedRect(cx - PW / 2, topY, PW, ph, 10);
      gfx.lineStyle(3, PLATFORM_BORDER[rankIdx], 1);
      gfx.strokeRoundedRect(cx - PW / 2, topY, PW, ph, 10);

      // 순위 번호 (플랫폼 위)
      this.add.text(cx, topY + ph / 2, String(rankIdx + 1), {
        fontSize: '28px', fontFamily: FONT, color: '#ffffff',
        fontStyle: 'bold', stroke: '#00000033', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(2);

      if (rankIdx < top.length) {
        const entry = top[rankIdx];
        const nameStr = this.truncate(entry.name, 7);

        // 왕관
        const crownY = topY - 18;
        drawCrown(gfx, cx, crownY, PODIUM_COLORS[rankIdx], rankIdx === 0 ? 1.15 : 0.9);

        // 이름
        this.add.text(cx, topY - 86, nameStr, {
          fontSize: rankIdx === 0 ? '16px' : '14px',
          fontFamily: FONT, color: COLORS.text,
        }).setOrigin(0.5).setDepth(2);

        // 점수
        this.add.text(cx, topY - 64, String(entry.score), {
          fontSize: rankIdx === 0 ? '17px' : '15px',
          fontFamily: FONT_NUM, color: '#ffffff', stroke: '#0b0718', strokeThickness: 5,
        }).setOrigin(0.5).setDepth(2);
      } else {
        this.add.text(cx, topY - 30, '???', {
          fontSize: '14px', fontFamily: FONT, color: COLORS.textDim,
        }).setOrigin(0.5).setDepth(2);
      }
    }
  }

  private drawList(top: RankEntry[], width: number): void {
    const startY = 326;
    const ROW_H  = 43;
    const startRank = Math.min(4, top.length + 1);

    // 리스트 배경 카드
    const listCount = Math.max(0, top.length - 3);
    if (listCount === 0) return;

    const listH = listCount * ROW_H + 8;
    const cardGfx = this.add.graphics().setDepth(1);
    cardGfx.fillStyle(COLORS.panel, 0.95);
    cardGfx.fillRoundedRect(20, startY, width - 40, listH, 14);

    for (let i = 3; i < top.length; i++) {
      const entry = top[i];
      const rank  = i + 1;
      const rowY  = startY + (i - 3) * ROW_H + ROW_H / 2 + 4;

      // 짝수 행 미세 음영
      if ((i - 3) % 2 === 1) {
        const rowGfx = this.add.graphics().setDepth(1);
        rowGfx.fillStyle(COLORS.panelEdge, 0.5);
        rowGfx.fillRoundedRect(20, startY + (i - 3) * ROW_H + 4, width - 40, ROW_H, 8);
      }

      // 순위
      this.add.text(50, rowY, String(rank), {
        fontSize: '16px', fontFamily: FONT_NUM, color: COLORS.textDim,
      }).setOrigin(0.5).setDepth(2);

      // 이름
      this.add.text(90, rowY, this.truncate(entry.name, 10), {
        fontSize: '17px', fontFamily: FONT, color: COLORS.text,
      }).setOrigin(0, 0.5).setDepth(2);

      // 점수
      this.add.text(width - 36, rowY, String(entry.score), {
        fontSize: '17px', fontFamily: FONT_NUM, color: COLORS.accentHex,
      }).setOrigin(1, 0.5).setDepth(2);
    }
  }

  private spawnConfetti(width: number, height: number): void {
    const cols = [0xff6b6b, 0xffd93d, 0x6bcb77, 0x4d96ff, 0xff9f43, 0xcc5de8, 0xf76c5e, 0xa29bfe, 0xffeaa7];
    for (let i = 0; i < 80; i++) {
      const x    = Math.random() * width;
      const col  = cols[Math.floor(Math.random() * cols.length)];
      const w    = 5 + Math.random() * 7;
      const h    = w * (1.2 + Math.random() * 0.8);
      const delay = Math.random() * 1000;
      const dur   = 1600 + Math.random() * 1400;

      const piece = this.add.rectangle(x, -15, w, h, col)
        .setDepth(20)
        .setAngle(Math.random() * 360);

      this.tweens.add({
        targets: piece,
        y: height + 20,
        x: x + (Math.random() - 0.5) * 100,
        angle: piece.angle + (Math.random() - 0.5) * 480,
        delay, duration: dur, ease: 'Linear',
        onComplete: () => piece.destroy(),
      });
    }
  }

  private truncate(name: string, max: number): string {
    return name.length > max ? name.slice(0, max) + '…' : name;
  }
}
