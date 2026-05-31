const SCORE_KEY = 'threes_highscore';
const NAME_KEY  = 'threes_name';

export class SaveManager {
  loadHighScore(): number {
    const v = localStorage.getItem(SCORE_KEY);
    return v ? parseInt(v, 10) : 0;
  }
  saveHighScore(score: number): void {
    localStorage.setItem(SCORE_KEY, String(score));
  }
  loadName(): string {
    return localStorage.getItem(NAME_KEY) || '플레이어';
  }
  saveName(name: string): void {
    localStorage.setItem(NAME_KEY, name.trim() || '플레이어');
  }
}
