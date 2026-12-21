import Phaser from 'phaser';
import { COLORS, FONT_UI, PX, darken, lighten, hex } from './Theme';

// ─────────────────────────────────────────────────────────────
//  픽셀 아트 생성기: 모든 UI 판/버튼/카드/파티클을 저해상도 캔버스에
//  직접 찍고, NEAREST 필터로 3배 확대해 쓴다 (1아트픽셀 = 논리 3px).
// ─────────────────────────────────────────────────────────────

/** 픽셀 모서리 둥글기 프로파일 (행마다 안쪽으로 들어가는 칸 수) */
const ROUND: Record<number, number[]> = {
  0: [], 1: [1], 2: [2, 1], 3: [3, 1, 1], 4: [4, 2, 1, 1], 5: [5, 3, 2, 1, 1], 6: [6, 4, 2, 2, 1, 1],
};
const inset = (r: number, dy: number) => (ROUND[r] ?? ROUND[6])[dy] ?? 0;

export class Painter {
  constructor(readonly ctx: CanvasRenderingContext2D, readonly w: number, readonly h: number) {}
  col(c: number, a = 1): void { this.ctx.fillStyle = a >= 1 ? hex(c) : `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`; }
  rect(x: number, y: number, w: number, h: number, c: number, a = 1): void {
    if (w <= 0 || h <= 0) return;
    this.col(c, a); this.ctx.fillRect(x, y, w, h);
  }
  px(x: number, y: number, c: number, a = 1): void { this.rect(x, y, 1, 1, c, a); }
  clear(x: number, y: number, w: number, h: number): void { this.ctx.clearRect(x, y, w, h); }
  /** 픽셀 둥근 사각형 채우기 */
  shape(x: number, y: number, w: number, h: number, r: number, c: number, a = 1): void {
    for (let dy = 0; dy < h; dy++) {
      const e = Math.min(dy, h - 1 - dy);
      const i = e < r ? inset(r, e) : 0;
      this.rect(x + i, y + dy, w - i * 2, 1, c, a);
    }
  }
  /** 픽셀 둥근 사각형 테두리(1칸) */
  outline(x: number, y: number, w: number, h: number, r: number, c: number, a = 1): void {
    for (let dy = 0; dy < h; dy++) {
      const e = Math.min(dy, h - 1 - dy);
      const i = e < r ? inset(r, e) : 0;
      if (dy === 0 || dy === h - 1) { this.rect(x + i, y + dy, w - i * 2, 1, c, a); continue; }
      const prevE = Math.min(dy - 1, h - dy);
      const nextE = Math.min(dy + 1, h - 2 - dy);
      const ip = prevE < r ? inset(r, prevE) : 0;
      const inx = nextE < r ? inset(r, nextE) : 0;
      const span = Math.max(1, Math.max(ip, inx) - i);
      this.rect(x + i, y + dy, Math.min(span, w), 1, c, a);
      this.rect(x + w - i - Math.min(span, w), y + dy, Math.min(span, w), 1, c, a);
    }
  }
  circle(cx: number, cy: number, r: number, c: number, a = 1): void {
    for (let y = -r; y <= r; y++) {
      const half = Math.floor(Math.sqrt(r * r - y * y) + 0.35);
      this.rect(cx - half, cy + y, half * 2 + 1, 1, c, a);
    }
  }
  /** 체커 디더 */
  dither(x: number, y: number, w: number, h: number, c: number, a = 1): void {
    for (let yy = 0; yy < h; yy++) for (let xx = (yy & 1); xx < w; xx += 2) this.px(x + xx, y + yy, c, a);
  }
}

/** 캔버스 텍스처를 한 번만 굽는다 */
export function pixTex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (p: Painter) => void): string {
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, w, h)!;
  const ctx = t.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(new Painter(ctx, w, h));
  t.refresh();
  t.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
}

/** 픽셀 텍스처 이미지 (논리 크기 = 아트 크기 × PX) */
export function pimg(scene: Phaser.Scene, x: number, y: number, key: string, ox = 0, oy = 0): Phaser.GameObjects.Image {
  return scene.add.image(x, y, key).setOrigin(ox, oy).setScale(PX);
}

export interface PanelStyle {
  r?: number;
  fill?: number;
  ink?: number;
  hi?: number | null;
  lo?: number | null;
  lip?: number;            // 아래 두께 (아트픽셀)
  lipColor?: number;
  trim?: number | null;    // 안쪽 장식선
  rivets?: number | null;  // 모서리 리벳
  shadow?: boolean;        // 아래 그림자
}

/** 장식 판넬 텍스처. w,h는 아트픽셀 */
export function panelTex(scene: Phaser.Scene, key: string, w: number, h: number, s: PanelStyle = {}): string {
  const r = s.r ?? 3, ink = s.ink ?? COLORS.ink, fill = s.fill ?? COLORS.panel;
  const lip = s.lip ?? 2, sh = s.shadow === false ? 0 : 2;
  return pixTex(scene, key, w, h + sh, p => {
    if (sh) p.shape(1, 2, w - 1, h, r, 0x000000, 0.45);
    p.shape(0, 0, w, h, r, ink);
    p.shape(1, 1, w - 2, h - 2, Math.max(0, r - 1), s.lipColor ?? darken(fill, 0.35));
    p.shape(1, 1, w - 2, h - 2 - lip, Math.max(0, r - 1), fill);
    if (s.hi !== null) {
      const hi = s.hi ?? lighten(fill, 0.22);
      p.rect(1 + Math.max(1, r - 1), 2, w - 2 - Math.max(1, r - 1) * 2, 1, hi);
      p.rect(2, 1 + Math.max(1, r - 1), 1, Math.max(0, h - 4 - lip - Math.max(1, r - 1) * 2), hi, 0.6);
    }
    if (s.lo !== null) p.rect(1 + r, h - 2 - lip, w - 2 - r * 2, 1, s.lo ?? darken(fill, 0.18));
    if (s.trim) p.outline(3, 3, w - 6, h - 6 - lip, Math.max(0, r - 2), s.trim);
    if (s.rivets) for (const [x, y] of [[3, 3], [w - 5, 3], [3, h - 5 - lip], [w - 5, h - 5 - lip]]) {
      p.rect(x, y, 2, 2, s.rivets); p.px(x, y, lighten(s.rivets, 0.6));
    }
  });
}

/** 판넬을 지정 논리 위치/크기에 놓는다 (크기는 PX 배수로 맞춤) */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, key: string, s: PanelStyle = {}): Phaser.GameObjects.Image {
  const aw = Math.round(w / PX), ah = Math.round(h / PX);
  return pimg(scene, x, y, panelTex(scene, `${key}-${aw}x${ah}`, aw, ah, s));
}

// ── 기본 파티클/소품 텍스처 ─────────────────────────────────────

export function makeBaseTextures(scene: Phaser.Scene): void {
  pixTex(scene, 'px-sq', 1, 1, p => p.px(0, 0, 0xffffff));
  pixTex(scene, 'px-star', 5, 5, p => { p.rect(2, 0, 1, 5, 0xffffff); p.rect(0, 2, 5, 1, 0xffffff); p.px(2, 2, 0xffffff); });
  pixTex(scene, 'px-spark', 7, 7, p => {
    p.rect(3, 0, 1, 7, 0xffffff); p.rect(0, 3, 7, 1, 0xffffff);
    p.px(2, 2, 0xffffff, 0.6); p.px(4, 4, 0xffffff, 0.6); p.px(2, 4, 0xffffff, 0.6); p.px(4, 2, 0xffffff, 0.6);
  });
  pixTex(scene, 'px-coin', 7, 7, p => {
    p.circle(3, 3, 3, COLORS.brassLo); p.circle(3, 3, 2, COLORS.brass);
    p.rect(3, 1, 1, 5, COLORS.brassLo); p.px(2, 1, 0xffffff); p.px(1, 2, 0xfff2a8);
  });
  pixTex(scene, 'px-heart', 7, 6, p => {
    const rows = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
    rows.forEach((r, y) => [...r].forEach((ch, x) => ch === 'X' && p.px(x, y, 0xffffff)));
  });
  // 전구: 켜짐/꺼짐
  // 하트 (꽉 찬 / 빈) 11×10, 천사 날개 12×9, 후광 11×4
  const HEART = ['.XX...XX.', 'XXXX.XXXX', 'XXXXXXXXX', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..', '...XXX...', '....X....'];
  const stamp = (p: Painter, rows: string[], ox: number, oy: number, c: number) =>
    rows.forEach((r, y) => [...r].forEach((ch, x) => ch === 'X' && p.px(ox + x, oy + y, c)));
  const outlined = (p: Painter, rows: string[], fill: number) => {
    for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) stamp(p, rows, dx, dy, COLORS.ink);
    stamp(p, rows, 1, 1, fill);
  };
  pixTex(scene, 'heart', 11, 10, p => { outlined(p, HEART, 0xff3355); p.px(3, 2, 0xffffff); p.px(2, 3, 0xffb3c0); p.rect(3, 7, 5, 1, 0xc4163a); });
  pixTex(scene, 'heart-empty', 11, 10, p => { outlined(p, HEART, 0x3a2140); p.px(3, 2, 0x5a3a60); });
  const WING = ['.......XXXX', '.....XXXXXX', '...XXXXXXXX', '.XXXXXXXXX.', 'XXXXXXXXX..', 'XXXXXXX....', '.XXXXX.....'];
  pixTex(scene, 'wing', 13, 9, p => {
    outlined(p, WING, 0xffffff);
    for (const [x, y, w] of [[6, 3, 4], [3, 4, 5], [2, 5, 4], [2, 6, 3]]) p.rect(x, y, w, 1, 0xcfe3ff);
  });
  pixTex(scene, 'halo', 11, 4, p => {
    p.rect(2, 0, 7, 1, COLORS.brass); p.rect(0, 1, 2, 2, COLORS.brass); p.rect(9, 1, 2, 2, COLORS.brass); p.rect(2, 3, 7, 1, COLORS.brass);
    p.rect(3, 0, 3, 1, 0xfff4b8);
  });

  // 7×7: 검은 테 + 몸통. 켜진 전구는 흰 몸통이라 틴트 색이 그대로 나온다
  pixTex(scene, 'bulb-on', 7, 7, p => {
    p.circle(3, 3, 3, COLORS.ink); p.circle(3, 3, 2, 0xffffff); p.px(2, 2, 0xffffff);
  });
  pixTex(scene, 'bulb-off', 7, 7, p => {
    p.circle(3, 3, 3, COLORS.ink); p.circle(3, 3, 2, 0x4a3214); p.px(2, 2, 0x7a5a2a);
  });
}

/** 카드 무늬 (♠♥♦♣) 5×5 픽셀 */
export const SUITS: string[][] = [
  ['..X..', '.XXX.', 'XXXXX', '..X..', '.XXX.'],   // ♠
  ['XX.XX', 'XXXXX', 'XXXXX', '.XXX.', '..X..'],   // ♥
  ['..X..', '.XXX.', 'XXXXX', '.XXX.', '..X..'],   // ♦
  ['.XXX.', '.XXX.', 'XXXXX', 'XX.XX', '..X..'],   // ♣
];
export function drawSuit(p: Painter, x: number, y: number, suit: number, c: number): void {
  SUITS[suit % 4].forEach((r, yy) => [...r].forEach((ch, xx) => ch === 'X' && p.px(x + xx, y + yy, c)));
}

// ── 텍스트 ────────────────────────────────────────────────────

export interface TxtOpts { size?: number; color?: string; stroke?: string; sw?: number; shadow?: boolean; font?: string; align?: string; ls?: number }
/** 픽셀 그림자 + 외곽선이 기본인 텍스트 */
export function txt(scene: Phaser.Scene, x: number, y: number, s: string, o: TxtOpts = {}): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, s, {
    fontFamily: o.font ?? FONT_UI, fontSize: `${o.size ?? 24}px`, color: o.color ?? COLORS.text,
    stroke: o.stroke ?? '#0d0a14', strokeThickness: o.sw ?? 0, align: o.align ?? 'center',
  });
  if (o.shadow !== false) t.setShadow(PX, PX, '#0d0a14', 0, true, true);
  if (o.ls) t.setLetterSpacing(o.ls);
  return t;
}

/**
 * 글자마다 통통 튀는 텍스트 (발라트로식). 컨테이너로 다룬다.
 */
export class BouncyText extends Phaser.GameObjects.Container {
  private letters: Phaser.GameObjects.Text[] = [];
  private t0 = Math.random() * 10;
  amp = 3;
  rot = 3;
  speed = 1;
  constructor(scene: Phaser.Scene, x: number, y: number, s: string, o: TxtOpts & { colors?: string[] } = {}) {
    super(scene, x, y);
    scene.add.existing(this);
    this.setText(s, o);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this);
    this.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.UPDATE, this.tick, this));
  }
  setText(s: string, o: TxtOpts & { colors?: string[] } = {}): this {
    this.removeAll(true);
    this.letters = [];
    const chars = [...s];
    const sw = o.sw ?? 0;
    // 글자마다 실제 폭을 재서 붙인다 (외곽선 두께만큼은 겹치게)
    const made = chars.map((ch, i) => txt(this.scene, 0, 0, ch === ' ' ? 'I' : ch, {
      ...o, color: o.colors ? o.colors[i % o.colors.length] : o.color,
    }).setOrigin(0.5));
    const widths = made.map(t => Math.max(4, t.width - sw * 0.55 - PX));
    const total = widths.reduce((a, b) => a + b, 0);
    let x = -total / 2;
    made.forEach((t, i) => {
      if (chars[i] === ' ') { t.setVisible(false); }
      t.x = x + widths[i] / 2;
      this.add(t);
      this.letters.push(t);
      x += widths[i];
    });
    return this;
  }
  private tick(_t: number, dt: number): void {
    if (!this.active) return;
    this.t0 += (dt / 1000) * this.speed;
    this.letters.forEach((l, i) => {
      l.y = Math.sin(this.t0 * 4 + i * 0.7) * this.amp;
      l.angle = Math.sin(this.t0 * 3 + i * 1.3) * this.rot;
    });
  }
}

// ── 버튼 ──────────────────────────────────────────────────────

/** 버튼에 마우스를 올렸을 때 나는 소리 (장면이 Sfx를 만들 때 등록) */
export const ButtonSound: { hover: (() => void) | null; ui: ((kind: 'open' | 'confirm' | 'error' | 'type') => void) | null } = { hover: null, ui: null };

/** 공통 버튼 동작: 호버 흔들림, 누르면 찌그러짐 */
export function wireButton(scene: Phaser.Scene, c: Phaser.GameObjects.Container, w: number, h: number, onTap: () => void, sfx?: () => void): void {
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  const baseScale = c.scale;
  c.on('pointerover', () => {
    ButtonSound.hover?.();
    scene.tweens.killTweensOf(c);
    scene.tweens.add({ targets: c, scale: baseScale * 1.07, angle: Phaser.Math.Between(-3, 3), duration: 140, ease: 'Back.Out' });
  });
  c.on('pointerout', () => {
    scene.tweens.killTweensOf(c);
    scene.tweens.add({ targets: c, scale: baseScale, angle: 0, duration: 160, ease: 'Quad.Out' });
  });
  c.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, e?: Phaser.Types.Input.EventData) => {
    e?.stopPropagation();
    sfx?.();
    scene.tweens.killTweensOf(c);
    c.setScale(baseScale * 0.86, baseScale * 0.94);
    scene.tweens.add({ targets: c, scaleX: baseScale, scaleY: baseScale, duration: 220, ease: 'Elastic.Out', easeParams: [1.2, 0.5] });
    scene.time.delayedCall(90, onTap);
  });
}

/** 카지노 칩 텍스처 (반지름 r 아트픽셀) */
export function chipTex(scene: Phaser.Scene, r: number, base: number, stripe = 0xffffff): string {
  const d = r * 2 + 1;
  return pixTex(scene, `chip-${r}-${base}-${stripe}`, d, d + 3, p => {
    p.circle(r, r + 3, r, 0x000000, 0.45);            // 그림자
    p.circle(r, r + 2, r, COLORS.ink);                 // 두께 외곽
    p.circle(r, r + 2, r - 1, darken(base, 0.4));      // 두께
    p.circle(r, r, r, COLORS.ink);
    p.circle(r, r, r - 1, base);
    // 테두리 줄무늬 8개
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const cx = Math.round(r + Math.cos(a) * (r - 2.5)), cy = Math.round(r + Math.sin(a) * (r - 2.5));
      p.rect(cx - 1, cy - 1, 2, 2, stripe);
    }
    // 안쪽 원 + 점선 링
    p.circle(r, r, r - 5, darken(base, 0.18));
    p.circle(r, r, r - 6, base);
    for (let k = 0; k < 24; k += 2) {
      const a = (k / 24) * Math.PI * 2;
      p.px(Math.round(r + Math.cos(a) * (r - 5)), Math.round(r + Math.sin(a) * (r - 5)), stripe, 0.85);
    }
    // 하이라이트
    p.rect(r - Math.floor(r / 2), 2, Math.floor(r / 2), 1, lighten(base, 0.5));
  });
}

/** 칩 모양 버튼 */
export function chipButton(scene: Phaser.Scene, x: number, y: number, r: number, base: number, label: string, onTap: () => void,
  o: { size?: number; stripe?: number; color?: string; sfx?: () => void; spin?: boolean } = {}): Phaser.GameObjects.Container {
  const img = pimg(scene, 0, 0, chipTex(scene, r, base, o.stripe ?? 0xffffff), 0.5, (r + 0.5) / (r * 2 + 4));
  const t = txt(scene, 0, -2, label, { size: o.size ?? 24, color: o.color ?? '#ffffff', stroke: '#0d0a14', sw: 6 }).setOrigin(0.5);
  const c = scene.add.container(x, y, [img, t]);
  const d = (r * 2 + 1) * PX;
  wireButton(scene, c, d, d, onTap, o.sfx);
  if (o.spin !== false) scene.tweens.add({ targets: img, angle: { from: -4, to: 4 }, duration: 1600 + Math.random() * 600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  return c;
}

/** 티켓 모양 텍스처: 양옆 반원 홈 + 절취선 */
export function ticketTex(scene: Phaser.Scene, w: number, h: number, fill: number): string {
  return pixTex(scene, `ticket-${w}x${h}-${fill}`, w, h + 2, p => {
    p.shape(1, 2, w - 1, h, 2, 0x000000, 0.45);
    p.shape(0, 0, w, h, 2, COLORS.ink);
    p.shape(1, 1, w - 2, h - 2, 1, darken(fill, 0.3));
    p.shape(1, 1, w - 2, h - 4, 1, fill);
    p.rect(3, 2, w - 6, 1, lighten(fill, 0.45));
    const nr = Math.max(2, Math.floor(h / 5));
    const cy = Math.floor(h / 2) - 1;
    // 홈: 바탕을 지우고 외곽선을 다시 그린다
    for (const cx of [0, w - 1]) {
      for (let y = -nr; y <= nr; y++) {
        const half = Math.floor(Math.sqrt(nr * nr - y * y) + 0.35);
        p.clear(cx - half, cy + y, half * 2 + 1, 1);
        p.px(cx - half - 1, cy + y, COLORS.ink); p.px(cx + half + 1, cy + y, COLORS.ink);
      }
      p.rect(cx - 1, cy - nr - 1, 3, 1, COLORS.ink); p.rect(cx - 1, cy + nr + 1, 3, 1, COLORS.ink);
    }
    // 절취선
    for (let y = 3; y < h - 4; y += 2) p.px(nr + 4, y, darken(fill, 0.35));
    for (let y = 3; y < h - 4; y += 2) p.px(w - nr - 5, y, darken(fill, 0.35));
  });
}

export function ticketButton(scene: Phaser.Scene, x: number, y: number, w: number, h: number, fill: number, label: string, onTap: () => void,
  o: { size?: number; color?: string; sfx?: () => void } = {}): Phaser.GameObjects.Container {
  const aw = Math.round(w / PX), ah = Math.round(h / PX);
  const img = pimg(scene, 0, 0, ticketTex(scene, aw, ah, fill), 0.5, 0.5 - 1 / (ah + 2));
  const t = txt(scene, 0, -PX, label, { size: o.size ?? 24, color: o.color ?? '#3a1d05', shadow: false }).setOrigin(0.5);
  const c = scene.add.container(x, y, [img, t]);
  wireButton(scene, c, aw * PX, ah * PX, onTap, o.sfx);
  return c;
}

/** 작은 키캡 버튼 (아이콘용) */
export function keyButton(scene: Phaser.Scene, x: number, y: number, size: number, label: string, onTap: () => void,
  o: { fill?: number; size?: number; color?: string; sfx?: () => void; w?: number } = {}): { c: Phaser.GameObjects.Container; t: Phaser.GameObjects.Text } {
  const w = o.w ?? size;
  const aw = Math.round(w / PX), ah = Math.round(size / PX);
  const img = pimg(scene, 0, 0, panelTex(scene, `key-${aw}x${ah}-${o.fill ?? COLORS.panel}`, aw, ah, { r: 2, fill: o.fill ?? COLORS.panel, lip: 3 }), 0.5, 0.5);
  const t = txt(scene, 0, -PX * 2, label, { size: o.size ?? 24, color: o.color ?? COLORS.text }).setOrigin(0.5);
  const c = scene.add.container(x, y, [img, t]);
  wireButton(scene, c, aw * PX, ah * PX, onTap, o.sfx);
  return { c, t };
}
