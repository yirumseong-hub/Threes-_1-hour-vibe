// 공통 테마: "CRT 픽셀 카지노". 색, 폰트, 티어. 모든 장면이 공유한다.

/** Galmuri는 12px 격자 폰트: 12의 배수 크기에서 가장 선명하다 */
export const FONT_UI = "'Galmuri11', 'Apple SD Gothic Neo', 'Malgun Gothic', monospace";
export const FONT_NUM = FONT_UI;
export const FONT_CONDENSED = "'Galmuri11C', 'Galmuri11', monospace";
export const FONT_MONO = "'GalmuriMono', 'Galmuri11', monospace";

/** 기본 해상도 (논리 좌표). 실제 캔버스는 RENDER_SCALE 배 */
export const VIEW_W = 540;
export const VIEW_H = 720;
export const RENDER_SCALE = 2;
/** 픽셀 아트 1칸 = 논리 3px */
export const PX = 3;

export const COLORS = {
  ink: 0x0d0a14,          // 외곽선
  panel: 0x231b35,
  panelHi: 0x3d3160,
  panelLo: 0x171126,
  felt: 0x0f3b3a,         // 카지노 펠트
  feltHi: 0x1b5a55,
  brass: 0xffc93c,        // 황동 장식
  brassLo: 0xc98a12,
  red: 0xe8344e,
  redLo: 0xa3162f,
  teal: 0x1fb7a6,
  blue: 0x3a8dff,
  cream: 0xfff3d6,
  text: '#fff8ec',
  textDim: '#b9a9d8',
  goldHex: '#ffc93c',
  redHex: '#ff5a6e',
  tealHex: '#3fe0c9',
  accent: 0xe8344e,
  accentHex: '#ff5a6e',
  gold: 0xffc93c,
};

export const ONE = { face: 0x3a8dff, lip: 0x1f4fb3, text: '#ffffff' };
export const TWO = { face: 0xff4d6d, lip: 0xb21e45, text: '#ffffff' };

const VALUE_COLOR: Record<number, number> = {
  3: 0xff5a3c,
  6: 0xff9f1c,
  12: 0xe6b800,
  24: 0x6fcf2c,
  48: 0x14c49a,
  96: 0x1fa3ff,
  192: 0x6b5cff,
  384: 0xb04cff,
  768: 0xff3fb4,
  1536: 0xffb000,
  3072: 0xff3355,
  6144: 0x00e5ff,
  12288: 0xffffff,
};

export const JOKER = -1;
export function valueColor(v: number): number {
  if (v === JOKER) return 0xff3fb4;
  if (v === 1) return ONE.face;
  if (v === 2) return TWO.face;
  // 12288 넘는 카드도 색이 계속 바뀐다 (무지개 순환)
  return VALUE_COLOR[v] ?? hsv((Math.log2(Math.max(1, v / 3)) * 0.13) % 1, 0.65, 1);
}

/** LED 표시창용 점수: 8자리까지는 그대로, 넘으면 1.23B / 456.7M 식으로 줄인다 */
export function fmtScore(n: number): string {
  if (n < 1e8) return String(Math.round(n));
  const units: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M']];
  for (const [u, sfx] of units) if (n >= u) return `${(n / u).toFixed(n / u >= 100 ? 0 : n / u >= 10 ? 1 : 2)}${sfx}`;
  return String(Math.round(n));
}

/** 카드에 찍히는 글자 */
export function tileLabel(v: number): string { return v === JOKER ? '★' : String(v); }

export function hex(c: number): string {
  return '#' + c.toString(16).padStart(6, '0');
}

export type Tier = 0 | 1 | 2 | 3 | 4 | 5;
/**
 * 연출 티어 (밸런스 시뮬: 캐주얼도 86%가 96에 도달)
 *  T0: 3     T1: 6     T2: 12     T3: 24
 *  T4: 48–96   뇌절 입문 (거의 모든 판에서 본다)
 *  T5: 192+    풀 뇌절 (캐주얼 3명 중 1명)
 */
export function tierOf(v: number): Tier {
  if (v >= 192) return 5;
  if (v >= 48) return 4;
  if (v >= 24) return 3;
  if (v >= 12) return 2;
  if (v >= 6) return 1;
  return 0;
}

/** 금박 테두리 카드 */
export function isFoil(v: number): boolean { return v >= 48; }
/** 홀로그램(어두운 바탕 + 무지개 발광) 카드 */
export function isLegendary(v: number): boolean { return v >= 192; }

/** 다음 연출 단계가 열리는 타일 값 */
export const TIER_GATES = [6, 12, 24, 48, 192];

export function lighten(c: number, f: number): number {
  const r = (c >> 16) & 0xff, g = (c >> 8) & 0xff, b = c & 0xff;
  const L = (x: number) => Math.min(255, Math.round(x + (255 - x) * f));
  return (L(r) << 16) | (L(g) << 8) | L(b);
}
export function darken(c: number, f: number): number {
  const r = (c >> 16) & 0xff, g = (c >> 8) & 0xff, b = c & 0xff;
  const D = (x: number) => Math.max(0, Math.round(x * (1 - f)));
  return (D(r) << 16) | (D(g) << 8) | D(b);
}
export function hsv(h: number, s = 1, v = 1): number {
  const f = (n: number) => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return (Math.round(f(5) * 255) << 16) | (Math.round(f(3) * 255) << 8) | Math.round(f(1) * 255);
}
