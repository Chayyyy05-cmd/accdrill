export const STORAGE_KEY = 'accdrill_state_v1';

export function createDefaultProgress() {
  return {
    version: 1,
    streakDays: 0,
    bestStreakDays: 0,
    lastPracticeDate: null,
    totalPracticeSeconds: 0,
    dailySecondsByDate: {},
    caseProgress: {},
    bookmarks: []
  };
}

function getDefaultStorage() {
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return null;
}

export function loadProgress(storage = getDefaultStorage()) {
  const base = createDefaultProgress();
  if (!storage) return base;

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return base;

    return {
      version: 1,
      streakDays: Number.isFinite(parsed.streakDays) && parsed.streakDays >= 0 ? parsed.streakDays : 0,
      bestStreakDays:
        Number.isFinite(parsed.bestStreakDays) && parsed.bestStreakDays >= 0 ? parsed.bestStreakDays : 0,
      lastPracticeDate: typeof parsed.lastPracticeDate === 'string' ? parsed.lastPracticeDate : null,
      totalPracticeSeconds:
        Number.isFinite(parsed.totalPracticeSeconds) && parsed.totalPracticeSeconds >= 0
          ? parsed.totalPracticeSeconds
          : 0,
      dailySecondsByDate:
        parsed.dailySecondsByDate && typeof parsed.dailySecondsByDate === 'object'
          ? { ...parsed.dailySecondsByDate }
          : {},
      caseProgress:
        parsed.caseProgress && typeof parsed.caseProgress === 'object'
          ? { ...parsed.caseProgress }
          : {},
      bookmarks: Array.isArray(parsed.bookmarks)
        ? parsed.bookmarks.filter((id) => typeof id === 'string')
        : []
    };
  } catch {
    return base;
  }
}

export function saveProgress(progress, storage = getDefaultStorage()) {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function resetProgress(storage = getDefaultStorage()) {
  const fresh = createDefaultProgress();
  if (storage) {
    try {
      storage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage quota/security errors
    }
  }
  return fresh;
}

export function toggleBookmark(progress, caseId) {
  const set = new Set(progress.bookmarks || []);
  if (set.has(caseId)) set.delete(caseId);
  else set.add(caseId);
  return {
    ...progress,
    bookmarks: [...set]
  };
}
