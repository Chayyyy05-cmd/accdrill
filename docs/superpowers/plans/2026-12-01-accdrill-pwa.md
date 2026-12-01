# AccDrill PWA Implementation Plan

> **For agentic workers:** Executed inline via TDD (`node --test tests/*.test.mjs`) per user confirmation to build end-to-end.

**Goal:** Build AccDrill, an installable offline-first Thai accounting daily 15-minute practice PWA with 50 balanced cases across 5 categories, ready for GitHub Pages.

**Architecture:** Zero-build Vanilla HTML5, CSS3 custom design system, and modular ES2022 JavaScript (`src/data`, `src/core`, `src/ui`), backed by `localStorage` persistence and Service Worker (`sw.js`) cache-first offline support using strictly relative paths (`./`) for GitHub Pages subpath compatibility.

**Tech Stack:** HTML5, Vanilla CSS, ES Modules JavaScript, Web App Manifest, Service Worker, Node.js `node:test` runner, GitHub Actions (`actions/deploy-pages`).

**Spec:** `docs/superpowers/specs/2026-12-01-accdrill-design.md`

## Global Constraints
- Exactly 5 categories and 50 cases (10 per category); every case's canonical solution must balance `Dr === Cr` within `0.01` THB.
- Zero external runtime JS frameworks; all paths in `index.html`, `manifest.webmanifest`, and `sw.js` must be relative (`./...`) so `https://<owner>.github.io/<repo>/` works without broken assets.
- All interactive DOM controls must carry unique `id` attributes and work smoothly at 360px mobile width through 1440px desktop width.

## Review Focus
1. Comma-formatted or whitespace-padded Baht inputs (`"10,700.00"`, `" 1,400 "`) must parse cleanly into numbers instead of `NaN`.
2. Multiple lines using the same account on the same Dr/Cr side in a user's submission must aggregate cleanly or grade deterministically without false pass/fail.
3. Corrupted or empty `localStorage` payload must fall back safely to default state without crashing startup.
4. Streak calculation across midnight / same-day repeat sessions must not double-increment on the same local date (`YYYY-MM-DD`) and must reset to `1` after skipping a day.
5. Service Worker precache list must match actual on-disk files 1:1 so `cache.addAll()` never rejects during PWA installation.

---

### Task 1: Thai Chart of Accounts & 50 Accounting Cases (`src/data/accounts.js`, `src/data/cases.js`)
- [ ] Write `tests/cases.test.mjs` verifying 5 categories, 50 cases (10/category), `Dr === Cr` balance, valid account choices, and Thai tax math spot checks.
- [ ] Run `npm test` to confirm RED failure.
- [ ] Implement `src/data/accounts.js` and `src/data/cases.js`.
- [ ] Run `npm test` to confirm GREEN pass.

### Task 2: Journal Evaluator & Tax Calculator (`src/core/calculator.js`, `src/core/evaluator.js`)
- [ ] Write `tests/evaluator.test.mjs` covering Baht parsing/formatting, safe math/VAT/WHT helpers, order-independent Dr/Cr grading, duplicate-account aggregation, and partial feedback.
- [ ] Run `npm test` to confirm RED failure.
- [ ] Implement `src/core/calculator.js` and `src/core/evaluator.js`.
- [ ] Run `npm test` to confirm GREEN pass.

### Task 3: 15-Minute Session Timer, Spaced Repetition & Storage (`src/core/session.js`, `src/core/storage.js`)
- [ ] Write `tests/session.test.mjs` covering 900s timer lifecycle, priority queue selection (missed → unseen → review), streak dates, category stats, and corrupted storage recovery.
- [ ] Run `npm test` to confirm RED failure.
- [ ] Implement `src/core/storage.js` and `src/core/session.js`.
- [ ] Run `npm test` to confirm GREEN pass.

### Task 4: Ledger Design System, Interactive App UI & Offline PWA (`index.html`, `src/styles/main.css`, `src/ui/app.js`, `manifest.webmanifest`, `sw.js`)
- [ ] Write `tests/pwa-and-dom.test.mjs` verifying semantic HTML (`<h1>`, unique IDs, relative asset links), `manifest.webmanifest` icons, and `sw.js` precache file existence.
- [ ] Run `npm test` to confirm RED failure.
- [ ] Implement `index.html`, `src/styles/main.css`, `src/ui/app.js`, `manifest.webmanifest`, and `sw.js`.
- [ ] Run `npm test` to confirm GREEN pass.

### Task 5: GitHub Pages Workflow, Documentation & Live Verification
- [ ] Create `.github/workflows/deploy-pages.yml` and `README.md`.
- [ ] Run full `npm test`, verify HTTP responses via local server, and commit cleanly on `main`.
