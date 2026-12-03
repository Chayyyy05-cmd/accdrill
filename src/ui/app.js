import { ACCOUNTS, getAccountByCode } from '../data/accounts.js';
import { CATEGORIES, CASES, getCaseById, getCategoryById } from '../data/cases.js';
import {
  parseBaht,
  formatBaht,
  evaluateMathExpression,
  computeThaiTaxQuick
} from '../core/calculator.js';
import { summarizeLines, evaluateJournalSubmission } from '../core/evaluator.js';
import {
  escapeHtml,
  renderScenarioWithChips,
  computeBalanceMeter,
  applyScenarioChipToCalculator
} from '../core/scenario-chips.js';
import {
  DAILY_TARGET_SECONDS,
  getLocalDateKey,
  formatDurationMMSS,
  buildDrillQueue,
  recordCaseAttempt,
  recordPracticeTime,
  computeStats
} from '../core/session.js';
import {
  loadProgress,
  saveProgress,
  resetProgress,
  toggleBookmark
} from '../core/storage.js';

const THEME_KEY = 'accdrill_theme_v1';

const state = {
  progress: loadProgress(),
  activeView: 'drill',
  queue: [],
  queueIndex: 0,
  currentCaseId: null,
  rows: [],
  lastFocusedRowIndex: 0,
  evaluation: null,
  timerRunning: false,
  sessionRemainingSeconds: DAILY_TARGET_SECONDS,
  caseElapsedSeconds: 0,
  milestoneNotifiedToday: false,
  desktopCalcCollapsed: false,
  deferredInstallPrompt: null
};

function isDesktopWorkbench() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(min-width: 960px)').matches);
}

function showToast(message) {
  const el = document.getElementById('toast-banner');
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  clearTimeout(showToast._tid);
  showToast._tid = setTimeout(() => {
    el.hidden = true;
  }, 3200);
}

function syncDrawerAria() {
  const hintDrawer = document.getElementById('hint-drawer');
  const calcDrawer = document.getElementById('calc-drawer');
  const hintBtn = document.getElementById('toggle-hint-btn');
  const calcBtn = document.getElementById('toggle-calc-btn');
  if (hintBtn && hintDrawer) {
    hintBtn.setAttribute('aria-expanded', String(!hintDrawer.hidden));
  }
  if (calcBtn && calcDrawer) {
    calcBtn.setAttribute('aria-expanded', String(!calcDrawer.hidden));
  }
}

function inferInitialSide(accountCode) {
  const acc = getAccountByCode(accountCode);
  if (!acc) return 'Dr';
  if (
    acc.type === 'liability' ||
    acc.type === 'equity' ||
    acc.type === 'revenue' ||
    acc.type === 'contra-asset'
  ) {
    return 'Cr';
  }
  return 'Dr';
}

function createInitialRowsForCase(caseItem, { withScaffoldSides = false } = {}) {
  const count = Math.max(2, caseItem.solution.length);
  return Array.from({ length: count }, (_, i) => ({
    side: withScaffoldSides
      ? caseItem.solution[i]?.side || 'Cr'
      : i === count - 1
      ? 'Cr'
      : 'Dr',
    accountCode: '',
    amount: ''
  }));
}

function getCurrentCase() {
  return getCaseById(state.currentCaseId) || CASES[0];
}

/* ---------- Theme ---------- */
function applyThemeMetaColor(theme) {
  const meta = document.getElementById('meta-theme-color');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#0C120E' : '#163300');
  }
}

function initTheme() {
  let active = document.documentElement.dataset.theme || 'light';
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') {
      active = saved;
      document.documentElement.dataset.theme = saved;
    }
  } catch {
    // ignore storage restriction
  }
  applyThemeMetaColor(active);
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  applyThemeMetaColor(next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // ignore
  }
  showToast(
    next === 'dark'
      ? 'สลับเป็นโหมดมืด Deep Forest ถนอมสายตา'
      : 'สลับเป็นโหมดสว่าง FinTech Sage'
  );
}

/* ---------- 15-Minute Session Timer ---------- */
let timerInterval = null;
let unsavedTickBuffer = 0;

function syncSessionRemainingFromToday() {
  const todaySec = state.progress.dailySecondsByDate?.[getLocalDateKey()] || 0;
  const remaining = Math.max(0, DAILY_TARGET_SECONDS - todaySec);
  state.sessionRemainingSeconds = remaining > 0 ? remaining : DAILY_TARGET_SECONDS;
  state.milestoneNotifiedToday = todaySec >= DAILY_TARGET_SECONDS;
}

function renderTimerPill() {
  const btn = document.getElementById('header-timer-btn');
  const icon = document.getElementById('timer-icon');
  const digits = document.getElementById('timer-digits');
  if (!btn || !icon || !digits) return;

  btn.classList.toggle('is-running', state.timerRunning);
  btn.setAttribute('aria-pressed', String(state.timerRunning));
  icon.textContent = state.timerRunning ? '⏸' : '▶';
  digits.textContent = formatDurationMMSS(state.sessionRemainingSeconds);
}

function startTimer() {
  if (state.timerRunning) return;
  state.timerRunning = true;
  renderTimerPill();

  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    if (document.hidden) return;
    state.caseElapsedSeconds += 1;
    unsavedTickBuffer += 1;

    if (state.sessionRemainingSeconds > 0) {
      state.sessionRemainingSeconds -= 1;
    }

    if (unsavedTickBuffer >= 5) {
      flushPracticeBuffer();
    }

    if (state.sessionRemainingSeconds === 0 && !state.milestoneNotifiedToday) {
      flushPracticeBuffer();
      state.milestoneNotifiedToday = true;
      showToast('🎉 ยอดเยี่ยม! คุณฝึกบัญชีครบเป้าหมาย 15 นาทีของวันนี้แล้ว!');
    }

    renderTimerPill();
  }, 1000);
}

function pauseTimer() {
  state.timerRunning = false;
  clearInterval(timerInterval);
  flushPracticeBuffer();
  renderTimerPill();
}

function flushPracticeBuffer() {
  if (unsavedTickBuffer <= 0) return;
  const delta = unsavedTickBuffer;
  unsavedTickBuffer = 0;
  state.progress = recordPracticeTime(state.progress, {
    seconds: delta,
    dateKey: getLocalDateKey()
  });
  saveProgress(state.progress);
  renderHeaderAndHabitStats();
}

/* ---------- Queue & Case Loading ---------- */
function startQueue(mode = 'daily', categoryId = 'all', count = 6) {
  const queue = buildDrillQueue(CASES, state.progress, { mode, categoryId, count });
  state.queue = queue;
  state.queueIndex = 0;
  loadCaseIntoStudio(queue[0]?.id || CASES[0].id);
}

function resetCalculatorPrompt() {
  const calcInput = document.getElementById('calc-expression-input');
  const calcOut = document.getElementById('calc-result-output');
  if (calcInput) calcInput.value = '';
  if (calcOut) {
    calcOut.textContent =
      'แตะตัวเลขในโจทย์หรือพิมพ์ยอดตั้งต้น แล้วกดปุ่มลัดภาษีเพื่อส่งตัวเลขลงบรรทัดบัญชี';
  }
}

function loadCaseIntoStudio(caseId, { autoStartTimer = false } = {}) {
  const caseItem = getCaseById(caseId) || CASES[0];
  state.currentCaseId = caseItem.id;
  state.rows = createInitialRowsForCase(caseItem);
  state.lastFocusedRowIndex = 0;
  state.evaluation = null;
  state.caseElapsedSeconds = 0;

  const qIdx = state.queue.findIndex((c) => c.id === caseItem.id);
  if (qIdx >= 0) {
    state.queueIndex = qIdx;
  } else {
    state.queue = [caseItem, ...state.queue.slice(0, 5)];
    state.queueIndex = 0;
  }

  document.getElementById('hint-drawer').hidden = true;
  document.getElementById('calc-drawer').hidden = isDesktopWorkbench()
    ? state.desktopCalcCollapsed
    : true;
  document.getElementById('feedback-panel').hidden = true;
  document.getElementById('next-case-btn').hidden = true;
  syncDrawerAria();
  resetCalculatorPrompt();

  if (autoStartTimer) startTimer();

  renderAll();
}

/* ---------- Rendering ---------- */
function renderHeaderAndHabitStats() {
  const stats = computeStats(CASES, CATEGORIES, state.progress, getLocalDateKey());

  document.getElementById('streak-count-text').textContent = String(stats.streakDays);
  document.getElementById('nav-library-badge').textContent = `${stats.solvedCount}/${stats.totalCases}`;

  const todayMins = (stats.todaySeconds / 60)
    .toFixed(stats.todaySeconds % 60 >= 30 ? 1 : 0)
    .replace(/\.0$/, '');
  document.getElementById('today-minutes-label').textContent = `${todayMins} / 15 นาที`;
  document.getElementById(
    'mastery-summary-label'
  ).textContent = `ผ่านแล้ว ${stats.solvedCount} / ${stats.totalCases} เคส`;
  document.getElementById('today-progress-fill').style.width = `${stats.todayPct}%`;
  const track = document.getElementById('today-progress-track');
  if (track) {
    track.setAttribute('aria-valuenow', String(stats.todayPct));
  }
  document.getElementById('review-due-count').textContent = String(stats.reviewDueCount);
}

function renderQueueBar() {
  const container = document.getElementById('queue-dots-container');
  const cp = state.progress.caseProgress || {};
  container.innerHTML = state.queue
    .map((c, idx) => {
      const entry = cp[c.id];
      const classes = ['queue-dot'];
      const isCurrent = c.id === state.currentCaseId;
      if (isCurrent) classes.push('is-current');
      else if (entry?.needsReview) classes.push('is-review');
      else if (entry?.solved) classes.push('is-solved');
      return `<button type="button" class="${classes.join(' ')}" data-queue-idx="${idx}" ${
        isCurrent ? 'aria-current="step"' : ''
      } title="${escapeHtml(c.title)}">${idx + 1}</button>`;
    })
    .join('');

  const isBookmarked = (state.progress.bookmarks || []).includes(state.currentCaseId);
  const bmBtn = document.getElementById('bookmark-case-btn');
  bmBtn.setAttribute('aria-pressed', String(isBookmarked));
  bmBtn.textContent = isBookmarked ? '★ เก็บไว้ทบทวนแล้ว' : '☆ เก็บไว้ทบทวน';
}

function renderVoucher() {
  const c = getCurrentCase();
  const cat = getCategoryById(c.categoryId);
  const diffMap = {
    easy: { label: 'ง่าย', cls: 'badge-diff badge-easy' },
    medium: { label: 'กลาง', cls: 'badge-diff badge-medium' },
    hard: { label: 'ท้าทาย', cls: 'badge-diff badge-hard' }
  };
  const diff = diffMap[c.difficulty] || diffMap.easy;
  const numericOrder = CASES.findIndex((x) => x.id === c.id) + 1;

  document.getElementById('case-doc-type').textContent = c.docType;
  document.getElementById('case-doc-no').textContent = c.docNo;
  document.getElementById('case-date').textContent = c.date;
  document.getElementById('case-category-badge').textContent = cat
    ? `หมวด ${cat.number} · ${cat.badge}`
    : '';

  const diffEl = document.getElementById('case-difficulty-badge');
  diffEl.className = diff.cls;
  diffEl.textContent = diff.label;

  document.getElementById('case-title-heading').textContent = c.title;
  document.getElementById('case-scenario-text').innerHTML = renderScenarioWithChips(c.scenario);
  document.getElementById('case-hint-text').textContent = c.hint;
  document.getElementById('case-number-indicator').textContent = `เคสที่ ${String(
    numericOrder
  ).padStart(2, '0')} / 50`;
}

function renderAccountPool() {
  const c = getCurrentCase();
  const usedSet = new Set(state.rows.map((r) => r.accountCode).filter(Boolean));
  const poolEl = document.getElementById('account-chip-pool');

  poolEl.innerHTML = c.accountChoices
    .map((code) => {
      const acc = getAccountByCode(code);
      const isUsed = usedSet.has(code);
      return `<button type="button" class="account-chip ${
        isUsed ? 'is-used' : ''
      }" data-pick-account="${code}" aria-pressed="${isUsed}">
        <span class="chip-code">${code}</span>
        <span>${escapeHtml(acc?.name || code)}${isUsed ? ' ✓' : ''}</span>
      </button>`;
    })
    .join('');
}

function renderJournalRows() {
  const c = getCurrentCase();
  const container = document.getElementById('journal-rows-container');
  const feedbackByIndex = new Map(
    (state.evaluation?.lineFeedback || []).map((fb) => [fb.index, fb.status])
  );

  container.innerHTML = state.rows
    .map((row, idx) => {
      const status = feedbackByIndex.get(idx);
      const rowClasses = ['journal-row'];
      if (row.side === 'Cr') rowClasses.push('is-cr');
      if (status) rowClasses.push(`status-${status}`);
      const isDr = row.side === 'Dr';

      const optionsHtml = [
        `<option value="">— เลือกชื่อบัญชี —</option>`,
        ...c.accountChoices.map((code) => {
          const acc = getAccountByCode(code);
          const selected = row.accountCode === code ? 'selected' : '';
          return `<option value="${code}" ${selected}>${code} · ${escapeHtml(
            acc?.name || code
          )}</option>`;
        })
      ].join('');

      return `
        <div class="${rowClasses.join(' ')}" data-row-index="${idx}">
          <div class="side-toggle" role="group" aria-label="เลือกด้านเดบิตหรือเครดิต บรรทัดที่ ${idx + 1}">
            <button type="button" class="side-btn ${
              isDr ? 'active-dr' : ''
            }" data-action="set-side" data-side="Dr" data-idx="${idx}" aria-pressed="${isDr}">Dr.</button>
            <button type="button" class="side-btn ${
              !isDr ? 'active-cr' : ''
            }" data-action="set-side" data-side="Cr" data-idx="${idx}" aria-pressed="${!isDr}">Cr.</button>
          </div>
          <select class="account-select" data-action="select-account" data-idx="${idx}" aria-label="ชื่อบัญชีบรรทัดที่ ${
            idx + 1
          }">
            ${optionsHtml}
          </select>
          <input
            type="text"
            inputmode="decimal"
            class="amount-input"
            data-action="input-amount"
            data-idx="${idx}"
            placeholder="จำนวนเงิน (บาท)"
            value="${escapeHtml(row.amount)}"
            aria-label="จำนวนเงินบาทบรรทัดที่ ${idx + 1}"
          />
          <button
            type="button"
            class="remove-row-btn"
            data-action="remove-row"
            data-idx="${idx}"
            title="ลบบรรทัดนี้"
            aria-label="ลบบรรทัดที่ ${idx + 1}"
          >×</button>
        </div>
      `;
    })
    .join('');

  renderBalanceSummary();
}

function renderBalanceSummary() {
  const { totalDr, totalCr, diff, isBalanced } = summarizeLines(state.rows);
  const meter = computeBalanceMeter(totalDr, totalCr);

  document.getElementById('sum-dr-text').textContent = formatBaht(totalDr);
  document.getElementById('sum-cr-text').textContent = formatBaht(totalCr);

  const drBar = document.getElementById('balance-meter-dr');
  const crBar = document.getElementById('balance-meter-cr');
  const barCard = document.getElementById('balance-bar-card');
  if (drBar && crBar) {
    drBar.style.width = `${meter.drPct}%`;
    crBar.style.width = `${meter.crPct}%`;
  }
  if (barCard) {
    barCard.classList.toggle('is-balanced', meter.isBalanced);
  }

  const pill = document.getElementById('balance-status-pill');
  if (meter.isEmpty) {
    pill.className = 'balance-status unbalanced';
    pill.textContent = 'รอระบุจำนวนเงิน';
  } else if (isBalanced) {
    pill.className = 'balance-status balanced';
    pill.textContent = '⚖️ เดบิต = เครดิต สมดุลเป๊ะ';
  } else {
    pill.className = 'balance-status unbalanced';
    pill.textContent = `ผลต่าง ${formatBaht(diff)} ฿`;
  }
}

function renderFeedbackPanel(c, evalResult, { revealedOnly = false } = {}) {
  const panel = document.getElementById('feedback-panel');
  const banner = document.getElementById('feedback-banner');
  const summaryEl = document.getElementById('feedback-summary-text');
  const scoreEl = document.getElementById('feedback-score-badge');
  const diagList = document.getElementById('feedback-diag-list');

  panel.hidden = false;
  document.getElementById('next-case-btn').hidden = false;

  if (revealedOnly) {
    banner.className = 'feedback-banner retry';
    summaryEl.textContent =
      'เปิดดูเฉลยละเอียด — ระบบจัดเคสนี้เข้าคิวทบทวนซ้ำในรอบถัดไปให้อัตโนมัติ';
    scoreEl.textContent = 'โหมดศึกษาเฉลย';
    diagList.innerHTML = '';
  } else {
    banner.className = `feedback-banner ${evalResult.isCorrect ? 'pass' : 'retry'}`;
    summaryEl.textContent = evalResult.isCorrect
      ? `✓ ${evalResult.summaryMessage}`
      : `⚠ ${evalResult.summaryMessage}`;
    scoreEl.textContent = `คะแนน ${evalResult.scorePct}%`;

    const notes = [];
    for (const fb of evalResult.lineFeedback) {
      if (fb.status !== 'correct') notes.push(fb.message);
    }
    for (const miss of evalResult.missingLines) {
      notes.push(
        `ยังขาดรายการด้าน ${miss.side}. บัญชี "${miss.accountCode} ${miss.accountName}" จำนวน ${formatBaht(
          miss.amount
        )} บาท`
      );
    }
    diagList.innerHTML = notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('');
  }

  let sumDr = 0;
  let sumCr = 0;
  const rowsHtml = c.solution
    .map((line) => {
      const acc = getAccountByCode(line.accountCode);
      if (line.side === 'Dr') sumDr += line.amount;
      else sumCr += line.amount;
      return `
        <tr>
          <td class="${line.side === 'Cr' ? 'cr-indent' : ''}">
            <span class="mono">${line.accountCode}</span> · ${escapeHtml(acc?.name || line.accountCode)}
          </td>
          <td class="num-col">${line.side === 'Dr' ? formatBaht(line.amount) : '—'}</td>
          <td class="num-col">${line.side === 'Cr' ? formatBaht(line.amount) : '—'}</td>
        </tr>
      `;
    })
    .join('');

  document.getElementById('canonical-solution-tbody').innerHTML =
    rowsHtml +
    `<tr class="total-row">
      <td>รวมทั้งสิ้น</td>
      <td class="num-col">${formatBaht(sumDr)}</td>
      <td class="num-col">${formatBaht(sumCr)}</td>
    </tr>`;

  document.getElementById('solution-explanation-text').textContent = c.explanation;
  document.getElementById('solution-protip-text').textContent = c.proTip;
}

function startCategoryDrill(categoryId) {
  startQueue('category', categoryId, 10);
  switchView('drill');
  startTimer();
  const cat = getCategoryById(categoryId);
  showToast(`เริ่มฝึกหมวด ${cat?.shortTitle || ''} ทั้ง 10 เคส`);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderLibraryView() {
  const stats = computeStats(CASES, CATEGORIES, state.progress, getLocalDateKey());
  const grid = document.getElementById('category-cards-grid');

  grid.innerHTML = stats.categoryStats
    .map(
      (cat) => `
      <article class="cat-card">
        <div>
          <div class="cat-card-top">
            <span class="cat-badge">หมวด ${cat.number} · ${escapeHtml(cat.badge)}</span>
            <span class="num" style="font-size: 0.84rem; font-weight: 700">${cat.solved} / ${cat.total} เคส</span>
          </div>
          <h3>${escapeHtml(cat.title)}</h3>
          <p>${escapeHtml(cat.description)}</p>
        </div>
        <div>
          <div class="progress-track" style="margin-bottom: 0.65rem">
            <div class="progress-fill" style="width: ${cat.pct}%"></div>
          </div>
          <div class="cat-card-footer">
            <span style="font-size: 0.8rem; color: var(--ink-muted)">
              ${cat.reviewDue > 0 ? `รอทบทวน ${cat.reviewDue} เคส` : `ความสำเร็จ ${cat.pct}%`}
            </span>
            <button type="button" class="btn btn-secondary btn-sm" data-drill-category="${cat.id}">
              ฝึกหมวดนี้ →
            </button>
          </div>
        </div>
      </article>
    `
    )
    .join('');

  renderFilteredCaseList();
}

function renderFilteredCaseList() {
  const query = document.getElementById('library-search-input').value.trim().toLowerCase();
  const catFilter = document.getElementById('library-category-select').value;
  const statusFilter = document.getElementById('library-status-select').value;
  const diffFilter = document.getElementById('library-difficulty-select').value;

  const cp = state.progress.caseProgress || {};
  const bookmarks = new Set(state.progress.bookmarks || []);

  const filtered = CASES.filter((c) => {
    if (catFilter !== 'all' && c.categoryId !== catFilter) return false;
    if (diffFilter !== 'all' && c.difficulty !== diffFilter) return false;

    const entry = cp[c.id];
    if (statusFilter === 'solved' && !entry?.solved) return false;
    if (statusFilter === 'unsolved' && entry?.solved) return false;
    if (statusFilter === 'review' && !entry?.needsReview) return false;
    if (statusFilter === 'bookmarked' && !bookmarks.has(c.id)) return false;

    if (query) {
      const hay = `${c.id} ${c.title} ${c.docType} ${c.scenario} ${c.proTip}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const diffLabels = { easy: 'ง่าย', medium: 'กลาง', hard: 'ท้าทาย' };
  const listEl = document.getElementById('library-case-list');

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="ref-sheet" style="text-align:center; color: var(--ink-secondary)">ไม่พบเคสที่ตรงกับตัวกรอง ลองเปลี่ยนคำค้นหาหรือหมวดหมู่ครับ</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((c) => {
      const idx = CASES.findIndex((x) => x.id === c.id) + 1;
      const cat = getCategoryById(c.categoryId);
      const entry = cp[c.id];
      let statusBadge = `<span class="doc-code">ยังไม่ทำ</span>`;
      if (entry?.needsReview) {
        statusBadge = `<span class="badge-diff badge-medium">ควรทบทวน</span>`;
      } else if (entry?.solved) {
        statusBadge = `<span class="badge-diff badge-easy">✓ ผ่านแล้ว</span>`;
      }

      return `
        <button type="button" class="case-list-item" data-open-case="${c.id}">
          <div class="case-item-main">
            <span class="case-num">#${String(idx).padStart(2, '0')}</span>
            <div>
              <div class="case-item-title">${escapeHtml(c.title)} ${
                bookmarks.has(c.id) ? '★' : ''
              }</div>
              <div class="case-item-sub">${escapeHtml(cat?.shortTitle || '')} · ${escapeHtml(
                c.docType
              )} · ระดับ${diffLabels[c.difficulty]}</div>
            </div>
          </div>
          <div>${statusBadge}</div>
        </button>
      `;
    })
    .join('');
}

function renderStatsAndReferenceView() {
  const stats = computeStats(CASES, CATEGORIES, state.progress, getLocalDateKey());
  document.getElementById('stat-solved-value').textContent = `${stats.solvedCount} / ${stats.totalCases}`;
  document.getElementById(
    'stat-streak-value'
  ).textContent = `${stats.streakDays} วัน (สูงสุด ${stats.bestStreakDays})`;
  document.getElementById('stat-minutes-value').textContent = `${stats.totalMinutes} นาที`;
  document.getElementById('stat-accuracy-value').textContent = `${stats.accuracyPct}%`;

  const breakdownEl = document.getElementById('stats-category-breakdown');
  if (breakdownEl) {
    breakdownEl.innerHTML = stats.categoryStats
      .map(
        (cat) => `
        <div class="mastery-row">
          <div>
            <div class="mastery-row-title">หมวด ${cat.number}: ${escapeHtml(cat.title)}</div>
            <div style="font-size: 0.78rem; color: var(--ink-secondary)">
              ${
                cat.reviewDue > 0
                  ? `รอทบทวนซ้ำ ${cat.reviewDue} เคส`
                  : `ผ่านแล้ว ${cat.solved} จาก ${cat.total} เคส`
              }
            </div>
          </div>
          <div class="habit-actions">
            <span class="mastery-row-meta">${cat.pct}% (${cat.solved}/${cat.total})</span>
            <button type="button" class="btn btn-secondary btn-sm" data-drill-category="${cat.id}">
              ฝึกหมวดนี้ →
            </button>
          </div>
          <div class="progress-track mastery-row-bar">
            <div class="progress-fill" style="width: ${cat.pct}%"></div>
          </div>
        </div>
      `
      )
      .join('');
  }

  renderCoaTable();
}

function renderCoaTable() {
  const q = (document.getElementById('coa-search-input')?.value || '').trim().toLowerCase();
  const list = q
    ? ACCOUNTS.filter(
        (a) =>
          a.code.includes(q) ||
          a.name.toLowerCase().includes(q) ||
          a.group.toLowerCase().includes(q)
      )
    : ACCOUNTS;

  document.getElementById('coa-table-tbody').innerHTML = list
    .map(
      (a) => `
      <tr>
        <td class="mono">${a.code}</td>
        <td>${escapeHtml(a.name)}</td>
        <td style="font-size: 0.8rem; color: var(--ink-secondary)">${escapeHtml(a.group)}</td>
      </tr>
    `
    )
    .join('');
}

function switchView(viewName) {
  state.activeView = viewName;
  document.getElementById('view-drill').hidden = viewName !== 'drill';
  document.getElementById('view-library').hidden = viewName !== 'library';
  document.getElementById('view-stats').hidden = viewName !== 'stats';

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    const isActive = btn.dataset.view === viewName;
    btn.classList.toggle('is-active', isActive);
    if (isActive) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  if (viewName === 'library') renderLibraryView();
  if (viewName === 'stats') renderStatsAndReferenceView();
}

function renderAll() {
  renderHeaderAndHabitStats();
  renderTimerPill();
  renderQueueBar();
  renderVoucher();
  renderAccountPool();
  renderJournalRows();
  if (state.activeView === 'library') renderLibraryView();
  if (state.activeView === 'stats') renderStatsAndReferenceView();
}

/* ---------- User Actions ---------- */
function evaluateCalculatorInput() {
  const expr = document.getElementById('calc-expression-input').value;
  const val = evaluateMathExpression(expr);
  const out = document.getElementById('calc-result-output');
  if (val === null) {
    out.textContent = 'รูปแบบสูตรไม่ถูกต้อง ลองพิมพ์เช่น 50000 * 3% หรือ (125000-5000)/5';
    return;
  }
  out.innerHTML = `ผลลัพธ์: <button type="button" class="insert-num-chip" data-insert-num="${val}">+ ใส่ยอด ${formatBaht(
    val
  )}</button>`;
}

function toggleCalculatorDrawer() {
  const drawer = document.getElementById('calc-drawer');
  drawer.hidden = !drawer.hidden;
  if (isDesktopWorkbench()) {
    state.desktopCalcCollapsed = drawer.hidden;
  }
  syncDrawerAria();
  if (!drawer.hidden) {
    document.getElementById('calc-expression-input').focus();
  }
}

function toggleHintDrawer() {
  const drawer = document.getElementById('hint-drawer');
  drawer.hidden = !drawer.hidden;
  syncDrawerAria();
}

function insertAmountIntoActiveRow(numValue) {
  const formatted = formatBaht(numValue);
  let targetIdx = state.rows.findIndex((r) => String(r.amount).trim() === '');
  if (targetIdx === -1) {
    targetIdx = Math.min(state.lastFocusedRowIndex, state.rows.length - 1);
  }
  if (targetIdx >= 0 && state.rows[targetIdx]) {
    state.rows[targetIdx].amount = formatted;
    state.evaluation = null;
    renderJournalRows();
    showToast(`ส่งยอด ${formatted} บาท ลงบรรทัดที่ ${targetIdx + 1} แล้ว`);
  }
}

function handleCheckAnswer() {
  if (!state.timerRunning) startTimer();
  flushPracticeBuffer();

  const c = getCurrentCase();
  const result = evaluateJournalSubmission(c, state.rows);
  state.evaluation = result;

  state.progress = recordCaseAttempt(state.progress, {
    caseId: c.id,
    isCorrect: result.isCorrect,
    scorePct: result.scorePct,
    elapsedSeconds: 0,
    dateKey: getLocalDateKey()
  });
  saveProgress(state.progress);

  renderHeaderAndHabitStats();
  renderQueueBar();
  renderJournalRows();
  renderFeedbackPanel(c, result, { revealedOnly: false });
}

function handleRevealAnswer() {
  const c = getCurrentCase();
  state.progress = recordCaseAttempt(state.progress, {
    caseId: c.id,
    isCorrect: false,
    scorePct: 0,
    elapsedSeconds: 0,
    dateKey: getLocalDateKey()
  });
  saveProgress(state.progress);
  renderHeaderAndHabitStats();
  renderQueueBar();
  renderFeedbackPanel(c, null, { revealedOnly: true });
}

function handleNextCase() {
  if (state.queueIndex + 1 < state.queue.length) {
    state.queueIndex += 1;
    loadCaseIntoStudio(state.queue[state.queueIndex].id);
  } else {
    startQueue('daily', 'all', 6);
    showToast('จัดชุดฝึก 6 เคสชุดถัดไปให้เรียบร้อยแล้ว!');
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- Event Wiring ---------- */
function bindEvents() {
  document.getElementById('theme-toggle-btn').addEventListener('click', toggleTheme);

  document.getElementById('header-timer-btn').addEventListener('click', () => {
    if (state.timerRunning) pauseTimer();
    else startTimer();
  });

  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.addEventListener('click', () => switchView(tab.dataset.view));
  });

  document.getElementById('start-daily-set-btn').addEventListener('click', () => {
    startQueue('daily', 'all', 6);
    startTimer();
    showToast('เริ่มชุดฝึก 15 นาทีประจำวัน (คละครบ 5 หมวด)');
  });

  document.getElementById('start-review-set-btn').addEventListener('click', () => {
    startQueue('review', 'all', 6);
    startTimer();
    showToast('โหลดชุดทบทวนเคสที่เคยพลาด / เก็บไว้');
  });

  document.getElementById('random-case-btn').addEventListener('click', () => {
    const randomItem = CASES[Math.floor(Math.random() * CASES.length)];
    loadCaseIntoStudio(randomItem.id, { autoStartTimer: true });
  });

  document.getElementById('queue-dots-container').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-queue-idx]');
    if (!btn) return;
    const idx = Number(btn.dataset.queueIdx);
    if (state.queue[idx]) loadCaseIntoStudio(state.queue[idx].id);
  });

  document.getElementById('bookmark-case-btn').addEventListener('click', () => {
    state.progress = toggleBookmark(state.progress, state.currentCaseId);
    saveProgress(state.progress);
    renderQueueBar();
  });

  // Tappable Scenario Numbers & Percentages -> Calculator
  document.getElementById('case-scenario-text').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-scenario-num]');
    if (!chip) return;

    const calcDrawer = document.getElementById('calc-drawer');
    const calcInput = document.getElementById('calc-expression-input');
    const calcOut = document.getElementById('calc-result-output');
    const isPercent = chip.textContent.trim().endsWith('%');

    const applied = applyScenarioChipToCalculator(
      calcInput.value,
      chip.dataset.scenarioNum,
      isPercent
    );

    calcDrawer.hidden = false;
    syncDrawerAria();
    calcInput.value = applied.nextExpr;

    if (applied.needsBaseHint) {
      calcOut.textContent = `แตะยอดเงินตั้งต้นในโจทย์ก่อน แล้วแตะ ${applied.nextExpr} เพื่อคำนวณอัตโนมัติ`;
      showToast(`เลือกอัตรา ${applied.nextExpr} — แตะยอดเงินตั้งต้นเพื่อคำนวณได้เลย`);
      return;
    }

    if (applied.insertValue !== null) {
      calcOut.innerHTML = `ผลลัพธ์: <button type="button" class="insert-num-chip" data-insert-num="${
        applied.insertValue
      }">+ ใส่ยอด ${formatBaht(
        applied.insertValue
      )}</button> <span style="font-size:0.78rem">หรือกดปุ่มลัด VAT / หัก ณ ที่จ่าย ด้านบน</span>`;
      showToast(`คำนวณยอด ${formatBaht(applied.insertValue)} พร้อมส่งลงตารางแล้ว`);
    }
  });

  document.getElementById('toggle-hint-btn').addEventListener('click', toggleHintDrawer);
  document.getElementById('toggle-calc-btn').addEventListener('click', toggleCalculatorDrawer);

  // Calculator actions
  document.getElementById('calc-eval-btn').addEventListener('click', evaluateCalculatorInput);

  document.getElementById('calc-expression-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      evaluateCalculatorInput();
    }
  });

  document.getElementById('calc-drawer').addEventListener('click', (e) => {
    const taxBtn = e.target.closest('[data-tax-mode]');
    if (taxBtn) {
      const rawExpr = document.getElementById('calc-expression-input').value;
      const baseNum = evaluateMathExpression(rawExpr) ?? parseBaht(rawExpr);
      const res = computeThaiTaxQuick(baseNum, taxBtn.dataset.taxMode);
      const out = document.getElementById('calc-result-output');
      if (!res) {
        out.textContent = 'กรุณาแตะตัวเลขในโจทย์หรือพิมพ์ยอดตั้งต้นในช่องด้านบนก่อนครับ';
        return;
      }
      if (taxBtn.dataset.taxMode === 'vat7' || taxBtn.dataset.taxMode === 'extractVat7') {
        out.innerHTML = `
          ฐานก่อนภาษี <button type="button" class="insert-num-chip" data-insert-num="${res.base}">${formatBaht(
            res.base
          )}</button>
          VAT 7% <button type="button" class="insert-num-chip" data-insert-num="${res.vat}">${formatBaht(
            res.vat
          )}</button>
          รวมทั้งสิ้น <button type="button" class="insert-num-chip" data-insert-num="${res.gross}">${formatBaht(
            res.gross
          )}</button>
        `;
      } else if (taxBtn.dataset.taxMode === 'grossUp3') {
        out.innerHTML = `
          ภาษีออกให้ (3/97) <button type="button" class="insert-num-chip" data-insert-num="${res.wht}">${formatBaht(
            res.wht
          )}</button>
          ฐานรวมภาษี <button type="button" class="insert-num-chip" data-insert-num="${res.assessable}">${formatBaht(
            res.assessable
          )}</button>
        `;
      } else {
        out.innerHTML = `
          หัก ณ ที่จ่าย <button type="button" class="insert-num-chip" data-insert-num="${res.wht}">${formatBaht(
            res.wht
          )}</button>
          จ่ายสุทธิ (ไม่มี VAT) <button type="button" class="insert-num-chip" data-insert-num="${res.netNoVat}">${formatBaht(
            res.netNoVat
          )}</button>
          จ่ายสุทธิ (มี VAT 7%) <button type="button" class="insert-num-chip" data-insert-num="${res.netWithVat7}">${formatBaht(
            res.netWithVat7
          )}</button>
        `;
      }
      return;
    }

    const insertChip = e.target.closest('[data-insert-num]');
    if (insertChip) {
      insertAmountIntoActiveRow(Number(insertChip.dataset.insertNum));
    }
  });

  // Account Quick-Chip Pool
  document.getElementById('account-chip-pool').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-pick-account]');
    if (!chip) return;
    const code = chip.dataset.pickAccount;
    let emptyRow = state.rows.find((r) => !r.accountCode);
    if (!emptyRow) {
      emptyRow = { side: inferInitialSide(code), accountCode: code, amount: '' };
      state.rows.push(emptyRow);
    } else {
      emptyRow.accountCode = code;
      if (!emptyRow.amount) emptyRow.side = inferInitialSide(code);
    }
    state.evaluation = null;
    renderAccountPool();
    renderJournalRows();
  });

  document.getElementById('scaffold-sides-btn').addEventListener('click', () => {
    const c = getCurrentCase();
    state.rows = createInitialRowsForCase(c, { withScaffoldSides: true });
    state.evaluation = null;
    renderAccountPool();
    renderJournalRows();
    showToast(`ตั้งโครงบรรทัดตามเฉลย (${c.solution.length} บรรทัด) แล้ว`);
  });

  // Journal rows delegation
  const rowsContainer = document.getElementById('journal-rows-container');
  rowsContainer.addEventListener('click', (e) => {
    const sideBtn = e.target.closest('[data-action="set-side"]');
    if (sideBtn) {
      const idx = Number(sideBtn.dataset.idx);
      state.rows[idx].side = sideBtn.dataset.side;
      state.evaluation = null;
      renderJournalRows();
      return;
    }

    const rmBtn = e.target.closest('[data-action="remove-row"]');
    if (rmBtn) {
      const idx = Number(rmBtn.dataset.idx);
      if (state.rows.length <= 2) {
        state.rows[idx] = { side: idx === 0 ? 'Dr' : 'Cr', accountCode: '', amount: '' };
      } else {
        state.rows.splice(idx, 1);
      }
      state.evaluation = null;
      renderAccountPool();
      renderJournalRows();
    }
  });

  rowsContainer.addEventListener('change', (e) => {
    if (e.target.matches('[data-action="select-account"]')) {
      const idx = Number(e.target.dataset.idx);
      state.rows[idx].accountCode = e.target.value;
      state.evaluation = null;
      renderAccountPool();
      renderJournalRows();
    }
  });

  rowsContainer.addEventListener('focusin', (e) => {
    if (e.target.matches('[data-action="input-amount"]')) {
      state.lastFocusedRowIndex = Number(e.target.dataset.idx);
    }
  });

  rowsContainer.addEventListener('input', (e) => {
    if (e.target.matches('[data-action="input-amount"]')) {
      const idx = Number(e.target.dataset.idx);
      state.rows[idx].amount = e.target.value;
      if (state.evaluation) {
        state.evaluation = null;
        e.target.closest('.journal-row')?.classList.remove(
          'status-correct',
          'status-wrong-amount',
          'status-wrong-side',
          'status-extra-account',
          'status-incomplete'
        );
      }
      renderBalanceSummary();
    }
  });

  rowsContainer.addEventListener(
    'blur',
    (e) => {
      if (e.target.matches('[data-action="input-amount"]')) {
        const idx = Number(e.target.dataset.idx);
        const val = parseBaht(state.rows[idx]?.amount);
        if (Number.isFinite(val) && val > 0) {
          state.rows[idx].amount = formatBaht(val);
          e.target.value = state.rows[idx].amount;
        }
      }
    },
    true
  );

  document.getElementById('add-journal-row-btn').addEventListener('click', () => {
    state.rows.push({ side: 'Cr', accountCode: '', amount: '' });
    state.evaluation = null;
    renderJournalRows();
  });

  document.getElementById('clear-journal-btn').addEventListener('click', () => {
    state.rows = createInitialRowsForCase(getCurrentCase());
    state.evaluation = null;
    document.getElementById('feedback-panel').hidden = true;
    renderAccountPool();
    renderJournalRows();
  });

  document.getElementById('check-answer-btn').addEventListener('click', handleCheckAnswer);
  document.getElementById('reveal-answer-btn').addEventListener('click', handleRevealAnswer);
  document.getElementById('next-case-btn').addEventListener('click', handleNextCase);

  // Library events
  const catSelect = document.getElementById('library-category-select');
  catSelect.innerHTML =
    `<option value="all">ทุกหมวดหมู่ (50 เคส)</option>` +
    CATEGORIES.map(
      (cat) => `<option value="${cat.id}">หมวด ${cat.number}: ${escapeHtml(cat.shortTitle)}</option>`
    ).join('');

  [
    'library-search-input',
    'library-category-select',
    'library-status-select',
    'library-difficulty-select'
  ].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderFilteredCaseList);
    document.getElementById(id).addEventListener('change', renderFilteredCaseList);
  });

  document.getElementById('category-cards-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-drill-category]');
    if (btn) startCategoryDrill(btn.dataset.drillCategory);
  });

  document.getElementById('stats-category-breakdown').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-drill-category]');
    if (btn) startCategoryDrill(btn.dataset.drillCategory);
  });

  document.getElementById('library-case-list').addEventListener('click', (e) => {
    const item = e.target.closest('[data-open-case]');
    if (!item) return;
    loadCaseIntoStudio(item.dataset.openCase, { autoStartTimer: true });
    switchView('drill');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Stats & Reference events
  document.getElementById('coa-search-input').addEventListener('input', renderCoaTable);

  document.getElementById('export-progress-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state.progress, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `accdrill-backup-${getLocalDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('ดาวน์โหลดไฟล์สำรองความคืบหน้าเรียบร้อยแล้ว');
  });

  document.getElementById('import-progress-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !parsed.caseProgress) {
        throw new Error('invalid');
      }
      saveProgress(parsed);
      state.progress = loadProgress();
      syncSessionRemainingFromToday();
      renderAll();
      showToast('นำเข้าข้อมูลความคืบหน้าสำเร็จ!');
    } catch {
      showToast('ไฟล์สำรองไม่ถูกต้อง กรุณาเลือกไฟล์ .json ที่ส่งออกจาก AccDrill');
    }
    e.target.value = '';
  });

  document.getElementById('reset-progress-btn').addEventListener('click', () => {
    if (!window.confirm('ต้องการล้างสถิติและประวัติการทำโจทย์ทั้งหมดเพื่อเริ่มใหม่ใช่หรือไม่?'))
      return;
    pauseTimer();
    state.progress = resetProgress();
    syncSessionRemainingFromToday();
    startQueue('daily', 'all', 6);
    renderAll();
    showToast('ล้างประวัติการฝึกเรียบร้อยแล้ว');
  });

  // Keyboard shortcuts (layout-independent via e.code for Thai/English keyboards)
  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.isComposing || state.activeView !== 'drill') return;

    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleCheckAnswer();
      return;
    }

    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      if (e.code === 'KeyC') {
        e.preventDefault();
        toggleCalculatorDrawer();
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        toggleHintDrawer();
      } else if (e.code === 'KeyN') {
        e.preventDefault();
        handleNextCase();
      }
    }
  });

  window.addEventListener('beforeunload', flushPracticeBuffer);

  // PWA Install Prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    document.getElementById('install-pwa-btn').hidden = false;
  });

  document.getElementById('install-pwa-btn').addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    document.getElementById('install-pwa-btn').hidden = true;
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Ignore SW errors in restricted preview contexts
      });
    });
  }
}

function bootstrap() {
  initTheme();
  syncSessionRemainingFromToday();
  bindEvents();
  startQueue('daily', 'all', 6);
  registerServiceWorker();
}

bootstrap();
