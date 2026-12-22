export interface RankEntry {
  name: string;
  score: number;
  timestamp: number; // 타임스탬프: 동점 시 먼저 갱신된 이력이 우선
}

const KEY = 'threes_ranking';
const RESET_FLAG = 'threes_rank_reset_v2';   // 초기화할 때마다 번호를 올린다
const HIGH_KEY = 'threes_highscore';

export class RankManager {
  /**
   * 1회성 랭킹 초기화 (점수 체계 변경에 따른 정리).
   * 랭킹과 최고 점수(BEST)를 비운다. 같은 브라우저에서는 한 번만 실행된다.
   */
  static resetOnce(): void {
    try {
      if (localStorage.getItem(RESET_FLAG)) return;
      localStorage.removeItem(KEY);
      localStorage.removeItem(HIGH_KEY);
      localStorage.setItem(RESET_FLAG, '1');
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
