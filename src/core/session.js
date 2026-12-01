export const DAILY_TARGET_SECONDS = 900; // 15 minutes

export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDurationMMSS(secondsInput) {
  const total = Math.max(0, Math.floor(Number(secondsInput) || 0));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function daysBetweenDateKeys(prevKey, nextKey) {
  if (!prevKey || !nextKey) return null;
  const [y1, m1, d1] = prevKey.split('-').map(Number);
  const [y2, m2, d2] = nextKey.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / 86400000);
}

function applyDailyStreak(progress, dateKey) {
  if (!dateKey) return { streakDays: progress.streakDays, bestStreakDays: progress.bestStreakDays, lastPracticeDate: progress.lastPracticeDate };
  if (!progress.lastPracticeDate) {
    const streakDays = 1;
    return {
      streakDays,
      bestStreakDays: Math.max(progress.bestStreakDays || 0, streakDays),
      lastPracticeDate: dateKey
    };
  }
  const diffDays = daysBetweenDateKeys(progress.lastPracticeDate, dateKey);
  if (diffDays === 0) {
    return {
      streakDays: Math.max(1, progress.streakDays || 1),
      bestStreakDays: Math.max(progress.bestStreakDays || 0, progress.streakDays || 1),
      lastPracticeDate: dateKey
    };
  }
  if (diffDays === 1) {
    const streakDays = (progress.streakDays || 0) + 1;
    return {
      streakDays,
      bestStreakDays: Math.max(progress.bestStreakDays || 0, streakDays),
      lastPracticeDate: dateKey
    };
  }
  if (diffDays > 1) {
    return {
      streakDays: 1,
      bestStreakDays: Math.max(progress.bestStreakDays || 0, 1),
      lastPracticeDate: dateKey
    };
  }
  return {
    streakDays: progress.streakDays,
    bestStreakDays: progress.bestStreakDays,
    lastPracticeDate: progress.lastPracticeDate
  };
}

export function recordPracticeTime(progress, { seconds = 0, dateKey = getLocalDateKey() } = {}) {
  const addSec = Math.max(0, Math.round(Number(seconds) || 0));
  if (addSec === 0) return progress;

  const prevDaily = progress.dailySecondsByDate?.[dateKey] || 0;
  const nextDaily = prevDaily + addSec;
  const streakUpdate =
    nextDaily >= 60 || progress.lastPracticeDate === dateKey
      ? applyDailyStreak(progress, dateKey)
      : {
          streakDays: progress.streakDays,
          bestStreakDays: progress.bestStreakDays,
          lastPracticeDate: progress.lastPracticeDate
        };

  return {
    ...progress,
    ...streakUpdate,
    totalPracticeSeconds: (progress.totalPracticeSeconds || 0) + addSec,
    dailySecondsByDate: {
      ...(progress.dailySecondsByDate || {}),
      [dateKey]: nextDaily
    }
  };
}

export function recordCaseAttempt(
  progress,
  { caseId, isCorrect, scorePct = 0, elapsedSeconds = 0, dateKey = getLocalDateKey() }
) {
  const prevCase = progress.caseProgress?.[caseId] || {
    attempts: 0,
    solved: false,
    needsReview: false,
    bestScore: 0,
    lastDate: null
  };

  const nextCase = {
    attempts: prevCase.attempts + 1,
    solved: Boolean(prevCase.solved || isCorrect),
    needsReview: !isCorrect,
    bestScore: Math.max(prevCase.bestScore || 0, scorePct),
    lastDate: dateKey
  };

  const addSec = Math.max(0, Math.round(Number(elapsedSeconds) || 0));
  const prevDaily = progress.dailySecondsByDate?.[dateKey] || 0;
  const streakUpdate = applyDailyStreak(progress, dateKey);

  return {
    ...progress,
    ...streakUpdate,
    totalPracticeSeconds: (progress.totalPracticeSeconds || 0) + addSec,
    dailySecondsByDate: {
      ...(progress.dailySecondsByDate || {}),
      [dateKey]: prevDaily + addSec
    },
    caseProgress: {
      ...(progress.caseProgress || {}),
      [caseId]: nextCase
    }
  };
}

export function buildDrillQueue(
  cases,
  progress,
  { categoryId = 'all', mode = 'daily', count = 6 } = {}
) {
  const cp = progress?.caseProgress || {};
  const bookmarks = new Set(progress?.bookmarks || []);

  let pool = cases;
  if (mode === 'category' && categoryId !== 'all') {
    pool = cases.filter((c) => c.categoryId === categoryId);
  } else if (mode === 'review') {
    const reviewItems = cases.filter((c) => cp[c.id]?.needsReview || bookmarks.has(c.id));
    pool = reviewItems.length > 0 ? reviewItems : cases;
  }

  const selected = [];
  const pickedIds = new Set();

  // 1. Due for review first (missed previously)
  const missed = pool.filter((c) => cp[c.id]?.needsReview);
  for (const item of missed) {
    if (selected.length >= count) break;
    selected.push(item);
    pickedIds.add(item.id);
  }

  // 2. Unseen/unsolved balanced across categories (prioritizing uncovered categories first)
  const categoryOrder = [...new Set(pool.map((c) => c.categoryId))];
  const buckets = new Map(
    categoryOrder.map((catId) => [
      catId,
      pool.filter((c) => c.categoryId === catId && !pickedIds.has(c.id) && !cp[c.id]?.solved)
    ])
  );

  // First pass: cover categories not yet represented in `selected`
  const coveredCategories = new Set(selected.map((c) => c.categoryId));
  for (const catId of categoryOrder) {
    if (selected.length >= count) break;
    if (coveredCategories.has(catId)) continue;
    const bucket = buckets.get(catId);
    if (bucket && bucket.length > 0) {
      const item = bucket.shift();
      selected.push(item);
      pickedIds.add(item.id);
      coveredCategories.add(catId);
    }
  }

  // Remaining passes: round-robin across all categories
  let addedInRound = true;
  while (selected.length < count && addedInRound) {
    addedInRound = false;
    for (const catId of categoryOrder) {
      if (selected.length >= count) break;
      const bucket = buckets.get(catId);
      if (bucket && bucket.length > 0) {
        const item = bucket.shift();
        selected.push(item);
        pickedIds.add(item.id);
        addedInRound = true;
      }
    }
  }

  // 3. Fill remaining slots with solved cases sorted by oldest lastDate
  if (selected.length < count) {
    const remainingSolved = pool
      .filter((c) => !pickedIds.has(c.id))
      .sort((a, b) => String(cp[a.id]?.lastDate || '').localeCompare(String(cp[b.id]?.lastDate || '')));
    for (const item of remainingSolved) {
      if (selected.length >= count) break;
      selected.push(item);
      pickedIds.add(item.id);
    }
  }

  return selected;
}

export function computeStats(cases, categories, progress, dateKey = getLocalDateKey()) {
  const cp = progress?.caseProgress || {};
  let solvedCount = 0;
  let reviewDueCount = 0;
  let attemptedCount = 0;
  let scoreSum = 0;

  for (const c of cases) {
    const entry = cp[c.id];
    if (!entry) continue;
    if (entry.solved) solvedCount += 1;
    if (entry.needsReview) reviewDueCount += 1;
    if (entry.attempts > 0) {
      attemptedCount += 1;
      scoreSum += entry.bestScore || 0;
    }
  }

  const todaySeconds = progress?.dailySecondsByDate?.[dateKey] || 0;
  const todayPct = Math.min(100, Math.round((todaySeconds / DAILY_TARGET_SECONDS) * 100));
  const accuracyPct = attemptedCount > 0 ? Math.round(scoreSum / attemptedCount) : 0;

  const categoryStats = categories.map((cat) => {
    const catCases = cases.filter((c) => c.categoryId === cat.id);
    const solved = catCases.filter((c) => cp[c.id]?.solved).length;
    const reviewDue = catCases.filter((c) => cp[c.id]?.needsReview).length;
    return {
      id: cat.id,
      number: cat.number,
      title: cat.title,
      shortTitle: cat.shortTitle,
      badge: cat.badge,
      description: cat.description,
      solved,
      reviewDue,
      total: catCases.length,
      pct: catCases.length > 0 ? Math.round((solved / catCases.length) * 100) : 0
    };
  });

  return {
    solvedCount,
    totalCases: cases.length,
    overallPct: cases.length > 0 ? Math.round((solvedCount / cases.length) * 100) : 0,
    reviewDueCount,
    bookmarkCount: (progress?.bookmarks || []).length,
    todaySeconds,
    todayTargetSeconds: DAILY_TARGET_SECONDS,
    todayPct,
    totalMinutes: Math.floor((progress?.totalPracticeSeconds || 0) / 60),
    streakDays: progress?.streakDays || 0,
    bestStreakDays: progress?.bestStreakDays || 0,
    accuracyPct,
    categoryStats
  };
}
