// 규칙 단위 테스트: npm run test:rules
import { Board, Direction, WILD } from '../src/systems/Board';

let fail = 0, pass = 0;
function vals(b: Board): number[][] { return b.getGrid().map(r => r.map(t => (t ? t.value : 0))); }
function eq(a: unknown, b: unknown, msg: string) {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (ok) pass++; else { fail++; console.error(`✗ ${msg}\n  expected ${JSON.stringify(b)}\n  got      ${JSON.stringify(a)}`); }
}
function row(line: number[], dir: Direction): number[] {
  const b = new Board(() => 0.5);
  b.setValues([line, [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  b.slide(dir);
  return vals(b)[0];
}

// 1칸만 이동
eq(row([0, 0, 0, 3], 'left'), [0, 0, 3, 0], '빈 줄에서도 1칸만 이동');
eq(row([0, 3, 3, 0], 'left'), [3, 3, 0, 0], '이동만 일어나면 합체 안 함');
eq(row([1, 2, 0, 0], 'left'), [3, 0, 0, 0], '1+2=3');
eq(row([2, 1, 0, 0], 'left'), [3, 0, 0, 0], '2+1=3');
eq(row([1, 1, 0, 0], 'left'), [1, 1, 0, 0], '1+1 불가 → 안 움직임');
eq(row([2, 2, 3, 0], 'left'), [2, 2, 3, 0], '2+2 불가, 2/3도 불가 → 막힌 줄');
eq(row([3, 3, 3, 0], 'left'), [6, 3, 0, 0], '한 줄에 합체는 1번');
eq(row([6, 3, 3, 3], 'left'), [6, 6, 3, 0], '벽 쪽부터 첫 지점에서만 밀림');
eq(row([1, 1, 2, 0], 'left'), [1, 3, 0, 0], '1,1 막힘 → 다음 지점 1+2');
eq(row([3, 3, 0, 0], 'right'), [0, 3, 3, 0], '오른쪽 1칸');
eq(row([0, 0, 3, 3], 'right'), [0, 0, 0, 6], '오른쪽 합체');
eq(row([12, 12, 12, 12], 'left'), [24, 12, 12, 0], '같은 수 3 이상 합체');

// 이동 없으면 false, 스폰 없음
{
  const b = new Board(() => 0.5);
  b.setValues([[3, 6, 3, 6], [6, 3, 6, 3], [3, 6, 3, 6], [6, 3, 6, 3]]);
  eq(b.slide('left'), false, '움직일 수 없으면 false');
  eq(b.spawnNextTile(), null, '이동 없으면 스폰 없음');
  eq(b.isGameOver(), true, '체커보드 → 게임 오버');
}

// 스폰 위치: 밀린 줄의 반대편 가장자리
for (const [dir, check] of [
  ['left', (r: number, c: number) => c === 3],
  ['right', (r: number, c: number) => c === 0],
  ['up', (r: number, c: number) => r === 3],
  ['down', (r: number, c: number) => r === 0],
] as [Direction, (r: number, c: number) => boolean][]) {
  for (let k = 0; k < 200; k++) {
    const b = new Board();
    if (!b.slide(dir)) continue;
    const moved = [...b.lastMove!.movedLines];
    const s = b.spawnNextTile()!;
    const line = dir === 'left' || dir === 'right' ? s.r : s.c;
    if (!check(s.r, s.c) || !moved.includes(line)) { eq([s.r, s.c], 'edge of moved line', `${dir} 스폰 위치`); break; }
  }
  pass++;
}

// 덱: 12장마다 1·2·3 각각 4장
{
  const b = new Board();
  const seen: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
  // 시작 9장을 뽑은 뒤라 덱 경계를 맞추기 위해 새 덱부터 집계하지 않고 충분히 많이 뽑아 비율만 확인
  for (let i = 0; i < 1200; i++) { seen[(b as any).fromDeck()]++; }
  const ok = Math.abs(seen[1] - 400) <= 4 && Math.abs(seen[2] - 400) <= 4 && Math.abs(seen[3] - 400) <= 4;
  eq(ok, true, `덱 비율 1/2/3 = ${seen[1]}/${seen[2]}/${seen[3]}`);
}

// 합체 이벤트 기록
{
  const b = new Board(() => 0.5);
  b.setValues([[1, 2, 0, 0], [3, 3, 0, 0], [0, 0, 0, 0], [48, 48, 0, 0]]);
  b.slide('left');
  eq(b.lastMove!.merges.map(m => m.value), [3, 6, 96], '합체 이벤트 기록');
}

// 조커
eq(row([WILD, 1, 0, 0], 'left'), [3, 0, 0, 0], '조커 + 1 = 3');
eq(row([2, WILD, 0, 0], 'left'), [3, 0, 0, 0], '2 + 조커 = 3');
eq(row([WILD, 24, 0, 0], 'left'), [48, 0, 0, 0], '조커 + 24 = 48');
eq(row([WILD, 768, 0, 0], 'left'), [1536, 0, 0, 0], '조커 + 768 = 1536 (상한 없음)');
eq(row([WILD, WILD, 0, 0], 'left'), [WILD, WILD, 0, 0], '조커끼리는 불가');
{
  const b = new Board(() => 0.5);
  b.setValues([[WILD, 6, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  b.slide('left');
  eq(b.lastMove!.merges[0].joker, true, '조커 합체 표시');
}
// 리스핀
{
  const b = new Board(() => 0.5);
  b.setValues([[3, 6, 3, 6], [6, 3, 6, 1], [3, 6, 2, 6], [6, 1, 6, 3]]);
  eq(b.isGameOver(), true, '막힌 판');
  const removed = b.rescue();
  eq(removed.length, 8, '하트 소모: 1·2·3 전부 제거 (3×5, 1×2, 2×1)');
  eq(removed.every(t => t.value <= 3), true, '1·2·3만 제거');
  eq(b.isGameOver(), false, '하트 소모 후 다시 움직일 수 있음');
  const b2 = new Board(() => 0.5);
  b2.setValues([[12, 6, 12, 6], [6, 12, 6, 12], [12, 6, 12, 6], [6, 12, 6, 24]]);
  eq(b2.rescue().length, 3, '1·2·3이 없으면 가장 작은 카드 3장 제거');
}

// 하트 소모: 최고 카드 비례 정리 (최고 768 → 24 이하 전부)
{
  const b = new Board(() => 0.5);
  b.setValues([[768, 24, 48, 12], [6, 96, 3, 192], [24, 48, 6, 384], [1, 2, 96, 48]]);
  eq(b.clearLimit(), 24, '최고 768 → 기준 24');
  const removed = b.rescue();
  eq(removed.every(t => t.value <= 24) && removed.length === 8, true, '24 이하 8장 정리');
  eq(b.getGrid().flat().filter(Boolean).every(t => t!.value > 24), true, '25 이상만 남음');
}

console.log(`\n규칙 테스트: ${pass} 통과, ${fail} 실패`);
if (fail) process.exit(1);
