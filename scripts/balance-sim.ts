// 밸런스 시뮬레이터: npm run sim
// 실제 Board 클래스로 게임을 진행하고, AI의 수읽기만 빠른 배열 복제본으로 계산한다.
// 매 수마다 빠른 복제본 결과와 실제 Board 결과가 같은지 검증한다.
import { Board, BALANCE, Direction, TILE_VALUES } from '../src/systems/Board';

const DIRS: Direction[] = ['left', 'right', 'up', 'down'];
type Cells = Int32Array; // 16칸, 0 = 빈칸

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const canMerge = (a: number, b: number) => (a === 1 && b === 2) || (a === 2 && b === 1) || (a === b && a >= 3);
function idx(dir: Direction, line: number, i: number): number {
  switch (dir) {
    case 'left': return line * 4 + i;
    case 'right': return line * 4 + (3 - i);
    case 'up': return i * 4 + line;
    case 'down': return (3 - i) * 4 + line;
  }
}
/** 빠른 이동. 반환: 밀린 줄 목록 (없으면 빈 배열), merges 합계 점수용 */
function fastSlide(src: Cells, dir: Direction, out: Cells): number[] {
  out.set(src);
  const moved: number[] = [];
  for (let l = 0; l < 4; l++) {
    let p = -1;
    for (let i = 1; i < 4; i++) {
      const cur = out[idx(dir, l, i)];
      if (!cur) continue;
      const prev = out[idx(dir, l, i - 1)];
      if (!prev || canMerge(prev, cur)) { p = i; break; }
    }
    if (p < 0) continue;
    const a = idx(dir, l, p - 1), b = idx(dir, l, p);
    out[a] = out[a] ? out[a] + out[b] : out[b];
    for (let j = p + 1; j < 4; j++) out[idx(dir, l, j - 1)] = out[idx(dir, l, j)];
    out[idx(dir, l, 3)] = 0;
    moved.push(l);
  }
  return moved;
}

function tileScore(v: number) { return v < 3 ? 0 : Math.round(Math.pow(3, Math.log2(v / 3) + 1)); }
const rank = (v: number) => (v < 3 ? 0 : Math.log2(v / 3) + 1);

/** 숙련자 휴리스틱: 빈칸, 합체 가능 이웃, 단조성, 큰 수 구석 */
function evalCells(c: Cells): number {
  let empty = 0, merges = 0, mono = 0, ones = 0, twos = 0;
  for (let i = 0; i < 16; i++) {
    const v = c[i];
    if (!v) { empty++; continue; }
    if (v === 1) ones++; else if (v === 2) twos++;
    const r = i >> 2, col = i & 3;
    if (col < 3 && c[i + 1] && canMerge(v, c[i + 1])) merges++;
    if (r < 3 && c[i + 4] && canMerge(v, c[i + 4])) merges++;
    if (col < 3 && c[i + 1]) mono -= Math.abs(rank(v) - rank(c[i + 1]));
    if (r < 3 && c[i + 4]) mono -= Math.abs(rank(v) - rank(c[i + 4]));
  }
  let max = 0, maxI = 0;
  for (let i = 0; i < 16; i++) if (c[i] > max) { max = c[i]; maxI = i; }
  const corner = (maxI === 0 || maxI === 3 || maxI === 12 || maxI === 15) ? rank(max) * 2 : 0;
  return empty * 12 + merges * 6 + mono * 1.5 + corner - Math.abs(ones - twos) * 2;
}

type Policy = (b: Board, rng: () => number) => Direction | null;

const randomPolicy: Policy = (b, rng) => {
  const ok = DIRS.filter(d => b.canMove(d));
  return ok.length ? ok[Math.floor(rng() * ok.length)] : null;
};

function toCells(b: Board): Cells {
  const c = new Int32Array(16);
  b.getGrid().forEach((row, r) => row.forEach((t, k) => { c[r * 4 + k] = t ? t.value : 0; }));
  return c;
}

const tmpA = new Int32Array(16), tmpB = new Int32Array(16), tmpC = new Int32Array(16);
/** 캐주얼: 1수 앞만 본다 */
const greedyPolicy: Policy = (b) => {
  const c = toCells(b);
  let best: Direction | null = null, bs = -Infinity;
  for (const d of DIRS) {
    if (!fastSlide(c, d, tmpA).length) continue;
    const s = evalCells(tmpA);
    if (s > bs) { bs = s; best = d; }
  }
  return best;
};
/** 숙련: 내 수 → 스폰 위치 기대값(다음 타일 공개 정보 사용) → 내 다음 수 */
const expertPolicy: Policy = (b) => {
  const c = toCells(b);
  const nv = b.nextTile;
  let best: Direction | null = null, bs = -Infinity;
  for (const d of DIRS) {
    const moved = fastSlide(c, d, tmpA);
    if (!moved.length) continue;
    let sum = 0;
    for (const l of moved) {
      tmpB.set(tmpA);
      tmpB[idx(d, l, 3)] = nv;
      let inner = -1e9;
      for (const d2 of DIRS) {
        if (!fastSlide(tmpB, d2, tmpC).length) continue;
        const s = evalCells(tmpC);
        if (s > inner) inner = s;
      }
      if (inner === -1e9) inner = -5000; // 이 스폰이면 게임 오버
      sum += inner;
    }
    const s = sum / moved.length;
    if (s > bs) { bs = s; best = d; }
  }
  return best;
};

interface GameStat { moves: number; maxTile: number; score: number; bonus: number; }

function playGame(policy: Policy, seed: number, setup?: (b: Board) => void): GameStat {
  const rng = mulberry32(seed);
  const b = new Board(mulberry32(seed * 7919 + 1));
  setup?.(b);
  let moves = 0, bonus = 0;
  const check = new Int32Array(16);
  while (moves < 20000) {
    const d = policy(b, rng);
    if (!d) break;
    const before = toCells(b);
    fastSlide(before, d, check);
    b.slide(d);
    const after = toCells(b);
    for (let i = 0; i < 16; i++) if (after[i] !== check[i]) throw new Error('fastSlide ≠ Board.slide');
    const s = b.spawnNextTile();
    if (s?.bonus) bonus++;
    moves++;
    if (b.isGameOver()) break;
  }
  const c = toCells(b);
  let max = 0, score = 0;
  for (let i = 0; i < 16; i++) { if (c[i] > max) max = c[i]; score += tileScore(c[i]); }
  return { moves, maxTile: max, score, bonus };
}

function summarize(name: string, stats: GameStat[]) {
  const n = stats.length;
  const avg = (f: (s: GameStat) => number) => stats.reduce((a, s) => a + f(s), 0) / n;
  const pct = (v: number) => ((stats.filter(s => s.maxTile >= v).length / n) * 100).toFixed(1).padStart(5) + '%';
  const sorted = [...stats].sort((a, b) => a.score - b.score);
  const short = ((stats.filter(s => s.moves < 60).length / n) * 100).toFixed(1);
  console.log(
    `${name.padEnd(34)} 수 ${avg(s => s.moves).toFixed(0).padStart(5)} | 점수 중앙값 ${String(sorted[n >> 1].score).padStart(7)}` +
    ` | ≥96 ${pct(96)} ≥192 ${pct(192)} ≥384 ${pct(384)} ≥768 ${pct(768)} ≥1536 ${pct(1536)}` +
    ` | 보너스/판 ${avg(s => s.bonus).toFixed(1).padStart(4)} | 60수 미만 종료 ${short}%`
  );
  return stats;
}

function run(label: string, policy: Policy, games: number, apply?: () => void, restore?: () => void, setup?: (b: Board) => void) {
  apply?.();
  const stats: GameStat[] = [];
  for (let g = 0; g < games; g++) stats.push(playGame(policy, 1000 + g, setup));
  restore?.();
  return summarize(label, stats);
}

const N = Number(process.argv[2] ?? 400);
const base = { ...BALANCE };
const reset = () => Object.assign(BALANCE, base);

console.log(`\n=== THREES 밸런스 시뮬레이션 (${N}판씩, 고정 시드) ===\n`);
console.log('— 플레이어 실력별 (현재 설정: 시작 9타일, 보너스 1/21) —');
const R = run('랜덤 입력 (아무렇게나)', randomPolicy, N);
const G = run('캐주얼 (1수 앞)', greedyPolicy, N);
const E = run('숙련 (2수 앞 + NEXT 활용)', expertPolicy, N);

console.log('\n— 설정 비교 (숙련 AI 기준) —');
run('시작 3타일 (구 지시서)', expertPolicy, N, () => { BALANCE.startTiles = 3; }, reset);
run('보너스 1/12 (자주)', expertPolicy, N, () => { BALANCE.bonusChance = 1 / 12; }, reset);
run('보너스 없음', expertPolicy, N, () => { BALANCE.bonusChance = 0; }, reset);
// 구 코드 버그 재현: 최대 48 이상이면 매번 보너스, max/8 이하 균등 (1,2,3 포함)
run('구 코드 보너스 방식 (버그)', expertPolicy, N, () => {
  (Board.prototype as any).drawNext = function (this: any) {
    const max = this.getMaxTileValue();
    if (max >= 48) {
      const pool = TILE_VALUES.filter(v => v <= Math.floor(max / 8));
      const v = pool[Math.floor(this.rng() * pool.length)];
      return { value: v, bonus: v > 3, candidates: [v] };
    }
    const v = this.fromDeck();
    return { value: v, bonus: false, candidates: [v] };
  };
}, () => { delete (Board.prototype as any).drawNext; });

// 연출 티어 보정용 지표 출력
const tierOf = (v: number) => v >= 1536 ? 'T5' : v >= 384 ? 'T4' : v >= 96 ? 'T3' : v >= 24 ? 'T2' : v >= 6 ? 'T1' : 'T0';
for (const [name, s] of [['캐주얼', G], ['숙련', E]] as const) {
  const dist: Record<string, number> = {};
  s.forEach(x => { dist[tierOf(x.maxTile)] = (dist[tierOf(x.maxTile)] ?? 0) + 1; });
  console.log(`\n${name} 최종 최고 타일 티어 분포:`, Object.entries(dist).sort().map(([k, v]) => `${k} ${((v / s.length) * 100).toFixed(1)}%`).join('  '));
}
void R;
