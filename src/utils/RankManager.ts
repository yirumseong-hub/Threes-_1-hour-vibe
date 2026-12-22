export interface RankEntry {
  name: string;
  score: number;
  timestamp: number; // 타임스탬프: 동점 시 먼저 갱신된 이력이 우선
}

const KEY = 'threes_ranking';
const MIGRATED_X100 = 'threes_rank_migrated_x100';
/** ×100 점수 체계 이전 기록 보정에서 제외할 이름 (이미 새 체계로 기록됨) */
const KEEP_AS_IS = ['호계동'];

export class RankManager {
  /**
   * 1회성 보정: 최종 점수가 ×100 체계로 바뀌기 전 기록을 새 체계로 맞춘다.
   * '호계동' 기록은 그대로 두고 나머지 점수만 ×100. 같은 브라우저에서 두 번 실행되지 않는다.
   */
  static migrateX100(): void {
    try {
      if (localStorage.getItem(MIGRATED_X100)) return;
      const all = this.load();
      for (const e of all) if (!KEEP_AS_IS.includes(e.name.trim())) e.score *= 100;
      this.persist(all.sort((a, b) => b.score - a.score || a.timestamp - b.timestamp));
      localStorage.setItem(MIGRATED_X100, '1');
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
