// 밸런스 시뮬레이터: npm run sim
// 실제 Board 클래스로 게임을 진행하고, AI의 수읽기만 빠른 배열 복제본으로 계산한다.
// 매 수마다 빠른 복제본 결과와 실제 Board 결과가 같은지 검증한다.
import { Board, BALANCE, Direction, TILE_VALUES, JOKER_RULE } from '../src/systems/Board';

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

const canMerge = (a: number, b: number) => (a === -1 || b === -1) ? (a !== b && (a === -1 ? b : a) <= JOKER_RULE.maxTarget) : (a === 1 && b === 2) || (a === 2 && b === 1) || (a === b && a >= 3);
const mergeVal = (a: number, b: number) => (a === -1 || b === -1) ? ((a === -1 ? b : a) <= 2 ? 3 : (a === -1 ? b : a) * 2) : a + b;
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
    out[a] = out[a] ? mergeVal(out[a], out[b]) : out[b];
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
    if (v === -1) { merges += 2; continue; }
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
/** 사람 근사: 1수 앞을 보지만 일정 확률로 실수(아무 방향) */
const noisy = (eps: number): Policy => (b, rng) => (rng() < eps ? randomPolicy(b, rng) : greedyPolicy(b, rng));
/** 초보: 빈칸·합체 수만 보는 단순 판단 + 25% 실수 */
const novicePolicy: Policy = (b, rng) => {
  if (rng() < 0.25) return randomPolicy(b, rng);
  const c = toCells(b);
  let best: Direction | null = null, bs = -Infinity;
  for (const d of DIRS) {
    const moved = fastSlide(c, d, tmpA);
    if (!moved.length) continue;
    let empty = 0, mergeable = 0;
    for (let i = 0; i < 16; i++) {
      if (!tmpA[i]) { empty++; continue; }
      if ((i & 3) < 3 && tmpA[i + 1] && canMerge(tmpA[i], tmpA[i + 1])) mergeable++;
      if (i < 12 && tmpA[i + 4] && canMerge(tmpA[i], tmpA[i + 4])) mergeable++;
    }
    const sc = empty * 3 + mergeable * 2 + rng();
    if (sc > bs) { bs = sc; best = d; }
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

interface GameStat { moves: number; maxTile: number; score: number; bonus: number; rescues?: number }

function playGame(policy: Policy, seed: number, setup?: (b: Board) => void): GameStat {
  const rng = mulberry32(seed);
  const b = new Board(mulberry32(seed * 7919 + 1));
  setup?.(b);
  let moves = 0, bonus = 0, lives = BALANCE.rescueStart, rescues = 0, maxSeen = b.getMaxTileValue();
  const check = new Int32Array(16);
  while (moves < 20000) {
    let d = policy(b, rng);
    if (!d && lives > 0) { b.rescue(); lives--; rescues++; d = policy(b, rng); }
    if (!d) break;
    const before = toCells(b);
    fastSlide(before, d, check);
    b.slide(d);
    const after = toCells(b);
    for (let i = 0; i < 16; i++) if (after[i] !== check[i]) throw new Error('fastSlide ≠ Board.slide');
    const s = b.spawnNextTile();
    if (s?.bonus) bonus++;
    moves++;
    const mx = b.getMaxTileValue();
    for (const g of BALANCE.rescueGates) if (mx >= g && maxSeen < g) lives++;
    maxSeen = Math.max(maxSeen, mx);
    if (b.isGameOver() && lives <= 0) break;
  }
  const c = toCells(b);
  let max = 0, score = 0;
  for (let i = 0; i < 16; i++) { if (c[i] > max) max = c[i]; score += tileScore(c[i]); }
  return { moves, maxTile: max, score, bonus, rescues };
}

function summarize(name: string, stats: GameStat[]) {
  const n = stats.length;
  const avg = (f: (s: GameStat) => number) => stats.reduce((a, s) => a + f(s), 0) / n;
  const pct = (v: number) => ((stats.filter(s => s.maxTile >= v).length / n) * 100).toFixed(1).padStart(5) + '%';
  const sorted = [...stats].sort((a, b) => a.score - b.score);
  const short = ((stats.filter(s => s.moves < 60).length / n) * 100).toFixed(1);
  console.log(
    `${name.padEnd(34)} 수 ${avg(s => s.moves).toFixed(0).padStart(5)} | 점수 중앙값 ${String(sorted[n >> 1].score).padStart(7)}` +
    ` | ≥48 ${pct(48)} ≥96 ${pct(96)} ≥192 ${pct(192)} ≥384 ${pct(384)} ≥768 ${pct(768)} ≥1536 ${pct(1536)}` +
    ` | 리스핀/판 ${avg(s => s.rescues ?? 0).toFixed(1)} | 60수 미만 종료 ${short}%`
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
const baseCap = JOKER_RULE.maxTarget;
const reset = () => { Object.assign(BALANCE, base); JOKER_RULE.maxTarget = baseCap; };

const MODE = process.argv[3] ?? 'all';
console.log(`\n=== THREES 밸런스 시뮬레이션 (${N}판씩, 고정 시드) ===\n`);
const set = (o: Partial<typeof BALANCE> & { cap?: number }) => () => { const { cap, ...rest } = o; Object.assign(BALANCE, rest); JOKER_RULE.maxTarget = cap ?? JOKER_RULE.maxTarget; };
if (MODE === 'scores') {
  // 최종 점수 분위수: BIG WIN 단계 기준 잡기용
  const players: [string, Policy][] = [['초보', novicePolicy], ['보통', noisy(0.3)], ['캐주얼', greedyPolicy]];
  const all: number[] = [];
  for (const [pn, pol] of players) {
    const st: GameStat[] = [];
    for (let g = 0; g < N; g++) st.push(playGame(pol, 5000 + g));
    const sc = st.map(x => x.score).sort((a, b) => a - b);
    all.push(...sc);
    const q = (p: number) => sc[Math.min(sc.length - 1, Math.floor(p * sc.length))];
    console.log(`${pn.padEnd(4)} p25 ${q(0.25)}  p50 ${q(0.5)}  p75 ${q(0.75)}  p90 ${q(0.9)}  p97 ${q(0.97)}  max ${sc[sc.length - 1]}`);
  }
  all.sort((a, b) => a - b);
  const q = (p: number) => all[Math.min(all.length - 1, Math.floor(p * all.length))];
  console.log(`전체 p25 ${q(0.25)}  p50 ${q(0.5)}  p75 ${q(0.75)}  p90 ${q(0.9)}  p97 ${q(0.97)}`);
}
if (MODE === 'variants') {
  const players: [string, Policy][] = [['초보', novicePolicy], ['보통', noisy(0.3)], ['캐주얼', greedyPolicy]];
  if (process.argv[4] === 'expert') players.push(['숙련', expertPolicy]);
  const variants: [string, Partial<typeof BALANCE> & { cap?: number }][] = [
    ['조커 1/7 (원래)', { jokerChance: 1 / 7 }],
    ['조커 3/28 (75%, 현재)', {}],
    ['조커 1/14 (50%)', { jokerChance: 1 / 14 }],
  ];







  for (const [vn, vo] of variants) {
    console.log(`\n— ${vn} —`);
    for (const [pn, pol] of players) run(`  ${pn}`, pol, N, set(vo), reset);
  }
}
if (MODE === 'skill' || MODE === 'all') {
  console.log('— 플레이어 실력별 (현재 설정) —');
  run('랜덤 입력', randomPolicy, N);
  run('초보 (단순 판단 + 실수 25%)', novicePolicy, N);
  run('보통 (1수 앞 + 실수 30%)', noisy(0.3), N);
  run('캐주얼 (1수 앞)', greedyPolicy, N);
  run('숙련 (2수 앞 + NEXT)', expertPolicy, Math.min(N, 200));
}
