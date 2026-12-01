import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultProgress,
  loadProgress,
  saveProgress,
  toggleBookmark
} from '../src/core/storage.js';
import {
  DAILY_TARGET_SECONDS,
  formatDurationMMSS,
  buildDrillQueue,
  recordCaseAttempt,
  recordPracticeTime,
  computeStats
} from '../src/core/session.js';
import { CASES, CATEGORIES } from '../src/data/cases.js';

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
}

test('loadProgress recovers safely from corrupted JSON and persists cleanly', () => {
  const broken = createMemoryStorage({ accdrill_state_v1: '{not-valid-json' });
  const fallback = loadProgress(broken);
  assert.equal(fallback.streakDays, 0);
  assert.deepEqual(fallback.caseProgress, {});

  const next = toggleBookmark(fallback, 'case-16');
  assert.deepEqual(next.bookmarks, ['case-16']);
  saveProgress(next, broken);
  const reloaded = loadProgress(broken);
  assert.deepEqual(reloaded.bookmarks, ['case-16']);
});

test('DAILY_TARGET_SECONDS is 900s (15 minutes) and formatDurationMMSS formats cleanly', () => {
  assert.equal(DAILY_TARGET_SECONDS, 900);
  assert.equal(formatDurationMMSS(900), '15:00');
  assert.equal(formatDurationMMSS(65), '01:05');
  assert.equal(formatDurationMMSS(0), '00:00');
});

test('buildDrillQueue prioritizes missed review cases and balances unseen cases across all 5 categories', () => {
  let progress = createDefaultProgress();
  progress = recordCaseAttempt(progress, {
    caseId: 'case-16',
    isCorrect: false,
    scorePct: 60,
    elapsedSeconds: 90,
    dateKey: '2026-12-01'
  });

  const dailyQueue = buildDrillQueue(CASES, progress, { mode: 'daily', count: 6 });
  assert.equal(dailyQueue.length, 6);
  assert.equal(dailyQueue[0].id, 'case-16', 'Missed case must appear first for spaced repetition');

  const categoriesCovered = new Set(dailyQueue.map((c) => c.categoryId));
  assert.equal(categoriesCovered.size, 5, 'Daily queue should span all 5 accounting categories');

  const payrollQueue = buildDrillQueue(CASES, progress, {
    mode: 'category',
    categoryId: 'cat-payroll',
    count: 10
  });
  assert.equal(payrollQueue.length, 10);
  assert.ok(payrollQueue.every((c) => c.categoryId === 'cat-payroll'));
});

test('recordCaseAttempt and recordPracticeTime maintain accurate streaks across consecutive and skipped days', () => {
  let p = createDefaultProgress();

  // Day 1: practice 2 cases
  p = recordCaseAttempt(p, {
    caseId: 'case-01',
    isCorrect: true,
    scorePct: 100,
    elapsedSeconds: 300,
    dateKey: '2026-12-01'
  });
  p = recordCaseAttempt(p, {
    caseId: 'case-02',
    isCorrect: true,
    scorePct: 100,
    elapsedSeconds: 600,
    dateKey: '2026-12-01'
  });
  assert.equal(p.streakDays, 1);
  assert.equal(p.dailySecondsByDate['2026-12-01'], 900);

  // Day 2 (consecutive): increments streak to 2
  p = recordCaseAttempt(p, {
    caseId: 'case-11',
    isCorrect: true,
    scorePct: 100,
    elapsedSeconds: 200,
    dateKey: '2026-12-02'
  });
  assert.equal(p.streakDays, 2);
  assert.equal(p.bestStreakDays, 2);

  // Day 5 (skipped Dec 3 & Dec 4): streak resets to 1, bestStreak stays 2
  p = recordPracticeTime(p, { seconds: 120, dateKey: '2026-12-05' });
  assert.equal(p.streakDays, 1);
  assert.equal(p.bestStreakDays, 2);

  const stats = computeStats(CASES, CATEGORIES, p, '2026-12-05');
  assert.equal(stats.solvedCount, 3);
  assert.equal(stats.totalCases, 50);
  assert.equal(stats.todaySeconds, 120);
  assert.equal(stats.categoryStats.length, 5);
  assert.equal(stats.categoryStats[0].solved, 2);
});
