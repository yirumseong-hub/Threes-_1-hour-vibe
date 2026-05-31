export class ScoreManager {
  private score: number = 0;
  private highScore: number = 0;

  calcMergeScore(resultValue: number): number {
    if (resultValue < 3) return 0;
    const n = Math.log2(resultValue / 3) + 1;
    return Math.pow(3, n);
  }

  addScore(resultValue: number): void {
    this.score += this.calcMergeScore(resultValue);
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
  }

  getScore(): number { return this.score; }
  getHighScore(): number { return this.highScore; }

  setHighScore(v: number): void { this.highScore = v; }

  reset(): void { this.score = 0; }
}
