export class TileMergeRules {
  canMerge(a: number, b: number): boolean {
    if (a === 1 && b === 2) return true;
    if (a === 2 && b === 1) return true;
    if (a === b && a >= 3) return true;
    return false;
  }

  mergeResult(a: number, b: number): number {
    return a + b;
  }
}
