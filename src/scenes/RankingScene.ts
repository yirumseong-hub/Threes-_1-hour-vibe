import Phaser from 'phaser';
import { RankManager } from '../utils/RankManager';
import { SaveManager } from '../utils/SaveManager';
import { setupCamera } from '../ui/Camera';
import { Background } from '../fx/Background';
import { Marquee } from '../fx/Marquee';
import { FxDirector } from '../fx/FxDirector';
import { Sfx } from '../fx/Sfx';
import { COLORS, FONT_MONO, PX, VIEW_W } from '../ui/Theme';
import { panel, txt, BouncyText, keyButton, pixTex, pimg, chipTex } from '../ui/Pixel';

const INK = '#3b2a1c';
const INK_DIM = '#9c8466';
const PAPER = 0xfff6e2;
const COLS = 28;            // 영수증 한 줄 글자 칸 수 (모노 24px = 12px/칸)

/** 화면 폭 기준 글자 칸 수 (한글 등 전각 = 2칸) */
function cells(s: string): number {
  let n = 0;
  for (const ch of s) n += /[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7a3\uff00-\uffef]/.test(ch) ? 2 : 1;
  return n;
}
function clip(s: string, max: number): string {
  let out = '', n = 0;
  for (const ch of s) {
    const w = cells(ch);
    if (n + w > max) return out.slice(0, -1) + '…';
    out += ch; n += w;
  }
  return out;
}

export class RankingScene extends Phaser.Scene {
  private sfx!: Sfx;
  private fx!: FxDirector;
  constructor() { super('RankingScene'); }

  create(): void {
    setupCamera(this);
    new Background(this, 'rank');
    this.sfx = new Sfx(this);
    this.fx = new FxDirector(this, this.sfx, { left: 0, top: 0, size: VIEW_W, cellX: c => c, cellY: r => r });
    const cx = VIEW_W / 2;

    keyButton(this, 33, 30, 42, '←', () => this.scene.start('MenuScene'), { sfx: () => this.sfx.play('click', { volume: 0.5 }) }).c.setDepth(40);

    // ── 간판 ──
    panel(this, 81, 12, 378, 96, 'rank-sign', { fill: 0x0f3b2a, trim: COLORS.brass, rivets: COLORS.brass, lip: 3, r: 4 }).setDepth(10);
    new Marquee(this, 93, 24, 354, 66, 30, 12, { mode: 'alt' });
    const title = new BouncyText(this, cx, 52, 'HIGH ROLLERS', { size: 36, stroke: '#0d0a14', sw: 8, colors: ['#ffc93c', '#fff8ec'] });
    title.setDepth(14); title.amp = 3;
    txt(this, cx, 80, '명예의 전당', { size: 12, color: COLORS.tealHex }).setOrigin(0.5).setDepth(14);

    // ── 영수증 ──
    const top = RankManager.getTop(10);
    const me = new SaveManager().loadName();
    const lines: { s: string; color?: string; chip?: number; size?: number; me?: boolean }[] = [];
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    lines.push({ s: '★ THREES CASINO ★', size: 24 });
    lines.push({ s: `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}  ${pad(now.getHours())}:${pad(now.getMinutes())}`, color: INK_DIM });
    lines.push({ s: '-'.repeat(COLS), color: INK_DIM });
    if (top.length === 0) {
      lines.push({ s: '아직 기록이 없어요' });
      lines.push({ s: '첫 영수증을 뽑아 보세요!', color: INK_DIM });
    } else {
      const chips = [COLORS.brass, 0xc8d0dc, 0xd2854a];
      top.forEach((e, i) => {
        const rank = pad(i + 1);
        const score = e.score.toLocaleString('en-US');
        const name = clip(e.name, COLS - 6 - score.length);
        const dots = '.'.repeat(Math.max(1, COLS - 4 - cells(name) - score.length));
        lines.push({
          s: `${rank}  ${name}${dots}${score}`.slice(0, 64),
          color: i === 0 ? '#b8860b' : i < 3 ? INK : INK,
          chip: i < 3 ? chips[i] : undefined,
          me: e.name === me,
        });
      });
    }
    lines.push({ s: '-'.repeat(COLS), color: INK_DIM });
    lines.push({ s: `ENTRIES ${String(top.length).padStart(2, ' ')}      PAYOUT ★★★`, color: INK_DIM });
    lines.push({ s: '__barcode__' });
    lines.push({ s: 'THANK YOU FOR PLAYING ♥', color: INK_DIM });

    const LINE_H = 30;
    const paperW = 128;                                   // 아트픽셀 = 384 논리
    const paperH = Math.round((lines.length * LINE_H + 42) / PX);
    const paperKey = pixTex(this, `receipt-${paperH}`, paperW, paperH + 3, p => {
      p.rect(0, 0, paperW, paperH, PAPER);
      p.dither(0, 0, paperW, paperH, 0xf2e4c4, 0.5);
      p.rect(0, 0, 1, paperH, 0xe6d3ad); p.rect(paperW - 1, 0, 1, paperH, 0xe6d3ad);
      // 톱니 모양 아래 끝
      for (let x = 0; x < paperW; x++) {
        const d = Math.abs((x % 6) - 3);
        p.clear(x, paperH - 3 + d, 1, 4);
        p.px(x, paperH - 3 + d - 1, 0xe6d3ad);
      }
    });
    const paperX = cx - (paperW * PX) / 2;
    const slotY = 132;
    const paper = this.add.container(paperX, slotY).setDepth(20);
    paper.add(pimg(this, 0, 0, paperKey));
    lines.forEach((l, i) => {
      const y = 30 + i * LINE_H;
      if (l.s === '__barcode__') {
        const bars = pixTex(this, 'barcode', 90, 8, p => {
          let seed = (top[0]?.score ?? 1234) % 9973 + 7;
          for (let x = 0; x < 90; x++) {
            seed = (seed * 16807) % 2147483647;
            if (seed % 3) p.rect(x, 0, 1, 8, 0x2a1d12);
          }
        });
        paper.add(pimg(this, paperW * PX / 2, y, bars, 0.5, 0.5));
        return;
      }
      const t = txt(this, l.chip !== undefined ? 48 : paperW * PX / 2, y, l.s, {
        font: FONT_MONO, size: l.size ?? 24, color: l.color ?? INK, shadow: false,
      }).setOrigin(l.chip !== undefined || /^\d\d /.test(l.s) ? 0 : 0.5, 0.5);
      if (/^\d\d /.test(l.s) && l.chip === undefined) t.setX(48);
      paper.add(t);
      if (l.chip !== undefined) paper.add(pimg(this, 27, y, chipTex(this, 4, l.chip, 0xffffff), 0.5, 4.5 / 12));
      if (l.me) {
        const mark = txt(this, paperW * PX + 8, y, '◀ 나', { size: 12, color: COLORS.redHex, stroke: '#0d0a14', sw: 4 }).setOrigin(0, 0.5);
        paper.add(mark);
        this.tweens.add({ targets: mark, x: mark.x - 6, duration: 300, yoyo: true, repeat: -1 });
      }
    });

    // 프린터 본체 (영수증 위를 덮는다)
    panel(this, 48, slotY - 24, 444, 48, 'printer', { fill: 0x2a2a35, trim: null, lip: 3, r: 2 }).setDepth(30);
    pimg(this, 66, slotY - 3, pixTex(this, 'slot', 136, 3, p => { p.rect(0, 0, 136, 3, COLORS.ink); p.rect(0, 2, 136, 1, 0x000000); })).setDepth(31);
    const led = this.add.image(462, slotY - 10, 'px-sq').setScale(PX * 2).setTint(0x3fe066).setDepth(31);
    this.tweens.add({ targets: led, alpha: 0.3, duration: 220, yoyo: true, repeat: -1 });

    // 인쇄: 한 줄씩 드르륵 밀려 나온다
    const fullH = paperH * PX;
    paper.y = slotY - fullH;
    const maskG = this.make.graphics({}, false);
    maskG.fillRect(-40, slotY, VIEW_W + 80, 800);
    paper.setMask(maskG.createGeometryMask());
    let shown = 0;
    const feed = () => {
      shown++;
      const target = slotY - fullH + Math.min(fullH, 18 + shown * LINE_H);
      this.tweens.add({ targets: paper, y: target, duration: 70, ease: 'Stepped', easeParams: [3] });
      this.sfx.blip(220 + (shown % 2) * 60, 0.04, 0.05);
      if (shown * LINE_H + 18 < fullH) this.time.delayedCall(95, feed);
      else {
        this.tweens.add({ targets: paper, y: slotY + 6, duration: 300, ease: 'Back.Out' });
        this.sfx.play('record', { volume: 0.4 });
        if (top.length) { this.fx.coinRain(30); this.sfx.coins(8); }
      }
    };
    this.time.delayedCall(350, feed);
  }
}
