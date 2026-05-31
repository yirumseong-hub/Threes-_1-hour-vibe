import Phaser from 'phaser';
import { Grid, Tile } from '../systems/Board';

export const TILE_SIZE = 100;
export const GAP = 10;
export const BOARD_SIZE = 4 * TILE_SIZE + 5 * GAP;
const CORNER_R = 14;
const BOARD_R = 20;
const MOVE_MS = 180;
const SPAWN_MS = 160;
const BORDER_PX = 6;   // 테두리 두께 (이전 3px의 2배)

const FONT = "'Nunito', 'Arial Rounded MT Bold', Arial, sans-serif";

const TILE_COLORS: Record<number, number> = {
  1:    0xf5f0ec,
  2:    0xede0d4,
  3:    0xf76c5e,
  6:    0xf5a63a,
  12:   0xf5d140,
  24:   0xa8e040,
  48:   0x3ccc88,
  96:   0x3aaae0,
  192:  0x6677ee,
  384:  0x9955ee,
  768:  0xee55aa,
  1536: 0xee3366,
  3072: 0xcc2244,
  6144: 0xaa1133,
};

export function getTileColor(v: number): number { return TILE_COLORS[v] ?? 0x554433; }
export function getTileTextColor(v: number): string { return v <= 2 ? '#9b8e82' : '#ffffff'; }

// 타일 값에 따라 darken 강도 조절
// - 밝은 타일(1,2): 조금 더 어둡게 해서 테두리 가시성 확보
// - 나머지: 연하게 (차이 인지 가능한 수준)
function borderColor(hex: number, v: number): number {
  const factor = v <= 2 ? 0.80 : 0.88;
  const r = Math.floor(((hex >> 16) & 0xff) * factor);
  const g = Math.floor(((hex >> 8)  & 0xff) * factor);
  const b = Math.floor((hex & 0xff)          * factor);
  return (r << 16) | (g << 8) | b;
}

function fontSize(v: number): string {
  if (v >= 10000) return '20px';
  if (v >= 1000)  return '26px';
  if (v >= 100)   return '32px';
  return '38px';
}

function drawTile(gfx: Phaser.GameObjects.Graphics, v: number): void {
  gfx.clear();
  const col = getTileColor(v);
  gfx.fillStyle(col, 1);
  gfx.fillRoundedRect(-TILE_SIZE / 2, -TILE_SIZE / 2, TILE_SIZE, TILE_SIZE, CORNER_R);
  gfx.lineStyle(BORDER_PX, borderColor(col, v), 1);
  gfx.strokeRoundedRect(-TILE_SIZE / 2, -TILE_SIZE / 2, TILE_SIZE, TILE_SIZE, CORNER_R);
}

interface TileSprite {
  container: Phaser.GameObjects.Container;
  gfx: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  row: number;
  col: number;
}

export class BoardRenderer {
  private scene: Phaser.Scene;
  private ox: number;
  private oy: number;
  private sprites: Map<string, TileSprite> = new Map();

  constructor(scene: Phaser.Scene, ox: number, oy: number) {
    this.scene = scene;
    this.ox = ox;
    this.oy = oy;
  }

  tileX(c: number): number { return this.ox + GAP + c * (TILE_SIZE + GAP) + TILE_SIZE / 2; }
  tileY(r: number): number { return this.oy + GAP + r * (TILE_SIZE + GAP) + TILE_SIZE / 2; }

  drawBackground(): void {
    const gfx = this.scene.add.graphics();
    gfx.fillStyle(0xc4b0a2, 1);
    gfx.fillRoundedRect(this.ox, this.oy, BOARD_SIZE, BOARD_SIZE, BOARD_R);
    gfx.fillStyle(0xb0998a, 1);
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++)
        gfx.fillRoundedRect(
          this.ox + GAP + c * (TILE_SIZE + GAP),
          this.oy + GAP + r * (TILE_SIZE + GAP),
          TILE_SIZE, TILE_SIZE, CORNER_R
        );
  }

  private make(tx: number, ty: number, tile: Tile, r: number, c: number): TileSprite {
    const gfx = new Phaser.GameObjects.Graphics(this.scene);
    drawTile(gfx, tile.value);
    const label = new Phaser.GameObjects.Text(this.scene, 0, 0, String(tile.value), {
      fontSize: fontSize(tile.value),
      fontFamily: FONT,
      color: getTileTextColor(tile.value),
      fontStyle: 'bold',
    }).setOrigin(0.5);
    const container = this.scene.add.container(tx, ty, [gfx, label]);
    container.setDepth(1);
    return { container, gfx, label, row: r, col: c };
  }

  private refresh(sprite: TileSprite, tile: Tile): void {
    drawTile(sprite.gfx, tile.value);
    sprite.label.setText(String(tile.value));
    sprite.label.setColor(getTileTextColor(tile.value));
    sprite.label.setFontSize(fontSize(tile.value));
  }

  // 컨테이너의 진행 중인 모든 트윈을 중단하고 깨끗한 상태로 리셋
  private resetContainer(s: TileSprite): void {
    this.scene.tweens.killTweensOf(s.container);
    s.container.setScale(1).setAlpha(1);
  }

  render(grid: Grid): void {
    const seen = new Set<string>();
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const tile = grid[r][c];
        if (!tile) continue;
        seen.add(tile.id);
        const s = this.sprites.get(tile.id);
        if (s) {
          s.container.setPosition(this.tileX(c), this.tileY(r));
          s.row = r; s.col = c;
          this.refresh(s, tile);
        } else {
          this.sprites.set(tile.id, this.make(this.tileX(c), this.tileY(r), tile, r, c));
        }
      }
    }
    for (const [id, s] of this.sprites) {
      if (!seen.has(id)) { s.container.destroy(); this.sprites.delete(id); }
    }
  }

  animateSlide(grid: Grid, onComplete: () => void): void {
    const seen = new Set<string>();
    let pending = 0;
    const done = () => { if (--pending <= 0) onComplete(); };

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const tile = grid[r][c];
        if (!tile) continue;
        seen.add(tile.id);

        const tx = this.tileX(c), ty = this.tileY(r);
        const s = this.sprites.get(tile.id);

        if (s && (s.row !== r || s.col !== c)) {
          // 이동: 진행 중인 트윈 중단 후 슬라이드
          this.resetContainer(s);
          s.row = r; s.col = c;
          this.refresh(s, tile);
          pending++;
          this.scene.tweens.add({
            targets: s.container, x: tx, y: ty,
            duration: MOVE_MS, ease: 'Sine.easeOut',
            onComplete: done,
          });

        } else if (s) {
          // 제자리 합치기: 트윈 중단 후 bounce
          const prevVal = parseInt(s.label.text, 10);
          this.resetContainer(s);
          this.refresh(s, tile);
          if (tile.value !== prevVal) {
            this.scene.tweens.add({
              targets: s.container, scaleX: 1.38, scaleY: 1.38,
              duration: 110, yoyo: true, ease: 'Sine.easeOut',
            });
          }

        } else {
          // 신규 스폰: Back.Out으로 팝 (delayedCall 제거 — 연타 시 scale 고착 방지)
          const ns = this.make(tx, ty, tile, r, c);
          ns.container.setScale(0.4).setAlpha(0);
          this.sprites.set(tile.id, ns);
          pending++;
          this.scene.tweens.add({
            targets: ns.container, scale: 1, alpha: 1,
            duration: SPAWN_MS, ease: 'Back.Out',
            onComplete: done,
          });
        }
      }
    }

    // 흡수된 타일 페이드아웃
    for (const [id, s] of this.sprites) {
      if (!seen.has(id)) {
        this.sprites.delete(id);
        this.scene.tweens.killTweensOf(s.container);
        this.scene.tweens.add({
          targets: s.container, alpha: 0, scale: 0.6,
          duration: Math.floor(MOVE_MS * 0.55),
          onComplete: () => s.container.destroy(),
        });
      }
    }

    if (pending === 0) onComplete();
  }
}
