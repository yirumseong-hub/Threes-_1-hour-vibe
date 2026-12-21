const SCORE_KEY = 'threes_highscore';
const NAME_KEY  = 'threes_name';

function get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function set(k: string, v: string): void { try { localStorage.setItem(k, v); } catch { /* 저장 불가 환경 */ } }

export class SaveManager {
  loadHighScore(): number {
    const v = get(SCORE_KEY);
    return v ? parseInt(v, 10) : 0;
  }
  saveHighScore(score: number): void {
    set(SCORE_KEY, String(score));
  }
  loadName(): string {
    return get(NAME_KEY) || '플레이어';
  }
  saveName(name: string): void {
    set(NAME_KEY, name.trim() || '플레이어');
  }
}
