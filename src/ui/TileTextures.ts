import Phaser from 'phaser';
import { ONE, TWO, COLORS, PX, FONT_UI, FONT_CONDENSED, JOKER, valueColor, isLegendary, isFoil, darken, lighten, hex, hsv } from './Theme';
import { pixTex, drawSuit, Painter } from './Pixel';

/** 카드 텍스처는 아트픽셀로 굽고 PX배 확대해서 쓴다 */
export const TEX_SCALE = 1 / PX;   // 이미지에 곱할 값의 역수 (setScale(1/TEX_SCALE) = PX)
export const LIP = 3;              // 카드 두께 (아트픽셀)

export const CREAM = COLORS.cream;
export const CREAM_LIP = 0xd9b98a;

const SUIT_OF: Record<number, number> = {};
[3, 6, 12, 24, 48, 96, 192, 384, 768, 1536, 3072, 6144, 12288].forEach((v, i) => { SUIT_OF[v] = i % 4; });

export function faceColor(v: number): number {
  if (v === JOKER) return 0x241040;
  if (v === 1) return ONE.face;
  if (v === 2) return TWO.face;
  if (isLegendary(v)) return darken(valueColor(v), 0.62);
  return CREAM;
}
export function lipColor(v: number): number {
  if (v === JOKER) return 0x12061f;
  if (v === 1) return ONE.lip;
  if (v === 2) return TWO.lip;
  if (isLegendary(v)) return darken(valueColor(v), 0.82);
  return CREAM_LIP;
}
export function numberColor(v: number): string {
  if (v === JOKER) return '#ffc93c';
  if (v <= 2 || isLegendary(v)) return '#ffffff';
  return hex(darken(valueColor(v), 0.05));
}
export function numberStroke(v: number): string {
  if (v === 1) return hex(darken(ONE.lip, 0.4));
  if (v === 2) return hex(darken(TWO.lip, 0.4));
  return '#0d0a14';
}
export function numberFont(v: number): string { return v >= 1000 ? FONT_CONDENSED : FONT_UI; }

/** 값별 카드 텍스처. size는 논리 px (PX 배수) */
export function tileTexture(scene: Phaser.Scene, v: number, size: number): string {
  const a = Math.round(size / PX);
  const key = `card-${v}-${a}`;
  return pixTex(scene, key, a, a + LIP + 2, p => drawCard(p, v, a));
}

function drawCard(p: Painter, v: number, a: number): void {
  const r = a >= 20 ? 3 : 2;
  const face = faceColor(v), lip = lipColor(v), acc = valueColor(v);
  const H = a + LIP;
  // 그림자, 외곽선, 두께, 윗면
  p.shape(1, 2, a - 1, H, r, 0x000000, 0.5);
  p.shape(0, 0, a, H, r, COLORS.ink);
  p.shape(1, 1, a - 2, H - 2, r - 1, lip);
  p.shape(1, 1, a - 2, a - 2, r - 1, face);
  // 아래쪽 면 음영 + 위쪽 하이라이트
  p.rect(2, a - 2, a - 4, 1, darken(face, 0.12));
  p.rect(r, 2, a - r * 2, 1, lighten(face, 0.55));
  p.rect(2, r, 1, a - r * 2 - 2, lighten(face, 0.3));

  const big = a >= 20;
  if (v === JOKER) {
    // 조커: 무지개 테두리 + 금 별 무늬
    for (let i = 0; i < (a - 4) * 4; i++) {
      const k = i / ((a - 4) * 4);
      const side = Math.floor(k * 4), t = (k * 4) % 1, L = a - 5;
      const x = side === 0 ? 2 + t * L : side === 1 ? 2 + L : side === 2 ? 2 + L - t * L : 2;
      const y = side === 0 ? 2 : side === 1 ? 2 + t * L : side === 2 ? 2 + L : 2 + L - t * L;
      p.px(Math.round(x), Math.round(y), hsv(k, 0.7, 1));
    }
    if (big) {
      p.dither(4, 4, a - 8, a - 8, 0x3a1a63);
      for (const [x, y] of [[5, 5], [a - 8, 5], [5, a - 8], [a - 8, a - 8]]) {
        p.px(x + 1, y, COLORS.brass); p.px(x, y + 1, COLORS.brass); p.px(x + 1, y + 1, 0xffffff); p.px(x + 2, y + 1, COLORS.brass); p.px(x + 1, y + 2, COLORS.brass);
      }
    }
    return;
  }
  if (v === 1 || v === 2) {
    // 칩 무늬: 모서리 다이아 + 안쪽 점선 테
    const ink = lighten(face, 0.45);
    if (big) {
      for (let x = 5; x < a - 5; x += 3) { p.px(x, 4, ink, 0.7); p.px(x, a - 6, ink, 0.7); }
      for (let y = 7; y < a - 7; y += 3) { p.px(4, y, ink, 0.7); p.px(a - 5, y, ink, 0.7); }
    }
    return;
  }

  if (isLegendary(v)) {
    // 홀로: 체커 디더 + 금 테두리 2줄
    p.dither(3, 3, a - 6, a - 6, lighten(face, 0.18));
    p.outline(2, 2, a - 4, a - 4, 2, COLORS.brass);
    p.outline(4, 4, a - 8, a - 8, 1, lighten(acc, 0.3));
  } else if (isFoil(v)) {
    // 금박: 금 테두리 + 안쪽 값색 테
    p.outline(2, 2, a - 4, a - 4, 2, COLORS.brass);
    p.outline(3, 3, a - 6, a - 6, 1, COLORS.brassLo);
    p.outline(5, 5, a - 10, a - 10, 1, lighten(acc, 0.55));
  } else if (big) {
    // 일반 카드: 값색 얇은 테
    p.outline(3, 3, a - 6, a - 6, 1, lighten(acc, 0.6));
  }
  if (big) {
    const pip = isLegendary(v) ? COLORS.brass : acc;
    drawSuit(p, 4, 4, SUIT_OF[v] ?? 0, pip);
    drawSuit(p, a - 9, a - 9, SUIT_OF[v] ?? 0, pip);
  }
}

/** 텍스처 안에서 윗면 중심의 상대 위치 (setOrigin용) */
export function tileOrigin(size: number): [number, number] {
  const a = Math.round(size / PX);
  return [0.5, (a / 2) / (a + LIP + 2)];
}

export function numberFontSize(v: number, size: number): number {
  const k = size / 99;
  const s = v >= 10000 ? 24 : v >= 1000 ? 36 : v >= 100 ? 36 : 48;
  return Math.max(12, Math.round((s * k) / 12) * 12);
}
