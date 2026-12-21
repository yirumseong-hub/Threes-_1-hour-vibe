import Phaser from 'phaser';
import { ONE, TWO, valueColor, isLegendary, darken, lighten } from './Theme';

export const TEX_SCALE = 2;          // 텍스처는 2배 해상도로 굽는다
export const LIP = 8;                // 타일 아래 두께감 (논리 px)

export const CREAM = 0xfffaf0;
export const CREAM_LIP = 0xd8c8b4;

export function faceColor(v: number): number {
  if (v === 1) return ONE.face;
  if (v === 2) return TWO.face;
  if (isLegendary(v)) return darken(valueColor(v), 0.62);
  return CREAM;
}
export function lipColor(v: number): number {
  if (v === 1) return ONE.lip;
  if (v === 2) return TWO.lip;
  if (isLegendary(v)) return darken(valueColor(v), 0.8);
  return CREAM_LIP;
}
export function numberColor(v: number): string {
  if (v <= 2 || isLegendary(v)) return '#ffffff';
  return '#' + darken(valueColor(v), 0.08).toString(16).padStart(6, '0');
}
export function numberStroke(v: number): string {
  if (v === 1) return '#1f5fa8';
  if (v === 2) return '#a8203f';
  if (isLegendary(v)) return '#' + darken(valueColor(v), 0.5).toString(16).padStart(6, '0');
  return '#00000000';
}

/** 값별 타일 텍스처 키. 처음 요청 시 굽는다. */
export function tileTexture(scene: Phaser.Scene, v: number, size: number): string {
  const key = `tile-${v}-${size}`;
  if (scene.textures.exists(key)) return key;

  const S = size * TEX_SCALE;
  const L = LIP * TEX_SCALE * (size / 100);
  const R = 16 * TEX_SCALE * (size / 100);
  const pad = 4 * TEX_SCALE;
  const W = S + pad * 2, H = S + L + pad * 2;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);

  const face = faceColor(v);
  const lip = lipColor(v);
  const accent = valueColor(v);

  // 바닥 그림자
  g.fillStyle(0x000000, 0.35);
  g.fillRoundedRect(pad + 2, pad + L + 4, S - 4, S, R);
  // 두께(립)
  g.fillStyle(lip, 1);
  g.fillRoundedRect(pad, pad + L, S, S, R);
  // 윗면
  g.fillStyle(face, 1);
  g.fillRoundedRect(pad, pad, S, S, R);

  if (isLegendary(v)) {
    // 전설 타일: 진한 바탕 + 발광 테두리 + 내부 그라데이션 띠
    g.fillStyle(darken(accent, 0.45), 1);
    g.fillRoundedRect(pad + S * 0.08, pad + S * 0.08, S * 0.84, S * 0.84, R * 0.7);
    g.fillStyle(lighten(accent, 0.15), 0.22);
    g.fillRoundedRect(pad + S * 0.08, pad + S * 0.08, S * 0.84, S * 0.38, R * 0.7);
    g.lineStyle(5 * TEX_SCALE * (size / 100), lighten(accent, 0.25), 1);
    g.strokeRoundedRect(pad + 2, pad + 2, S - 4, S - 4, R);
    g.lineStyle(2 * TEX_SCALE * (size / 100), 0xffffff, 0.55);
    g.strokeRoundedRect(pad + S * 0.08, pad + S * 0.08, S * 0.84, S * 0.84, R * 0.7);
  } else {
    // 윗면 하이라이트
    g.fillStyle(0xffffff, v <= 2 ? 0.18 : 0.55);
    g.fillRoundedRect(pad + S * 0.06, pad + S * 0.05, S * 0.88, S * 0.34, { tl: R * 0.8, tr: R * 0.8, bl: R * 0.4, br: R * 0.4 });
    if (v >= 3) {
      // 값 색 액센트 바
      g.fillStyle(accent, 1);
      g.fillRoundedRect(pad + S * 0.3, pad + S * 0.82, S * 0.4, S * 0.07, S * 0.035);
    }
  }

  g.generateTexture(key, W, H);
  g.destroy();
  return key;
}

/** 텍스처 안에서 윗면 중심의 상대 위치 (setOrigin용) */
export function tileOrigin(size: number): [number, number] {
  const S = size * TEX_SCALE;
  const L = LIP * TEX_SCALE * (size / 100);
  const pad = 4 * TEX_SCALE;
  const H = S + L + pad * 2;
  return [0.5, (pad + S / 2) / H];
}

export function numberFontSize(v: number, size: number): number {
  const k = size / 100;
  if (v >= 10000) return 30 * k;
  if (v >= 1000) return 38 * k;
  if (v >= 100) return 46 * k;
  return 58 * k;
}
