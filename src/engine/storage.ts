import { SaveState } from '../types/bwc';

const STORAGE_KEY = 'bwc_review_ia_save_v1';

export function createInitialSave(): SaveState {
  return {
    version: 1,
    hasActiveCareer: false,
    currentShift: 1,
    metrics: {
      supervisor: 64,
      trust: 62,
      union: 24,
    },
    focus: 100,
    totalPay: 0,
    completedCases: {},
    shiftStartTimestamps: {},
    shiftBacklog: 0,
    unlockedEndings: [],
    archive: [],
    settings: {
      muted: false,
      volume: 0.65,
      highContrast: false,
      reducedMotion: false,
    },
  };
}

export function loadSaveState(): SaveState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSave();
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const base = createInitialSave();
    return {
      ...base,
      ...parsed,
      metrics: { ...base.metrics, ...(parsed.metrics ?? {}) },
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      completedCases: parsed.completedCases ?? {},
      shiftStartTimestamps: parsed.shiftStartTimestamps ?? {},
      unlockedEndings: parsed.unlockedEndings ?? [],
      archive: parsed.archive ?? [],
    };
  } catch {
    return createInitialSave();
  }
}

export function saveStateToStorage(state: SaveState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}
