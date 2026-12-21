import type { Grid } from './Board';

export class ScoreManager {
  private score: number = 0;
  private highScore: number = 0;

  /** 타일 하나의 점수: 3→3, 6→9, 12→27 … (3의 거듭제곱) */
  calcMergeScore(resultValue: number): number {
    if (resultValue < 3) return 0;
    const n = Math.log2(resultValue / 3) + 1;
    return Math.round(Math.pow(3, n));
  }

  /** 원작 방식 점수: 현재 보드 위 모든 타일 점수의 합 (게임 오버 시 최종 점수와 동일) */
  boardScore(grid: Grid): number {
    let s = 0;
    for (const row of grid) for (const t of row) if (t) s += this.calcMergeScore(t.value);
    return s;
  }

  addScore(resultValue: number): void {
    this.score += this.calcMergeScore(resultValue);
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
  }

  setScore(v: number): void {
    this.score = v;
    if (v > this.highScore) this.highScore = v;
  }

  getScore(): number { return this.score; }
  getHighScore(): number { return this.highScore; }

  setHighScore(v: number): void { this.highScore = v; }

  reset(): void { this.score = 0; }
}
