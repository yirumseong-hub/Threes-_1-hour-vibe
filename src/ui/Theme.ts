// 공통 테마: 색, 폰트, 티어 정의. 모든 장면이 이 값을 공유한다.

export const FONT_NUM = "'Lilita One', 'Jua', 'Arial Black', sans-serif";
export const FONT_UI = "'Jua', 'Lilita One', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";

/** 기본 해상도 (논리 좌표). 실제 캔버스는 RENDER_SCALE 배 */
export const VIEW_W = 540;
export const VIEW_H = 720;
export const RENDER_SCALE = 2;

export const COLORS = {
  bgTop: 0x1a1033,
  bgBottom: 0x0b0718,
  panel: 0x241a45,
  panelEdge: 0x3a2d68,
  cell: 0x1a1236,
  cellEdge: 0x2c2152,
  text: '#f4efff',
  textDim: '#9d8fcf',
  accent: 0xff5e8a,
  accentHex: '#ff5e8a',
  gold: 0xffd166,
  goldHex: '#ffd166',
  cyan: 0x4cc9f0,
};

/** 1, 2는 원작처럼 색 타일. 3 이상은 크림 타일 + 값별 숫자색, 384부터 '전설' 스킨 */
export const ONE = { face: 0x4cb8ff, lip: 0x2a7fd4, text: '#ffffff' };
export const TWO = { face: 0xff5c7a, lip: 0xd13358, text: '#ffffff' };

const VALUE_COLOR: Record<number, number> = {
  3: 0xff6b57,
  6: 0xff9f1c,
  12: 0xf5c400,
  24: 0x7ccf2e,
  48: 0x1fbf8f,
  96: 0x2fa8e8,
  192: 0x5b6cff,
  384: 0x9b5cff,
  768: 0xe04cd8,
  1536: 0xffb703,
  3072: 0xff4d6d,
  6144: 0x00e5ff,
  12288: 0xffffff,
};

export function valueColor(v: number): number {
  if (v === 1) return ONE.face;
  if (v === 2) return TWO.face;
  return VALUE_COLOR[v] ?? 0xffffff;
}

export function hex(c: number): string {
  return '#' + c.toString(16).padStart(6, '0');
}

export type Tier = 0 | 1 | 2 | 3 | 4 | 5;
/**
 * 연출 티어 (밸런스 시뮬 기준)
 *  T0: 3          모든 판
 *  T1: 6–12
 *  T2: 24–48
 *  T3: 96–192     캐주얼 플레이어가 주로 끝나는 구간
 *  T4: 192–384    뇌절 입문 (캐주얼 3명 중 1명 도달)
 *  T5: 768+       풀 뇌절 (숙련자 절반 도달)
 */
export function tierOf(v: number): Tier {
  if (v >= 768) return 5;
  if (v >= 192) return 4;
  if (v >= 48) return 3;
  if (v >= 12) return 2;
  if (v >= 6) return 1;
  return 0;
}

export function isLegendary(v: number): boolean { return v >= 192; }

/** 다음 연출 단계가 열리는 타일 값 */
export const TIER_GATES = [6, 12, 48, 192, 768];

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
