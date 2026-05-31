import Phaser from 'phaser';
import { SaveManager } from '../utils/SaveManager';
import { openNameInput } from '../utils/NameInput';
import { getTileColor, getTileTextColor } from '../ui/BoardRenderer';

const FONT   = "'Nunito', 'Arial Rounded MT Bold', Arial, sans-serif";
const BTN_SQ = 70;   // 플레이·랭킹 버튼 정사각형 한 변
const BTN_GAP = 20;  // 두 버튼 사이 간격

function darken(hex: number, v: number): number {
  const f = v <= 2 ? 0.80 : 0.88;
  return (Math.floor(((hex >> 16) & 0xff) * f) << 16)
       | (Math.floor(((hex >>  8) & 0xff) * f) <<  8)
       |  Math.floor( (hex        & 0xff) * f);
}

// ── 아이콘: ▶ 삼각형 (로컬 0,0 기준) ────────────────────────────
function drawPlayIcon(gfx: Phaser.GameObjects.Graphics, sz: number): void {
  gfx.fillStyle(0xffffff, 1);
  const tw = sz * 0.32, th = sz * 0.40;
  gfx.fillTriangle(
    -tw / 2 + 3, -th / 2,
    -tw / 2 + 3,  th / 2,
     tw / 2 + 3,  0,
  );
}

// ── 아이콘: 🏆 트로피 (로컬 0,0 기준, 수직 중앙 정렬) ──────────
function drawTrophyIcon(gfx: Phaser.GameObjects.Graphics, sz: number): void {
  // 전체 높이 배분 (합계 = sz*0.534 → ±sz*0.267 로 중앙 정렬)
  const rimTopY  = -sz * 0.267;  // 림 상단
  const cupTopY  = -sz * 0.207;  // 컵 상단 (림 아래)
  const cupBotY  =  sz * 0.093;  // 컵 하단
  const stemBotY =  sz * 0.193;  // 기둥 하단
  const baseBotY =  sz * 0.267;  // 받침 하단

  const topW = sz * 0.34;        // 컵 상단 반폭
  const botW = sz * 0.20;        // 컵 하단 반폭
  const rimW = topW + sz * 0.02; // 림(컵 입구) 반폭

  gfx.fillStyle(0xffffff, 1);

  // 1. 컵 입구 림 (필-라운드 사각형)
  const rimH = cupTopY - rimTopY;
  gfx.fillRoundedRect(-rimW, rimTopY, rimW * 2, rimH, rimH * 0.4);

  // 2. 컵 몸체: 사다리꼴 (중앙 직사각 + 양쪽 삼각형으로 분해)
  const cupH = cupBotY - cupTopY;
  gfx.fillRect(-botW, cupTopY, botW * 2, cupH);
  gfx.fillTriangle(-topW, cupTopY, -botW, cupTopY, -botW, cupBotY);
  gfx.fillTriangle( topW, cupTopY,  botW, cupTopY,  botW, cupBotY);

  // 3. 손잡이: arc stroke로 C자 모양
  const hR  = sz * 0.075;
  const hCy = cupTopY + cupH * 0.40;

  gfx.lineStyle(sz * 0.068, 0xffffff, 1);
  // 왼쪽 C (anticlockwise: 315°→45°, 호가 왼쪽으로 불룩)
  gfx.beginPath();
  gfx.arc(-topW - hR * 0.45, hCy, hR,
    Phaser.Math.DegToRad(315), Phaser.Math.DegToRad(45), true);
  gfx.strokePath();
  // 오른쪽 C (clockwise: 225°→135°, 호가 오른쪽으로 불룩)
  gfx.beginPath();
  gfx.arc( topW + hR * 0.45, hCy, hR,
    Phaser.Math.DegToRad(225), Phaser.Math.DegToRad(135), false);
  gfx.strokePath();

  gfx.fillStyle(0xffffff, 1);

  // 4. 기둥 (스템)
  const sw = sz * 0.075;
  gfx.fillRect(-sw, cupBotY, sw * 2, stemBotY - cupBotY);

  // 5. 받침 (둥근 양끝)
  const baseH = baseBotY - stemBotY;
  gfx.fillRoundedRect(-sz * 0.36, stemBotY, sz * 0.72, baseH, baseH * 0.45);
}

export class MenuScene extends Phaser.Scene {
  private save = new SaveManager();
  private greetingText!: Phaser.GameObjects.Text;

  constructor() { super('MenuScene'); }

  create(): void {
    const { width, height } = this.scale;
    const cx = width / 2, cy = height / 2;   // 270, 360

    this.add.rectangle(cx, cy, width, height, 0xede8e0);

    // ── 상단 바 ──────────────────────────────────────────────────
    this.greetingText = this.add.text(16, 18,
      `${this.save.loadName()}님 환영합니다!`, {
        fontSize: '14px', fontFamily: FONT, color: '#9b8e82', fontStyle: 'bold',
      });

    const nameBtn = this.add.text(width - 16, 18, '이름 바꾸기', {
      fontSize: '13px', fontFamily: FONT, color: '#9b8e82', fontStyle: 'bold',
      backgroundColor: '#ede0d4', padding: { x: 12, y: 6 },
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    nameBtn.on('pointerdown', () => {
      this.tweens.add({ targets: nameBtn, alpha: 0.7, duration: 60, yoyo: true });
      // 팝업이 열려 있는 동안 Phaser 입력 전체 차단
      this.input.enabled = false;
      openNameInput(
        this.save.loadName(),
        (n) => {
          this.input.enabled = true;
          this.save.saveName(n);
          this.greetingText.setText(`${n}님 환영합니다!`);
        },
        () => {
          this.input.enabled = true;
        }
      );
    });

    // ── 타이틀 카드 ──────────────────────────────────────────────
    const titleY = cy - 212;    // 148
    const titleH = 122;
    const tGfx = this.add.graphics();
    tGfx.fillStyle(0xf76c5e, 1);
    tGfx.fillRoundedRect(cx - 148, titleY, 296, titleH, 26);
    this.add.text(cx, titleY + titleH / 2, 'THREES!', {
      fontSize: '62px', fontFamily: FONT, color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5);

    // ── 합치기 규칙 패널 (가로 폭 축소) ─────────────────────────────
    const rulesY = titleY + titleH + 14;   // 284
    const rulesH = 120;
    this.drawRulesPanel(cx, rulesY, rulesH);

    // ── 플레이 ▶ + 트로피 🏆 나란히 ──────────────────────────────
    const btnsY = rulesY + rulesH + 24 + BTN_SQ / 2;  // 463
    const lCx = cx - BTN_SQ / 2 - BTN_GAP / 2;        // 225
    const rCx = cx + BTN_SQ / 2 + BTN_GAP / 2;        // 315

    this.makeSqBtn(lCx, btnsY, 0xf76c5e, 0xe04a2a, drawPlayIcon,
      () => this.scene.start('GameScene'));
    this.makeSqBtn(rCx, btnsY, 0x7a6e65, 0x5e5550, drawTrophyIcon,
      () => this.scene.start('RankingScene'));
  }

  // ── 합치기 규칙 패널 ─────────────────────────────────────────────
  private drawRulesPanel(cx: number, y: number, h: number): void {
    const PW = 300;
    const bg = this.add.graphics();
    bg.fillStyle(0xfaf6f0, 1);
    bg.fillRoundedRect(cx - PW / 2, y, PW, h, 16);

    this.add.text(cx, y + 16, '합치기 규칙', {
      fontSize: '12px', fontFamily: FONT, color: '#c4b0a2',
      fontStyle: 'bold', letterSpacing: 2,
    }).setOrigin(0.5);

    this.drawMergeRow(cx, y + 53, 1, 2, 3);
    this.drawMergeRow(cx, y + 96, 3, 3, 6);
  }

  private drawMergeRow(cx: number, cy: number, a: number, b: number, res: number): void {
    const SZ = 36, STEP = 56;  // 간격 축소
    [a, '+', b, '=', res].forEach((item, i) => {
      const x = cx + (i - 2) * STEP;
      if (typeof item === 'number') {
        this.drawMiniTile(x, cy, item, SZ);
      } else {
        this.add.text(x, cy, item as string, {
          fontSize: '18px', fontFamily: FONT, color: '#b0998a', fontStyle: 'bold',
        }).setOrigin(0.5).setDepth(1);
      }
    });
  }

  private drawMiniTile(cx: number, cy: number, value: number, sz: number): void {
    const col = getTileColor(value);
    const gfx = this.add.graphics();
    gfx.fillStyle(col, 1);
    gfx.fillRoundedRect(cx - sz / 2, cy - sz / 2, sz, sz, 7);
    gfx.lineStyle(2.5, darken(col, value), 1);
    gfx.strokeRoundedRect(cx - sz / 2, cy - sz / 2, sz, sz, 7);
    this.add.text(cx, cy, String(value), {
      fontSize: value >= 10 ? '14px' : '17px',
      fontFamily: FONT, color: getTileTextColor(value), fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(1);
  }

  // ── 정사각형 아이콘 버튼 (local-coord → 팝 트윈 가능) ────────────
  private makeSqBtn(
    cx: number, cy: number,
    bgCol: number, hoverCol: number,
    iconFn: (g: Phaser.GameObjects.Graphics, sz: number) => void,
    onClick: () => void
  ): void {
    const sz = BTN_SQ;

    const bg = this.add.graphics().setDepth(1);
    bg.setPosition(cx, cy);
    const drawBg = (c: number) => {
      bg.clear();
      bg.fillStyle(c, 1);
      bg.fillRoundedRect(-sz / 2, -sz / 2, sz, sz, 18);
    };
    drawBg(bgCol);

    const icon = this.add.graphics().setDepth(2);
    icon.setPosition(cx, cy);
    iconFn(icon, sz);

    const zone = this.add.zone(cx, cy, sz, sz).setDepth(3).setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => drawBg(hoverCol));
    zone.on('pointerout',  () => drawBg(bgCol));
    zone.on('pointerdown', () => {
      zone.disableInteractive();
      this.tweens.add({
        targets: [bg, icon],
        scaleX: 0.86, scaleY: 0.86,
        duration: 75, yoyo: true, ease: 'Sine.easeOut',
        onComplete: onClick,
      });
    });
  }
}
