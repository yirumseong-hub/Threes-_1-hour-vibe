import { TileMergeRules } from './TileMergeRules';

export interface Tile {
  value: number;
  id: string;
}

export type Grid = (Tile | null)[][];
export type Direction = 'left' | 'right' | 'up' | 'down';

let tileIdCounter = 0;
function makeTile(value: number): Tile {
  return { value, id: `t${tileIdCounter++}` };
}

function randomFrom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export class Board {
  private grid: Grid;
  private rules: TileMergeRules;
  nextTile: number;
  private bag: number[] = [];

  constructor() {
    this.rules = new TileMergeRules();
    this.grid = Array.from({ length: 4 }, () => Array(4).fill(null));
    this.nextTile = this.computeNextTile();
    this.initGrid();
  }

  // 백 시스템: [1,1,2,2,3,3] 배치를 셔플 후 순차 드로우
  private fromBag(): number {
    if (this.bag.length === 0) {
      this.bag = [1, 1, 2, 2, 3, 3];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop()!;
  }

  private getMaxTileValue(): number {
    let max = 0;
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const t = this.grid[r][c];
        if (t && t.value > max) max = t.value;
      }
    return max;
  }

  // 최대 타일이 48 이상이면 maxTile/8 이하의 유효 THREES 값 중 랜덤 (보너스 타일)
  private computeNextTile(): number {
    const maxTile = this.getMaxTileValue();
    if (maxTile >= 48) {
      const cap = Math.floor(maxTile / 8);
      const valid = [1, 2, 3, 6, 12, 24, 48, 96, 192, 384, 768, 1536, 3072, 6144]
        .filter(v => v <= cap);
      if (valid.length > 0) return valid[Math.floor(Math.random() * valid.length)];
    }
    return this.fromBag();
  }

  private initGrid(): void {
    const startValues = [1, 1, 2];
    const positions = this.shufflePositions();
    startValues.forEach((v, i) => {
      const [r, c] = positions[i];
      this.grid[r][c] = makeTile(v);
    });
  }

  private shufflePositions(): [number, number][] {
    const all: [number, number][] = [];
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++)
        all.push([r, c]);
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    return all;
  }

  getGrid(): Grid { return this.grid; }

  getEmptyCells(): [number, number][] {
    const empty: [number, number][] = [];
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++)
        if (!this.grid[r][c]) empty.push([r, c]);
    return empty;
  }

  slide(direction: Direction): boolean {
    const before = this.serialize();

    if (direction === 'left' || direction === 'right') {
      for (let r = 0; r < 4; r++) {
        this.grid[r] = this.processLine(this.grid[r].map(t => t), direction === 'right');
      }
    } else {
      for (let c = 0; c < 4; c++) {
        const col = [this.grid[0][c], this.grid[1][c], this.grid[2][c], this.grid[3][c]];
        const processed = this.processLine(col, direction === 'down');
        for (let r = 0; r < 4; r++) this.grid[r][c] = processed[r];
      }
    }

    return this.serialize() !== before;
  }

  private processLine(line: (Tile | null)[], reverse: boolean): (Tile | null)[] {
    if (reverse) line = [...line].reverse();

    const tiles = line.filter(t => t !== null) as Tile[];
    const result: (Tile | null)[] = [];
    let i = 0;

    while (i < tiles.length) {
      if (i + 1 < tiles.length && this.rules.canMerge(tiles[i].value, tiles[i + 1].value)) {
        const merged = this.rules.mergeResult(tiles[i].value, tiles[i + 1].value);
        result.push({ id: tiles[i].id, value: merged });
        i += 2;
      } else {
        result.push(tiles[i]);
        i++;
      }
    }

    while (result.length < 4) result.push(null);
    return reverse ? result.reverse() : result;
  }

  // 슬라이드와 분리: 이동 애니메이션 완료 후 GameScene에서 호출
  spawnNextTile(): void {
    const empty = this.getEmptyCells();
    if (empty.length === 0) return;
    const [r, c] = randomFrom(empty);
    this.grid[r][c] = makeTile(this.nextTile);
    this.nextTile = this.computeNextTile();
  }

  isGameOver(): boolean {
    if (this.getEmptyCells().length > 0) return false;
    const dirs: Direction[] = ['left', 'right', 'up', 'down'];
    return !dirs.some(dir => this.canMove(dir));
  }

  private canMove(direction: Direction): boolean {
    if (direction === 'left' || direction === 'right') {
      for (let r = 0; r < 4; r++)
        if (this.lineHasMerge(this.grid[r], direction === 'right')) return true;
    } else {
      for (let c = 0; c < 4; c++) {
        const col = [this.grid[0][c], this.grid[1][c], this.grid[2][c], this.grid[3][c]];
        if (this.lineHasMerge(col, direction === 'down')) return true;
      }
    }
    return false;
  }

  private lineHasMerge(line: (Tile | null)[], reverse: boolean): boolean {
    if (reverse) line = [...line].reverse();
    const tiles = line.filter(t => t !== null) as Tile[];
    for (let i = 0; i < tiles.length - 1; i++)
      if (this.rules.canMerge(tiles[i].value, tiles[i + 1].value)) return true;
    return false;
  }

  private serialize(): string {
    return this.grid.map(row => row.map(t => t ? t.value : 0).join(',')).join('|');
  }
}
