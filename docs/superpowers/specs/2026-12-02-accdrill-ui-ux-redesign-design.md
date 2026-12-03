# AccDrill UI/UX Redesign Specification — Tactile FinTech Micro-Drill & Split Workbench

## 1. Intent & Why

Redesign **AccDrill** from its initial single-column archival cream ledger interface into a **Mobile-First Tactile FinTech Micro-Drill PWA** (grounded in `Wise DESIGN.md` tokens and modern habit-learning ergonomics) that expands into a **2-Pane Sticky Split Accounting Workbench** on desktop (`>= 960px`).

The redesign solves four concrete UX pain points in the current app:
1. **Scroll fatigue on desktop/tablet**: Users currently scroll up and down between reading the business scenario, calculating VAT/WHT, and filling out journal rows.
2. **Stacked mobile top chrome**: Four stacked bars (Header + Nav Tabs + Habit Strip + Queue Bar) consume ~40% of a mobile screen before the scenario even starts.
3. **Static scenario numbers**: Numbers in the Thai business scenario must be re-typed manually into the calculator or journal inputs.
4. **Flat ledger aesthetic**: The user wants a fresh, high-contrast, energetic FinTech micro-drill feel (sage-white + vivid lime `#9FE870` + deep forest `#163300` in Light mode, deep forest-charcoal `#0C120E` + `#9FE870` in Dark mode) with rounded modern Thai typography (`Anuphan` + `JetBrains Mono`).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Mobile-First 100% Thumb Ergonomics (`< 960px`)**: Collapse top chrome into a single compact header bar (`Logo + Streak + 15:00 Timer Pill + Theme Toggle`) and move primary view switching (`ฝึกวันนี้`, `คลัง 50 เคส`, `สถิติ & สูตรภาษี`) to a fixed **Bottom Tab Bar** respecting `env(safe-area-inset-bottom)`.
- **Desktop 2-Pane Split Workbench (`>= 960px`)**: Automatically arrange `#view-drill` into a 2-column CSS Grid — Left sticky pane (`minmax(340px, 5fr)`) holding the Business Document Voucher, Hint Drawer, and Tax Quick-Calculator; Right pane (`minmax(420px, 7fr)`) holding the General Journal Entry Builder, Live Balance Scale Bar, and Grading Feedback Panel.
- **Tappable Scenario Numbers**: Parse monetary/rate figures inside scenario text into interactive number chips (`data-scenario-num`). Tapping a chip sends the figure directly into the Tax Quick-Calculator (opening the drawer automatically if closed on mobile) and shows 1-tap insertion chips (`+ ใส่ยอด ...`) for the active journal row.
- **Smooth Micro-Interactions & Live Balance Scale**: Add a real-time dual-side visual balance meter (`Dr.` vs `Cr.` fill bar + status pill), tactile row state highlights, smooth panel reveals, category mastery breakdown bars, and desktop keyboard shortcuts (`Ctrl/Cmd + Enter` check answer, `Alt + N` next case, `Alt + C` calculator, `Alt + H` hint).
- **Dual Theme (`Light` + `Dark`) & Modern Thai Typography**: Pair Google Fonts `Anuphan` (`400;500;600;700`) for crisp, rounded Thai UI legibility with `JetBrains Mono` (`500;600;700`, `tabular-nums`) for accounting figures and account codes.

### Non-Goals
- Modifying the 50 canonical Thai accounting cases (`src/data/cases*.js`), Chart of Accounts (`src/data/accounts.js`), grading algorithm (`src/core/evaluator.js`), session spaced-repetition math (`src/core/session.js`), or `localStorage` data format (`src/core/storage.js`). Existing user progress in `localStorage` must remain 100% compatible.
- Introducing React, Tailwind CSS, bundlers, or external runtime JS dependencies.

### Anti-Goals (Forbidden Cliché Design Tropes)
- **Zero purple/violet on dark mode**: Dark theme uses deep forest-charcoal (`#0C120E` / `#131E17`) and vivid lime (`#9FE870`) / mint (`#86EFAC`) / warm amber (`#FCD34D`).
- **Zero CSS gradient text fills** (`background-clip: text`), **zero glowing neon borders**, **zero grid/particle mesh backgrounds**, **zero headline pulsing-dot biscuit pills**, and **no over-nested cards** (maximum 2 card levels).

---

## 3. Technical & Offline PWA Constraints

- **Zero-build Vanilla Stack**: Pure HTML5 (`index.html`), Vanilla CSS (`src/styles/main.css`), and ES Modules (`src/ui/app.js`).
- **GitHub Pages Subpath Compatibility**: Every asset path in `index.html`, `manifest.webmanifest`, and `sw.js` must remain strictly relative (`./...`).
- **DOM & SEO Integrity (`tests/pwa-and-dom.test.mjs`)**:
  - Maintain `<title>` containing `AccDrill`, `<meta name="description">`, and `<link rel="manifest" href="./manifest.webmanifest">`.
  - Maintain **exactly one `<h1>`** in `index.html`.
  - Every static `id="..."` attribute in `index.html` must be **100% unique** (no duplicate mobile/desktop nav IDs).
  - Stylesheet must retain `tabular-nums`, `@media (...)` queries, and avoid `background-clip: text`.
- **Service Worker Cache Versioning**: Bump `CACHE_NAME` in `sw.js` to `'accdrill-cache-v2'` while keeping `PRECACHE_ASSETS` 1:1 synchronized with all files under `src/` and `assets/icons/`. Update `manifest.webmanifest` `background_color` (`#EEF2EC`) and `theme_color` (`#163300`).

---

## 4. Approaches Considered

1. **Approach 1 (Selected) — Mobile Adaptive Card-Flow + Bottom Tab Bar → Desktop 2-Pane Sticky Split**:
   - Single semantic DOM where `<nav class="nav-bar">` docks to the bottom viewport edge on mobile (`< 960px`) and sits cleanly inside the top header bar on desktop (`>= 960px`), while `#view-drill` upgrades from a single thumb-friendly vertical flow on mobile to a 2-column sticky split workbench on desktop.
   - *Why chosen*: Maximizes vertical screen space on phones (especially when the numeric keyboard opens) while eliminating scroll fatigue on desktop, with zero duplicated HTML IDs.
2. **Approach 2 (Rejected) — Mobile Pinned Mini-Prompt Strip + Desktop Split**:
   - *Trade-off*: Collapsing the prompt into a sticky 75px top strip on mobile crowds the viewport when the soft keyboard is active.
3. **Approach 3 (Rejected) — Step-by-Step Multi-Screen Wizard on Mobile**:
   - *Trade-off*: Multi-line Thai Payroll, WHT, and Closing cases (4–5 lines) require seeing the full journal entry together rather than flipping between separate wizard screens.

---

## 5. Design System & Component Specification

### 5.1 Color Tokens (`Wise DESIGN.md` Adapted)

| Token | Light Mode (`[data-theme="light"]`) | Dark Mode (`[data-theme="dark"]`) | Usage |
| --- | --- | --- | --- |
| `--bg-paper` | `#EEF2EC` | `#0C120E` | App canvas background |
| `--bg-paper-warm` | `#E3EAE0` | `#16231B` | Secondary / subtle container fill |
| `--surface-card` | `#FFFFFF` | `#131E17` | Primary card surface |
| `--surface-subtle` | `#F4F7F2` | `#1A2920` | Input wells, drawers, subtle strips |
| `--surface-elevated` | `#FFFFFF` | `#203227` | Active controls, dropdowns, modals |
| `--ink-primary` | `#0E0F0C` | `#ECF4E9` | Primary headings & body copy |
| `--ink-secondary` | `#454745` | `#A7B9AC` | Supporting labels & descriptions |
| `--ink-muted` | `#686E66` | `#788C7E` | Placeholders, inactive icons, codes |
| `--brand-lime` | `#9FE870` | `#9FE870` | Primary FinTech CTA pill fill |
| `--brand-lime-hover` | `#8CE058` | `#B3F08C` | Primary CTA hover fill |
| `--brand-on-lime` | `#0E0F0C` | `#0E0F0C` | High-contrast dark ink on lime (`> 13:1`) |
| `--brand-forest` | `#163300` | `#9FE870` | Active accents, focus rings, progress |
| `--brand-forest-soft` | `#E2F6D5` | `#1C3724` | Active chip / selected pill background |
| `--brand-forest-ink` | `#054D28` | `#9FE870` | Text inside soft brand pills |
| `--dr-bg` / `--dr-ink` | `#E2F6D5` / `#054D28` | `#143824` / `#86EFAC` | Debit (`Dr.`) badge, toggle & meter |
| `--cr-bg` / `--cr-ink` | `#FFF3D6` / `#9A5200` | `#382407` / `#FCD34D` | Credit (`Cr.`) badge, toggle & meter |
| `--ok-bg` / `--ok-ink` | `#DCFCE7` / `#054D28` | `#123522` / `#86EFAC` | Balanced / Correct state |
| `--warn-bg` / `--warn-ink` | `#FEF3C7` / `#9A5200` | `#362508` / `#FCD34D` | Unbalanced / Review-due state |
| `--err-bg` / `--err-ink` | `#FEE2E2` / `#A72027` | `#3B1418` / `#FCA5A5` | Error / Hard badge / Delete hover |
| `--border-hairline` | `#DCE5D8` | `#223429` | Card & table hairline borders |
| `--border-strong` | `#B8C7B2` | `#324C3C` | Input & button borders |

### 5.2 Typography, Shape & Elevation
- **Fonts**:
  - `--font-sans`: `'Anuphan', -apple-system, BlinkMacSystemFont, 'Noto Sans Thai', 'Thonburi', sans-serif`
  - `--font-mono`: `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace` (`font-variant-numeric: tabular-nums`)
- **Shape Scale**:
  - `--radius-sm: 10px` (chips, small controls)
  - `--radius-md: 14px` (inputs, journal rows, inner boxes)
  - `--radius-lg: 22px` (primary FinTech cards: voucher, ledger studio, category cards)
  - `--radius-pill: 9999px` (primary CTA buttons, timer pill, streak chip, status badges, segmented toggles)
- **Accessibility & Motion**:
  - Minimum tap target height `42px` on mobile interactive controls.
  - Visible `:focus-visible` outline (`2px solid var(--brand-forest)`, `outline-offset: 2px`).
  - Smooth `160ms–260ms` transitions disabled automatically under `@media (prefers-reduced-motion: reduce)`.

### 5.3 Responsive Layout & UX Architecture

1. **Header & Single Responsive Navigation (`<header class="site-header">`)**:
   - **Compact Top Bar**: Brand mark + single `<h1>AccDrill</h1>` on the left; Streak pill (`🔥 N วัน`), interactive `15:00` countdown pill (`▶ / ⏸`), optional PWA install pill, and Light/Dark icon pill on the right.
   - **Responsive `<nav class="nav-bar">`**:
     - `< 960px` (Mobile/Portrait Tablet): Fixed to bottom of viewport (`position: fixed; bottom: 0; left: 0; right: 0; z-index: 50`) as a sleek 3-item thumb-zone dock with icons + labels + count badges; `.app-main` adds bottom safe-area padding (`calc(5.2rem + env(safe-area-inset-bottom))`) so content is never obscured.
     - `>= 960px` (Desktop): Renders inline inside the sticky header as a clean pill-segmented navigation bar.

2. **View 1 — Daily Micro-Drill Workbench (`#view-drill`)**:
   - **Compact Session Strip (`.habit-strip`)**: Combines today's `0 / 15 นาที` progress bar, tactile queue stepper pills (`#queue-dots-container`), bookmark toggle (`#bookmark-case-btn`), and quick queue mode buttons (`ชุดใหม่ 6 เคส`, `ทบทวนข้อพลาด`, `สุ่ม 1 เคส`) in one streamlined card.
   - **Responsive Split Grid (`.drill-workbench`)**:
     - `< 960px`: Single-column vertical stack optimized for one-handed mobile scrolling.
     - `>= 960px`: `grid-template-columns: minmax(340px, 5fr) minmax(440px, 7fr); gap: 1.25rem; align-items: start;`.
   - **Left Pane (`.drill-left-pane`, sticky on `>= 960px`)**:
     - **Business Document Voucher (`.voucher-sheet`)**: Crisp document header with Thai tax document badge (`#case-doc-type`), `#case-doc-no`, `#case-date`, `#case-category-badge`, and `#case-difficulty-badge`. Scenario text (`#case-scenario-text`) upgrades numbers (matching `\d[\d,]*(?:\.\d+)?` with numeric value `>= 1` excluding dates/codes where appropriate, specifically numbers followed by `บาท`, `%`, `เดือน`, `ปี`, `วัน`) into clickable `.scenario-num-chip` pills that load the figure into `#calc-expression-input` and open `#calc-drawer` with a subtle highlight.
     - **Hint & Tax Quick-Calculator Drawers**: `#toggle-hint-btn` (`💡 คำใบ้`) and `#toggle-calc-btn` (`🧮 เครื่องคิดเลขภาษี`). On desktop (`>= 960px`), `#calc-drawer` opens by default on initial load (builder call: saves a click on large screens while remaining collapsible); on mobile (`< 960px`), `#calc-drawer` starts collapsed to keep the journal visible right away and opens on tap or when tapping a scenario number chip.
   - **Right Pane (`.drill-right-pane`)**:
     - **General Journal Studio (`.ledger-studio`)**:
       - Quick-pick account chips (`#account-chip-pool`) styled as tactile rounded pills showing `code` + `name` + `✓` when active in rows.
       - Tactile Journal Rows (`#journal-rows-container`): Each `.journal-row` has a pill `Dr. / Cr.` segmented switch, readable account `<select>`, `JetBrains Mono` Baht `<input inputmode="decimal">`, and remove button. `Cr.` rows display a warm amber left accent bar and subtle indent; `Dr.` rows display a deep emerald/lime left accent bar.
       - **Live Balance Scale Bar (`.balance-bar`)**: Displays `รวมเดบิต` and `รวมเครดิต` figures, `#balance-status-pill`, and a dual-track visual proportion bar (`#balance-meter-dr` vs `#balance-meter-cr`) that smoothly animates width ratios as amounts change.
       - **Primary CTA & Secondary Controls**: Full-width vivid lime pill `#check-answer-btn` (`ตรวจคำตอบสมุดรายวัน`) on mobile (auto-width pill on desktop) + `#next-case-btn` (`ไปเคสถัดไป →`), alongside compact secondary pills (`+ เพิ่มบรรทัด`, `ตั้งโครง Dr./Cr.`, `ล้างคำตอบ`, `ดูเฉลย`). Desktop shortcut hint (`Ctrl+Enter ตรวจคำตอบ`) shown subtly on wide screens.
     - **Feedback & Canonical Solution (`#feedback-panel`)**: High-contrast pass/retry banner, line-level diagnostics, double-ruled Thai canonical journal table, step-by-step math card, and Revenue Department pro-tip card.

3. **View 2 — 50-Case Library (`#view-library`)**:
   - 5 FinTech Category Mastery Cards (`#category-cards-grid`) featuring category badge, mastery percentage pill, lime/forest progress bar, review-due badge, and `ฝึกหมวดนี้ →` pill CTA.
   - Streamlined filter bar (`#library-search-input` + 3 pill-styled selects) and tactile `.case-list-item` cards with `#01` mono index, bookmark star, metadata subtitle, and status pill.

4. **View 3 — Mastery Stats, Tax Cheat-Sheet & COA (`#view-stats`)**:
   - 4 FinTech KPI stat cards (`ความสำเร็จสะสม`, `ฝึกต่อเนื่องสูงสุด`, `เวลาฝึกสะสม`, `ความแม่นยำเฉลี่ย`) with large `JetBrains Mono` figures, plus a new **Category Mastery Overview (`#stats-category-breakdown`)** card showing progress bars across all 5 accounting domains at a glance.
   - Clean 2-column reference grid: **Thai Tax & SSO Formula Cheat-Sheet** (with mono formula pills) + **Searchable Chart of Accounts** (`#coa-search-input` + `#coa-table-tbody`), followed by Backup/Restore JSON card.

---

## 6. Builder Calls (Left to Implementation)
- Exact regex boundary for clickable `.scenario-num-chip` pills so document numbers (`INV-2601-029`), statutory form names (`ภ.พ.30`, `ภ.ง.ด.53`, `ม.33`), and calendar years (`2569`) are **never** turned into calculator chips — only monetary amounts (`... บาท`) and explicit percentages (`...%`) are chipified, using safe HTML escaping before replacement.
- Exact CSS keyframe timing (`180ms–240ms`) for panel entrance and balance-bar transitions.
- Adding keyboard shortcuts (`Alt+C`, `Alt+H`, `Alt+N`) safely so they never hijack normal typing when focused inside text inputs (except `Ctrl/Cmd + Enter` which intentionally submits).
