/** 조커(★): 어떤 카드와도 합쳐지는 와일드 카드. 값 -1로 표현한다. */
export const WILD = -1;
/** 조커가 합칠 수 있는 최대 카드 값 (상한 없음: 큰 카드도 두 배 → 큰 숫자까지 시원하게) */
export const JOKER_RULE = { maxTarget: Number.MAX_SAFE_INTEGER };

export class TileMergeRules {
  canMerge(a: number, b: number): boolean {
    if (a === WILD || b === WILD) {
      if (a === b) return false;                            // 조커끼리는 불가
      return (a === WILD ? b : a) <= JOKER_RULE.maxTarget;
    }
    if (a === 1 && b === 2) return true;
    if (a === 2 && b === 1) return true;
    if (a === b && a >= 3) return true;
    return false;
  }

  mergeResult(a: number, b: number): number {
    if (a === WILD || b === WILD) {
      const other = a === WILD ? b : a;
      return other <= 2 ? 3 : other * 2;                    // 1·2와 만나면 3, 나머지는 두 배
    }
    return a + b;
  }
}
