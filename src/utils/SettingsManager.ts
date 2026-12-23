export type FxLevel = 'low' | 'normal' | 'max';

const FX_KEY = 'threes_fx_level';
const MUTE_KEY = 'threes_muted';
const BEST_TILE_KEY = 'threes_best_tile';
const MUSIC_KEY = 'threes_music';
const TUTORIAL_KEY = 'threes_tutorial_done';

function safeGet(k: string): string | null {
  try { return localStorage.getItem(k); } catch { return null; }
}
function safeSet(k: string, v: string): void {
  try { localStorage.setItem(k, v); } catch { /* 저장 불가 환경 무시 */ }
}

export const Settings = {
  get fxLevel(): FxLevel {
    const v = safeGet(FX_KEY);
    if (v === 'low' || v === 'normal' || v === 'max') return v;
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    return reduce ? 'low' : 'normal';
  },
  set fxLevel(v: FxLevel) { safeSet(FX_KEY, v); },

  get muted(): boolean { return safeGet(MUTE_KEY) === '1'; },
  set muted(v: boolean) { safeSet(MUTE_KEY, v ? '1' : '0'); },

  get tutorialDone(): boolean { return safeGet(TUTORIAL_KEY) === '1'; },
  set tutorialDone(v: boolean) { safeSet(TUTORIAL_KEY, v ? '1' : '0'); },

  get musicOn(): boolean { return safeGet(MUSIC_KEY) !== '0'; },
  set musicOn(v: boolean) { safeSet(MUSIC_KEY, v ? '1' : '0'); },

  /** 지금까지 만든 가장 큰 타일 (첫 도달 의식 판단용) */
  get bestTile(): number { return parseInt(safeGet(BEST_TILE_KEY) ?? '0', 10) || 0; },
  set bestTile(v: number) { safeSet(BEST_TILE_KEY, String(v)); },
};

export const FX_LABEL: Record<FxLevel, string> = { low: 'FX · 약하게', normal: 'FX · 기본', max: 'FX · 뇌절' };
