# AccDrill UI/UX Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign AccDrill into a Mobile-First Tactile FinTech Micro-Drill PWA (Wise-inspired Light & Dark palette, `Anuphan` + `JetBrains Mono`) with a thumb-friendly Bottom Tab Bar on mobile and a 2-Pane Sticky Split Workbench on desktop.

**Architecture:** Zero-build Vanilla HTML5, CSS3 custom token design system, and modular ES2022 JavaScript. Pure UI math/parsing helpers (`scenario-chips.js`) are isolated and unit-tested under `node:test`, while a single semantic DOM in `index.html` adapts via CSS Grid and media queries (`< 960px` mobile dock vs `>= 960px` 2-pane split) without duplicating element IDs or altering `localStorage` schemas.

**Tech Stack:** HTML5, Vanilla CSS3, ES2022 Modules, Web App Manifest, Service Worker (`sw.js`), Node.js `node:test` (`>= 20`).

**Spec:** `docs/superpowers/specs/2026-12-02-accdrill-ui-ux-redesign-design.md`

## Global Constraints

- Zero external runtime JS frameworks; strictly relative asset paths (`./...`) across `index.html`, `manifest.webmanifest`, and `sw.js` for GitHub Pages subpath (`/<repo>/`) compatibility.
- Maintain all 50 cases, Chart of Accounts, grading rules, and `localStorage` schema 100% backward-compatible.
- Maintain exactly one `<h1>` and 100% unique static `id` attributes in `index.html`.
- Zero purple/violet accents on dark mode, zero CSS gradient text (`background-clip: text`), zero grid/particle backgrounds, and mandatory `tabular-nums` on accounting figures.
- Bump `CACHE_NAME` in `sw.js` to `'accdrill-cache-v2'` and keep `PRECACHE_ASSETS` 1:1 matched with every `.js` and `.css` file under `src/`.

## Review Focus

1. **Statutory codes, document numbers, and HTML characters in scenarios**: `renderScenarioWithChips` must escape HTML (`&`, `<`, `>`, `"`) before wrapping numbers, and must only wrap numbers followed by `บาท` or `%` so `ภ.พ.30`, `ภ.ง.ด.53`, `ม.33`, `50 ทวิ`, `INV-2601-029`, and year `2569` are never turned into calculator chips.
2. **Comma-formatted Baht chips (`"50,000 บาท"`, `"1,250.50 บาท"`)**: `data-scenario-num` must store normalized numeric strings (`"50000"`, `"1250.50"`) so clicking a chip populates `#calc-expression-input` and immediately renders a 1-tap `+ ใส่ยอด ...` insertion chip.
3. **Zero-division and tolerance in `computeBalanceMeter(totalDr, totalCr)`**: When both sides are `0`, return `{ drPct: 0, crPct: 0, isBalanced: false, isEmpty: true }` instead of `NaN`; when `|totalDr - totalCr| < 0.005` and `totalDr > 0`, return `{ drPct: 50, crPct: 50, isBalanced: true, isEmpty: false }`.
4. **Service Worker offline module graph (`sw.js`)**: Every new module under `src/` (`./src/core/scenario-chips.js`) must be listed in `PRECACHE_ASSETS` so offline startup and `tests/pwa-and-dom.test.mjs` never fail.
5. **Keyboard shortcuts during active text entry or other views**: `Alt+C`, `Alt+H`, and `Alt+N` must only fire when `state.activeView === 'drill'` and `!e.isComposing`, without blocking digit entry.

---

### Task 1: Scenario Number Chipifier & Live Balance Meter Helpers (`src/core/scenario-chips.js`)

**Files:**
- Create: `src/core/scenario-chips.js`
- Test: `tests/scenario-chips.test.mjs`

**Interfaces:**
- Consumes: none (pure ES module)
- Produces:
  - `escapeHtml(str: string): string`
  - `renderScenarioWithChips(scenarioText: string): string` — returns escaped HTML where numbers immediately preceding optional space + `บาท` or `%` become `<button type="button" class="scenario-num-chip" data-scenario-num="<normalizedNumber>" title="แตะเพื่อส่งยอดเข้าเครื่องคิดเลข"><displayMatch></button>`
  - `computeBalanceMeter(totalDr: number, totalCr: number): { drPct: number, crPct: number, isBalanced: boolean, isEmpty: boolean }`

- [ ] **Step 1: Write the failing unit tests in `tests/scenario-chips.test.mjs`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderScenarioWithChips, computeBalanceMeter } from '../src/core/scenario-chips.js';

test('renderScenarioWithChips wraps Baht amounts and percentages with normalized data-scenario-num', () => {
  const raw = 'ซื้อสินค้า 50,000 บาท บวก VAT 7% รวมเป็นเงิน 53,500.50 บาท';
  const html = renderScenarioWithChips(raw);
  assert.match(html, /data-scenario-num="50000"[^>]*>50,000 บาท<\/button>/);
  assert.match(html, /data-scenario-num="7"[^>]*>7%<\/button>/);
  assert.match(html, /data-scenario-num="53500\.50"[^>]*>53,500\.50 บาท<\/button>/);
});

test('renderScenarioWithChips ignores statutory forms, doc codes, years, and escapes HTML', () => {
  const raw = 'ยื่น <ภ.พ.30> & ภ.ง.ด.53 ม.33 เลขที่ INV-2601-029 วันที่ 5 ม.ค. 2569 ยอด 21,400 บาท';
  const html = renderScenarioWithChips(raw);
  assert.match(html, /&lt;ภ\.พ\.30&gt; &amp; ภ\.ง\.ด\.53/);
  assert.doesNotMatch(html, /data-scenario-num="30"/);
  assert.doesNotMatch(html, /data-scenario-num="53"/);
  assert.doesNotMatch(html, /data-scenario-num="33"/);
  assert.doesNotMatch(html, /data-scenario-num="2569"/);
  assert.match(html, /data-scenario-num="21400"/);
});

test('computeBalanceMeter handles empty, unbalanced, and balanced Dr/Cr totals cleanly', () => {
  assert.deepEqual(computeBalanceMeter(0, 0), {
    drPct: 0,
    crPct: 0,
    isBalanced: false,
    isEmpty: true
  });
  assert.deepEqual(computeBalanceMeter(21400, 21400), {
    drPct: 50,
    crPct: 50,
    isBalanced: true,
    isEmpty: false
  });
  const partial = computeBalanceMeter(30000, 10000);
  assert.equal(partial.drPct, 75);
  assert.equal(partial.crPct, 25);
  assert.equal(partial.isBalanced, false);
  assert.equal(partial.isEmpty, false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/scenario-chips.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `../src/core/scenario-chips.js`

- [ ] **Step 3: Implement `src/core/scenario-chips.js`**

Implement `escapeHtml`, `renderScenarioWithChips` (matching `(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?=\s*(?:บาท|%))` together with its trailing `\s*(?:บาท|%)` unit so the chip displays e.g. `21,400 บาท` or `7%` while `data-scenario-num` holds the comma-stripped numeric value), and `computeBalanceMeter(totalDr, totalCr)` rounding percentages to 1 decimal place.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/scenario-chips.test.mjs`
Expected: PASS (3/3 tests passing)

- [ ] **Step 5: Commit Task 1**

```bash
git add src/core/scenario-chips.js tests/scenario-chips.test.mjs
git commit -m "feat(core): add scenario number chipifier and live balance meter helpers"
```

---

### Task 2: Tactile FinTech Design System, Split Workbench Markup & PWA Assets (`index.html`, `src/styles/main.css`, `manifest.webmanifest`, `sw.js`)

**Files:**
- Modify: `index.html`
- Modify: `src/styles/main.css`
- Modify: `manifest.webmanifest`
- Modify: `sw.js`
- Modify: `tests/pwa-and-dom.test.mjs`

**Interfaces:**
- Consumes: `./src/core/scenario-chips.js` (precached in `sw.js`)
- Produces (DOM IDs & classes relied on by `src/ui/app.js`):
  - Preserves all existing interactive IDs (`header-streak-chip`, `streak-count-text`, `header-timer-btn`, `timer-icon`, `timer-digits`, `install-pwa-btn`, `theme-toggle-btn`, `nav-drill-tab`, `nav-drill-badge`, `nav-library-tab`, `nav-library-badge`, `nav-stats-tab`, `view-drill`, `view-library`, `view-stats`, `today-minutes-label`, `mastery-summary-label`, `today-progress-fill`, `start-daily-set-btn`, `start-review-set-btn`, `review-due-count`, `random-case-btn`, `queue-dots-container`, `bookmark-case-btn`, `case-doc-type`, `case-doc-no`, `case-date`, `case-category-badge`, `case-difficulty-badge`, `case-title-heading`, `case-scenario-text`, `toggle-hint-btn`, `toggle-calc-btn`, `case-number-indicator`, `hint-drawer`, `case-hint-text`, `calc-drawer`, `calc-expression-input`, `calc-eval-btn`, `calc-result-output`, `scaffold-sides-btn`, `account-chip-pool`, `journal-rows-container`, `sum-dr-text`, `sum-cr-text`, `balance-status-pill`, `add-journal-row-btn`, `clear-journal-btn`, `reveal-answer-btn`, `check-answer-btn`, `next-case-btn`, `feedback-panel`, `feedback-banner`, `feedback-summary-text`, `feedback-score-badge`, `feedback-diag-list`, `canonical-solution-tbody`, `solution-explanation-text`, `solution-protip-text`, `category-cards-grid`, `library-search-input`, `library-category-select`, `library-status-select`, `library-difficulty-select`, `library-case-list`, `stat-solved-value`, `stat-streak-value`, `stat-minutes-value`, `stat-accuracy-value`, `coa-search-input`, `coa-table-tbody`, `export-progress-btn`, `import-progress-input`, `reset-progress-btn`, `toast-banner`).
  - Adds new unique DOM elements:
    - `.drill-workbench` wrapping `.drill-left-pane` (Voucher + Hint + Tax Calc) and `.drill-right-pane` (Journal Studio + Feedback Panel)
    - `#balance-meter-dr` and `#balance-meter-cr` inside `.balance-meter-track`
    - `#stats-category-breakdown` inside `#view-stats`

- [ ] **Step 1: Extend `tests/pwa-and-dom.test.mjs` with failing assertions for the new design system & layout**

Add assertions verifying:
- `index.html` loads `Anuphan` and `JetBrains+Mono` Google Fonts, contains `.drill-workbench`, `#balance-meter-dr`, `#balance-meter-cr`, and `#stats-category-breakdown`, while keeping `1` `<h1>` and unique static `id`s.
- `src/styles/main.css` defines `--brand-lime: #9FE870` (case-insensitive), fixed mobile bottom nav + `@media (min-width: 960px)` 2-pane split grid, `@media (prefers-reduced-motion: reduce)`, `tabular-nums`, and no `background-clip: text`.
- `manifest.webmanifest` sets `theme_color` to `#163300` and `background_color` to `#EEF2EC`.
- `sw.js` uses `accdrill-cache-v2` and precaches `./src/core/scenario-chips.js`.

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test`
Expected: FAIL on the new `tests/pwa-and-dom.test.mjs` assertions

- [ ] **Step 3: Update `manifest.webmanifest`, `sw.js`, `index.html`, and `src/styles/main.css`**

- Update `manifest.webmanifest` (`background_color: "#EEF2EC"`, `theme_color: "#163300"`) and `sw.js` (`CACHE_NAME = 'accdrill-cache-v2'`, add `'./src/core/scenario-chips.js'`).
- Restructure `index.html` with `Anuphan` + `JetBrains Mono`, streamlined single-row header, responsive icon+label `<nav class="nav-bar">`, merged compact session strip (`.habit-strip` + queue stepper), `.drill-workbench` (`drill-left-pane` + `drill-right-pane`), dual-track `.balance-meter-track` (`#balance-meter-dr` / `#balance-meter-cr`), desktop shortcut hint, and `#stats-category-breakdown`.
- Implement the full Tactile FinTech stylesheet in `src/styles/main.css` following Section 5 of the spec (Light & Dark tokens, zero purple on dark, mobile bottom dock with `env(safe-area-inset-bottom)`, `>= 960px` sticky 2-pane split, pill CTAs, `.scenario-num-chip`, animated `.balance-meter-track`, `:focus-visible`, and `prefers-reduced-motion`).

- [ ] **Step 4: Run tests to verify pass**

Run: `npm test`
Expected: PASS across all test files

- [ ] **Step 5: Commit Task 2**

```bash
git add index.html src/styles/main.css manifest.webmanifest sw.js tests/pwa-and-dom.test.mjs
git commit -m "feat(ui): implement Tactile FinTech design system, mobile dock, and 2-pane split layout"
```

---

### Task 3: Interactive Micro-Drill UX Wiring (`src/ui/app.js`)

**Files:**
- Modify: `src/ui/app.js`
- Modify: `tests/pwa-and-dom.test.mjs`

**Interfaces:**
- Consumes: `escapeHtml`, `renderScenarioWithChips`, `computeBalanceMeter` from `../core/scenario-chips.js`; DOM IDs from Task 2.
- Produces: Complete interactive runtime in `src/ui/app.js`.

- [ ] **Step 1: Add integration checks in `tests/pwa-and-dom.test.mjs` verifying `app.js` wires scenario chips, live balance meter, desktop calc behavior, keyboard shortcuts, and category stats breakdown**

Assert `src/ui/app.js` imports from `../core/scenario-chips.js`, handles `[data-scenario-num]`, updates `balance-meter-dr` / `balance-meter-cr`, renders `stats-category-breakdown`, and handles `Alt` shortcuts (`KeyC`/`KeyH`/`KeyN` or `c`/`h`/`n`).

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test`
Expected: FAIL on the new `app.js` wiring assertions

- [ ] **Step 3: Implement interactive UX upgrades in `src/ui/app.js`**

- Import `escapeHtml`, `renderScenarioWithChips`, and `computeBalanceMeter` from `../core/scenario-chips.js` (removing duplicate local `escapeHtml`).
- In `initTheme()` and `toggleTheme()`, sync `<meta name="theme-color">` (`#163300` in light mode, `#0C120E` in dark mode).
- In `loadCaseIntoStudio()`, set `#calc-drawer.hidden = !window.matchMedia('(min-width: 960px)').matches` on initial desktop load or preserve user preference cleanly on desktop while collapsing on mobile `< 960px` so mobile screens stay uncluttered.
- In `renderVoucher()`, render `#case-scenario-text.innerHTML = renderScenarioWithChips(c.scenario)`.
- Add delegated click listener on `#case-scenario-text` for `[data-scenario-num]`: populate `#calc-expression-input` with the normalized figure, unhide `#calc-drawer`, render instant `+ ใส่ยอด ...` chip + VAT/WHT hint in `#calc-result-output`, and show a brief helpful toast or focus.
- In `renderAccountPool()`, prepend/append a crisp `✓` indicator when `isUsed` is true.
- In `renderBalanceSummary()`, call `computeBalanceMeter(totalDr, totalCr)` to update `#balance-meter-dr` and `#balance-meter-cr` widths and `.is-balanced` state on `.balance-bar`.
- In `renderStatsAndReferenceView()`, populate `#stats-category-breakdown` with all 5 categories' progress bars, solved counts (`solved / total`), and direct `ฝึกหมวดนี้ →` buttons (`data-drill-category`).
- Expand `keydown` handler: when `state.activeView === 'drill'` and `!e.isComposing`:
  - `(e.ctrlKey || e.metaKey) && e.key === 'Enter'` → `handleCheckAnswer()`
  - `e.altKey` (when not modifying text selection): `Alt+c` toggles `#calc-drawer`, `Alt+h` toggles `#hint-drawer`, `Alt+n` triggers `handleNextCase()`.

- [ ] **Step 4: Run full test suite & verify HTTP serving**

Run: `npm test`
Expected: PASS (all test suites 100% green)

- [ ] **Step 5: Commit Task 3**

```bash
git add src/ui/app.js tests/pwa-and-dom.test.mjs
git commit -m "feat(ux): wire tappable scenario numbers, live balance scale, mastery breakdown, and shortcuts"
```
