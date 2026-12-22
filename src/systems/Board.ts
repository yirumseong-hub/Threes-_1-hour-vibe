import { TileMergeRules, WILD, JOKER_RULE } from './TileMergeRules';
export { WILD, JOKER_RULE };

export interface Tile {
  value: number;
  id: string;
}

export type Grid = (Tile | null)[][];
export type Direction = 'left' | 'right' | 'up' | 'down';

/** 한 번의 이동에서 일어난 합체 기록 (연출용) */
export interface MergeEvent {
  id: string;          // 합체 후 남는 타일 id (움직여 들어온 쪽)
  absorbedId: string;  // 흡수되어 사라지는 타일 id
  value: number;       // 합체 결과값
  r: number;
  c: number;
  joker: boolean;      // 조커가 낀 합체
}

export interface MoveInfo {
  direction: Direction;
  movedLines: number[];   // 실제로 밀린 행(left/right) 또는 열(up/down) 인덱스
  merges: MergeEvent[];
}

export interface SpawnInfo {
  id: string;
  value: number;
  r: number;
  c: number;
  bonus: boolean;
}

/** 다음 타일 예고: 보너스일 때는 실제 값을 포함한 후보 최대 3개를 보여준다 (원작 방식) */
export interface NextPreview {
  value: number;
  bonus: boolean;
  candidates: number[];
}

export type Rng = () => number;

export const TILE_VALUES = [1, 2, 3, 6, 12, 24, 48, 96, 192, 384, 768, 1536, 3072, 6144, 12288];

/** 밸런스 파라미터 (balance-sim으로 검증한 값) */
export const BALANCE = {
  startTiles: 9,          // 시작 시 덱에서 뽑아 배치하는 타일 수 (원작 9)
  bonusMinMax: 24,        // 보드 최대값이 이 이상이어야 보너스 등장 (원작 48)
  bonusChance: 1 / 12,    // 보너스 확률 (원작 1/21)
  bonusDivisor: 4,        // 보너스 최대값 = 보드 최대값 / 4 (원작 /8)
  jokerMinMax: 12,        // 보드 최대값이 이 이상이면 조커 등장 가능
  jokerChance: 3 / 28,    // 조커 확률 ≈10.7% (원래 1/7의 75%). 어떤 카드와도 합체해 두 배
  rescueStart: 3,         // 하트 개수: 막힐 때마다 하나 쓰고 작은 카드를 치운다
  clearUpTo: 3,           // 하트를 쓸 때 최소한 이 값 이하는 치운다 (조커 -1 포함)
  clearRatio: 1 / 32,     // 하트를 쓸 때 '최고 카드 × 이 비율' 이하 카드를 전부 치운다
  adaptive: true,         // 판 위 1·2 개수를 보고 짝이 맞도록 다음 카드 조절
  rescueGates: [] as number[],  // 이 값을 처음 만들 때마다 리스핀 +1
};

let tileIdCounter = 0;
function makeTile(value: number): Tile {
  return { value, id: `t${tileIdCounter++}` };
}

/**
 * THREES 규칙
 *  - 한 번 밀면 각 줄은 최대 1칸만 이동한다 (벽 끝까지 미끄러지지 않음)
 *  - 줄 안에서 벽 쪽부터 보아 처음으로 '빈 칸' 또는 '합체 가능'한 지점에서 한 번만 밀린다
 *  - 새 타일은 방금 밀린 줄들 중 하나의, 이동 방향 반대편 가장자리에 1개 등장
 *  - 다음 타일은 미리 공개된다 (12장 덱: 1·2·3 각 4장 + 낮은 확률의 보너스)
 */
export class Board {
  private grid: Grid;
  private rules: TileMergeRules;
  private rng: Rng;
  private deck: number[] = [];
  private next!: NextPreview;
  lastMove: MoveInfo | null = null;
  lastSpawn: SpawnInfo | null = null;

  constructor(rng: Rng = Math.random) {
    this.rng = rng;
    this.rules = new TileMergeRules();
    this.grid = Array.from({ length: 4 }, () => Array<Tile | null>(4).fill(null));
    this.initGrid();
    this.next = this.drawNext();
  }

  // ── 다음 타일 ────────────────────────────────────────────────

  /** 하위 호환: 기존 코드가 읽던 다음 타일 값 */
  get nextTile(): number { return this.next.value; }
  get nextPreview(): NextPreview { return this.next; }

  private fromDeck(): number {
    if (this.deck.length === 0) {
      this.deck = [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3];
      for (let i = this.deck.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
      }
    }
    return this.deck.pop()!;
  }

  private drawNext(): NextPreview {
    const max = this.getMaxTileValue();
    if (max >= BALANCE.jokerMinMax && this.rng() < BALANCE.jokerChance) {
      return { value: WILD, bonus: false, candidates: [WILD] };
    }
    if (max >= BALANCE.bonusMinMax && this.rng() < BALANCE.bonusChance) {
      const cap = max / BALANCE.bonusDivisor;
      const pool = TILE_VALUES.filter(v => v >= 6 && v <= cap);
      if (pool.length > 0) {
        const value = pool[Math.floor(this.rng() * pool.length)];
        // 보너스는 후보 여러 개가 아니라 실제 값 하나를 확정으로 보여준다
        return { value, bonus: true, candidates: [value] };
      }
    }
    const v = this.adapt(this.fromDeck());
    return { value: v, bonus: false, candidates: [v] };
  }

  /**
   * 적응형 1·2: 판에 1이 남아돌면 2를, 2가 남아돌면 1을 준다.
   * 덱에서 반대 카드와 자리를 맞바꾸므로 덱 전체 구성(1·2·3 각 4장)은 유지된다.
   */
  private adapt(v: number): number {
    if (!BALANCE.adaptive || (v !== 1 && v !== 2)) return v;
    let ones = 0, twos = 0;
    for (const row of this.grid) for (const t of row) { if (t?.value === 1) ones++; else if (t?.value === 2) twos++; }
    const surplus = v === 1 ? ones - twos : twos - ones;     // 뽑은 카드와 같은 쪽이 얼마나 남아도나
    if (surplus <= 0) return v;
    if (this.rng() >= Math.min(0.92, 0.4 + surplus * 0.22)) return v;
    const want = v === 1 ? 2 : 1;
    const i = this.deck.lastIndexOf(want);
    if (i >= 0) this.deck[i] = v;                              // 덱에 원래 카드를 대신 넣어 둔다
    return want;
  }

  getMaxTileValue(): number {
    let max = 0;
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const t = this.grid[r][c];
        if (t && t.value > max) max = t.value;
      }
    return max;
  }

  // ── 초기화 ───────────────────────────────────────────────────

  private initGrid(): void {
    const cells: [number, number][] = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) cells.push([r, c]);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    for (let i = 0; i < BALANCE.startTiles; i++) {
      const [r, c] = cells[i];
      this.grid[r][c] = makeTile(this.fromDeck());
    }
  }

  /** 디버그용: 값 배열로 보드를 통째로 세팅 (0 = 빈 칸) */
  setValues(values: number[][]): void {
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++)
        this.grid[r][c] = values[r][c] ? makeTile(values[r][c]) : null;
    this.next = this.drawNext();
  }

  /** 디버그용: 다음 타일 강제 지정 */
  forceNext(value: number): void {
    this.next = { value, bonus: value > 3, candidates: [value] };
    if (value === WILD) this.next.bonus = false;
  }

  getGrid(): Grid { return this.grid; }

  getEmptyCells(): [number, number][] {
    const empty: [number, number][] = [];
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++)
        if (!this.grid[r][c]) empty.push([r, c]);
    return empty;
  }

  // ── 이동 ─────────────────────────────────────────────────────

  /** 줄 i번째 칸의 좌표 (벽 쪽이 0) */
  private cellOf(dir: Direction, line: number, i: number): [number, number] {
    switch (dir) {
      case 'left':  return [line, i];
      case 'right': return [line, 3 - i];
      case 'up':    return [i, line];
      case 'down':  return [3 - i, line];
    }
  }

  private readLine(dir: Direction, line: number): (Tile | null)[] {
    const out: (Tile | null)[] = [];
    for (let i = 0; i < 4; i++) {
      const [r, c] = this.cellOf(dir, line, i);
      out.push(this.grid[r][c]);
    }
    return out;
  }

  private writeLine(dir: Direction, line: number, cells: (Tile | null)[]): void {
    for (let i = 0; i < 4; i++) {
      const [r, c] = this.cellOf(dir, line, i);
      this.grid[r][c] = cells[i];
    }
  }

  /** 줄에서 처음으로 밀리는 지점. 없으면 -1 */
  private shiftPoint(line: (Tile | null)[]): number {
    for (let i = 1; i < 4; i++) {
      const cur = line[i];
      if (!cur) continue;
      const prev = line[i - 1];
      if (!prev || this.rules.canMerge(prev.value, cur.value)) return i;
    }
    return -1;
  }

  canMove(dir: Direction): boolean {
    for (let l = 0; l < 4; l++)
      if (this.shiftPoint(this.readLine(dir, l)) >= 0) return true;
    return false;
  }

  slide(direction: Direction): boolean {
    const info: MoveInfo = { direction, movedLines: [], merges: [] };

    for (let l = 0; l < 4; l++) {
      const line = this.readLine(direction, l);
      const p = this.shiftPoint(line);
      if (p < 0) continue;

      const prev = line[p - 1];
      const cur = line[p]!;
      if (prev) {
        // 합체: 움직여 들어온 타일이 남고(애니메이션 연속성), 제자리 타일은 흡수
        const value = this.rules.mergeResult(prev.value, cur.value);
        const merged: Tile = { id: cur.id, value };
        line[p - 1] = merged;
        const [r, c] = this.cellOf(direction, l, p - 1);
        info.merges.push({ id: cur.id, absorbedId: prev.id, value, r, c, joker: prev.value === WILD || cur.value === WILD });
      } else {
        line[p - 1] = cur;
      }
      for (let j = p + 1; j < 4; j++) line[j - 1] = line[j];
      line[3] = null;

      this.writeLine(direction, l, line);
      info.movedLines.push(l);
    }

    if (info.movedLines.length === 0) return false;
    this.lastMove = info;
    this.lastSpawn = null;
    return true;
  }

  /** 이동 애니메이션 후 호출: 밀린 줄 중 하나의 반대편 가장자리에 다음 타일 배치 */
  spawnNextTile(): SpawnInfo | null {
    const mv = this.lastMove;
    if (!mv || mv.movedLines.length === 0) return null;
    const line = mv.movedLines[Math.floor(this.rng() * mv.movedLines.length)];
    const [r, c] = this.cellOf(mv.direction, line, 3);
    if (this.grid[r][c]) return null; // 이론상 불가 (밀린 줄의 끝은 항상 빔)
    const tile = makeTile(this.next.value);
    this.grid[r][c] = tile;
    const spawn: SpawnInfo = { id: tile.id, value: tile.value, r, c, bonus: this.next.bonus };
    this.lastSpawn = spawn;
    this.lastMove = null;
    this.next = this.drawNext();
    return spawn;
  }

  /**
   * 하트 소모: 최고 카드에 비례한 기준 이하 카드를 전부 치운다.
   * 기준 = max(3, 최고 카드 × clearRatio). 예) 최고 768, 비율 1/32 → 24 이하 전부. 하나도 없으면 가장 작은 카드 3장.
   * 반환: 치운 타일들
   */
  rescue(): { id: string; value: number; r: number; c: number }[] {
    const cells: { id: string; value: number; r: number; c: number }[] = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const t = this.grid[r][c];
      if (t) cells.push({ id: t.id, value: t.value, r, c });
    }
    const limit = this.clearLimit();
    let pick = cells.filter(t => t.value <= limit);
    if (pick.length === 0) pick = [...cells].sort((a, b) => a.value - b.value).slice(0, 3);
    for (const t of pick) this.grid[t.r][t.c] = null;
    this.lastMove = null;
    return pick;
  }

  /** 하트를 쓸 때 치워지는 카드 상한 */
  clearLimit(): number {
    return Math.max(BALANCE.clearUpTo, this.getMaxTileValue() * BALANCE.clearRatio);
  }

  isGameOver(): boolean {
    const dirs: Direction[] = ['left', 'right', 'up', 'down'];
    return !dirs.some(d => this.canMove(d));
  }

  serialize(): string {
    return this.grid.map(row => row.map(t => (t ? t.value : 0)).join(',')).join('|');
  }
}
