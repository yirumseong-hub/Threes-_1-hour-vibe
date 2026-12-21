import Phaser from 'phaser';
import { Grid, Tile, Direction, MoveInfo, SpawnInfo } from '../systems/Board';
import { COLORS, FONT_NUM, isLegendary, valueColor, lighten } from './Theme';
import {
  tileTexture, tileOrigin, numberColor, numberStroke, numberFontSize,
  faceColor, TEX_SCALE,
} from './TileTextures';

export const TILE_SIZE = 100;
export const GAP = 10;
export const BOARD_SIZE = 4 * TILE_SIZE + 5 * GAP;
const BOARD_R = 26;
export const MOVE_MS = 105;
export const SPAWN_MS = 120;

/** 기존 장면(메뉴·결과)이 쓰는 색 API 유지 */
export function getTileColor(v: number): number { return faceColor(v); }
export function getTileTextColor(v: number): string { return numberColor(v); }

export interface TileSprite {
  container: Phaser.GameObjects.Container;
  img: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  value: number;
  row: number;
  col: number;
}

const isWebGL = (s: Phaser.Scene) => s.game.renderer.type === Phaser.WEBGL;

export class BoardRenderer {
  readonly scene: Phaser.Scene;
  readonly ox: number;
  readonly oy: number;
  /** 보드 전체(배경+타일) 컨테이너: 밀기 반동·흔들기에 사용 */
  readonly root: Phaser.GameObjects.Container;
  private tileLayer: Phaser.GameObjects.Container;
  private sprites: Map<string, TileSprite> = new Map();

  constructor(scene: Phaser.Scene, ox: number, oy: number) {
    this.scene = scene;
    this.ox = ox;
    this.oy = oy;
    this.root = scene.add.container(0, 0).setDepth(10);
    this.tileLayer = scene.add.container(0, 0);
  }

  tileX(c: number): number { return this.ox + GAP + c * (TILE_SIZE + GAP) + TILE_SIZE / 2; }
  tileY(r: number): number { return this.oy + GAP + r * (TILE_SIZE + GAP) + TILE_SIZE / 2; }
  get centerX(): number { return this.ox + BOARD_SIZE / 2; }
  get centerY(): number { return this.oy + BOARD_SIZE / 2; }

  getSprite(id: string): TileSprite | undefined { return this.sprites.get(id); }
  allSprites(): IterableIterator<TileSprite> { return this.sprites.values(); }

  drawBackground(): void {
    const g = this.scene.add.graphics();
    const { ox, oy } = this;
    // 바깥 그림자 + 두께
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(ox - 6, oy + 4, BOARD_SIZE + 12, BOARD_SIZE + 16, BOARD_R + 4);
    g.fillStyle(COLORS.panelEdge, 1);
    g.fillRoundedRect(ox - 8, oy - 8, BOARD_SIZE + 16, BOARD_SIZE + 20, BOARD_R + 6);
    g.fillStyle(COLORS.panel, 1);
    g.fillRoundedRect(ox - 8, oy - 8, BOARD_SIZE + 16, BOARD_SIZE + 12, BOARD_R + 6);
    // 칸
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const x = this.tileX(c) - TILE_SIZE / 2, y = this.tileY(r) - TILE_SIZE / 2;
        g.fillStyle(COLORS.cellEdge, 1);
        g.fillRoundedRect(x, y, TILE_SIZE, TILE_SIZE + 4, 16);
        g.fillStyle(COLORS.cell, 1);
        g.fillRoundedRect(x, y + 4, TILE_SIZE, TILE_SIZE, 16);
      }
    this.root.add(g);
    this.root.add(this.tileLayer);
  }

  // ── 타일 생성/갱신 ──────────────────────────────────────────

  private make(x: number, y: number, tile: Tile, r: number, c: number): TileSprite {
    const img = this.scene.add.image(0, 0, tileTexture(this.scene, tile.value, TILE_SIZE));
    const [ox, oy] = tileOrigin(TILE_SIZE);
    img.setOrigin(ox, oy).setScale(1 / TEX_SCALE);
    const label = this.scene.add.text(0, -2, '', { fontFamily: FONT_NUM, fontSize: '40px' }).setOrigin(0.5);
    const container = this.scene.add.container(x, y, [img, label]);
    this.tileLayer.add(container);
    const s: TileSprite = { container, img, label, value: 0, row: r, col: c };
    this.applyValue(s, tile.value);
    return s;
  }

  applyValue(s: TileSprite, v: number): void {
    if (s.value === v) return;
    s.value = v;
    s.img.setTexture(tileTexture(this.scene, v, TILE_SIZE));
    s.label.setText(String(v))
      .setFontSize(numberFontSize(v, TILE_SIZE))
      .setColor(numberColor(v))
      .setStroke(numberStroke(v), v <= 2 || isLegendary(v) ? 7 : 0)
      .setShadow(0, v >= 3 && !isLegendary(v) ? 3 : 0, 'rgba(0,0,0,0.12)', 0, false, true);

    // 전설 타일: 발광 + 반짝임 (WebGL 전용)
    if (isWebGL(this.scene)) {
      s.img.preFX?.clear();
      s.label.preFX?.clear();
      if (isLegendary(v)) {
        const col = lighten(valueColor(v), 0.2);
        const glow = s.img.preFX!.addGlow(col, 6, 0, false, 0.1, 12);
        const tw = this.scene.tweens.add({ targets: glow, outerStrength: 12, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
        s.img.once(Phaser.GameObjects.Events.DESTROY, () => tw.remove());
        s.img.preFX!.addShine(0.6, 0.35, 4, false);
        s.label.preFX!.addGlow(col, 3, 0, false, 0.1, 8);
      }
    }
  }

  render(grid: Grid): void {
    const seen = new Set<string>();
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const tile = grid[r][c];
        if (!tile) continue;
        seen.add(tile.id);
        const s = this.sprites.get(tile.id);
        if (s) {
          this.scene.tweens.killTweensOf(s.container);
          s.container.setPosition(this.tileX(c), this.tileY(r)).setScale(1).setAlpha(1);
          s.row = r; s.col = c;
          this.applyValue(s, tile.value);
        } else {
          this.sprites.set(tile.id, this.make(this.tileX(c), this.tileY(r), tile, r, c));
        }
      }
    for (const [id, s] of this.sprites)
      if (!seen.has(id)) { this.scene.tweens.killTweensOf(s.container); s.container.destroy(); this.sprites.delete(id); }
  }

  /** 진행 중인 트윈을 모두 끝내고 그리드와 일치시키기 (빠른 연타 대응) */
  settle(grid: Grid): void { this.render(grid); }

  // ── 이동 ─────────────────────────────────────────────────────

  /**
   * 1칸 이동 애니메이션. 도착 시 흡수된 타일 제거 + 합체 타일 값 갱신 후 onArrive.
   * 반환: 합체된 스프라이트 목록 (FX용)
   */
  animateMove(grid: Grid, move: MoveInfo, onArrive: () => void): void {
    const horizontal = move.direction === 'left' || move.direction === 'right';
    const absorbed = new Set(move.merges.map(m => m.absorbedId));
    const mergedIds = new Set(move.merges.map(m => m.id));
    let pending = 0;
    let fired = false;
    const arrive = () => {
      if (fired) return;
      fired = true;
      for (const id of absorbed) {
        const s = this.sprites.get(id);
        if (s) { this.scene.tweens.killTweensOf(s.container); s.container.destroy(); this.sprites.delete(id); }
      }
      for (const m of move.merges) {
        const s = this.sprites.get(m.id);
        if (s) this.applyValue(s, m.value);
      }
      onArrive();
    };
    const done = () => { if (--pending <= 0) arrive(); };

    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const tile = grid[r][c];
        if (!tile) continue;
        const s = this.sprites.get(tile.id);
        if (!s) { this.sprites.set(tile.id, this.make(this.tileX(c), this.tileY(r), tile, r, c)); continue; }
        if (s.row === r && s.col === c) continue;
        s.row = r; s.col = c;
        this.scene.tweens.killTweensOf(s.container);
        s.container.setScale(1);
        if (mergedIds.has(tile.id)) this.tileLayer.bringToTop(s.container);
        pending++;
        this.scene.tweens.add({
          targets: s.container, x: this.tileX(c), y: this.tileY(r),
          duration: MOVE_MS, ease: 'Cubic.Out', onComplete: done,
        });
        // 진행 방향으로 늘어나는 스쿼시
        this.scene.tweens.add({
          targets: s.container,
          scaleX: horizontal ? 1.1 : 0.92, scaleY: horizontal ? 0.92 : 1.1,
          duration: MOVE_MS / 2, yoyo: true, ease: 'Sine.Out',
        });
      }
    if (pending === 0) arrive();
  }

  /** 새 타일: 보드 바깥에서 반대편 가장자리로 미끄러져 들어온다 */
  animateSpawn(spawn: SpawnInfo, dir: Direction, onDone: () => void): TileSprite {
    const tx = this.tileX(spawn.c), ty = this.tileY(spawn.r);
    const step = TILE_SIZE + GAP;
    const fromX = dir === 'left' ? tx + step * 0.7 : dir === 'right' ? tx - step * 0.7 : tx;
    const fromY = dir === 'up' ? ty + step * 0.7 : dir === 'down' ? ty - step * 0.7 : ty;
    const s = this.make(fromX, fromY, { id: spawn.id, value: spawn.value }, spawn.r, spawn.c);
    this.sprites.set(spawn.id, s);
    s.container.setAlpha(0).setScale(0.85);
    this.scene.tweens.add({
      targets: s.container, x: tx, y: ty, alpha: 1, scale: 1,
      duration: SPAWN_MS, ease: 'Back.Out', onComplete: onDone,
    });
    return s;
  }

  /** 하위 호환: 그리드 위치로 단순 이동 */
  animateSlide(grid: Grid, onComplete: () => void): void {
    let pending = 0;
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const t = grid[r][c];
        if (!t) continue;
        const s = this.sprites.get(t.id);
        if (!s) { this.sprites.set(t.id, this.make(this.tileX(c), this.tileY(r), t, r, c)); continue; }
        s.row = r; s.col = c;
        this.applyValue(s, t.value);
        pending++;
        this.scene.tweens.add({ targets: s.container, x: this.tileX(c), y: this.tileY(r), duration: MOVE_MS, onComplete: () => { if (--pending <= 0) onComplete(); } });
      }
    if (pending === 0) onComplete();
  }
}
