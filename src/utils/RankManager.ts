export interface RankEntry {
  name: string;
  score: number;
  timestamp: number; // 타임스탬프: 동점 시 먼저 갱신된 이력이 우선
}

const KEY = 'threes_ranking';
const MIGRATED_X100 = 'threes_rank_migrated_x100';   // (이전 보정) 이 표시가 있으면 모든 기록이 ×100 체계
const MIGRATED_RAW = 'threes_rank_raw_v2';
/** ×100 시절에 기록된 이름: 원점수 체계로 되돌릴 때 이 기록만 ÷100 */
const X100_ERA_NAMES = ['호계동'];
const HIGH_KEY = 'threes_highscore';

export class RankManager {
  /**
   * 1회성 보정: 최종 점수가 원점수(카드 점수 합)로 돌아오면서 랭킹 단위를 맞춘다.
   *  - 예전 ×100 보정이 이미 돈 브라우저: 모든 기록이 ×100 체계 → 전부 ÷100
   *  - 아니면: ×100 시절 기록('호계동')만 ÷100
   * 최고 점수(BEST)는 보정된 랭킹 1위 점수로 맞춘다. 같은 브라우저에서 두 번 실행되지 않는다.
   */
  static migrateToRaw(): void {
    try {
      if (localStorage.getItem(MIGRATED_RAW)) return;
      const all = this.load();
      const allX100 = !!localStorage.getItem(MIGRATED_X100);
      for (const e of all) {
        if (allX100 || X100_ERA_NAMES.includes(e.name.trim())) e.score = Math.round(e.score / 100);
      }
      all.sort((a, b) => b.score - a.score || a.timestamp - b.timestamp);
      this.persist(all);
      if (all.length) localStorage.setItem(HIGH_KEY, String(all[0].score));
      localStorage.setItem(MIGRATED_RAW, '1');
    } catch { /* 저장 불가 환경 */ }
  }

  static load(): RankEntry[] {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); }
    catch { return []; }
  }

  private static persist(entries: RankEntry[]): void {
    try { localStorage.setItem(KEY, JSON.stringify(entries)); } catch { /* 저장 불가 환경 */ }
  }

  // 점수 내림차순, 동점이면 timestamp 오름차순 (먼저 갱신 우선)
  static getTop(n = 10): RankEntry[] {
    return this.load()
      .sort((a, b) => b.score - a.score || a.timestamp - b.timestamp)
      .slice(0, n);
  }

  static submit(name: string, score: number): void {
    if (score <= 0) return;
    const all = this.load();
    all.push({ name, score, timestamp: Date.now() });
    this.persist(
      all
        .sort((a, b) => b.score - a.score || a.timestamp - b.timestamp)
        .slice(0, 100)
    );
  }
}
