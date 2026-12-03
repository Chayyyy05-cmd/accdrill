import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('manifest.webmanifest is valid PWA manifest with Tactile FinTech theme colors, relative paths, and existing icons', () => {
  const manifestPath = path.join(ROOT, 'manifest.webmanifest');
  assert.ok(fs.existsSync(manifestPath), 'manifest.webmanifest must exist');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.short_name, 'AccDrill');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.background_color, '#EEF2EC');
  assert.equal(manifest.theme_color, '#163300');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);

  for (const icon of manifest.icons) {
    assert.ok(icon.src.startsWith('./'), `Icon src must be relative for GitHub Pages: ${icon.src}`);
    const diskPath = path.join(ROOT, icon.src.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(diskPath), `Manifest icon missing on disk: ${icon.src}`);
  }
});

test('sw.js uses accdrill-cache-v2 and precaches every local HTML, CSS, JS module, and icon file using relative paths', () => {
  const swPath = path.join(ROOT, 'sw.js');
  assert.ok(fs.existsSync(swPath), 'sw.js must exist');
  const swContent = fs.readFileSync(swPath, 'utf8');

  assert.match(swContent, /CACHE_NAME\s*=\s*['"]accdrill-cache-v2['"]/);

  const match = swContent.match(/PRECACHE_ASSETS\s*=\s*\[([\s\S]*?)\]/);
  assert.ok(match, 'sw.js must declare PRECACHE_ASSETS array');

  const urls = [...match[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
  assert.ok(urls.includes('./'), 'PRECACHE_ASSETS must include ./');
  assert.ok(urls.includes('./index.html'), 'PRECACHE_ASSETS must include ./index.html');
  assert.ok(urls.includes('./src/core/scenario-chips.js'), 'PRECACHE_ASSETS must include ./src/core/scenario-chips.js');

  for (const rel of urls) {
    assert.ok(rel.startsWith('./'), `Precache asset must start with ./ for subpath support: ${rel}`);
    if (rel === './') continue;
    const diskPath = path.join(ROOT, rel.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(diskPath), `Precached file does not exist on disk: ${rel}`);
  }

  // Ensure every JS and CSS file under src/ is precached so offline ES module loading never fails
  function collectSrcFiles(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...collectSrcFiles(full));
      else if (/\.(js|css)$/.test(entry.name)) {
        out.push('./' + path.relative(ROOT, full).replace(/\\/g, '/'));
      }
    }
    return out;
  }

  const srcFiles = collectSrcFiles(path.join(ROOT, 'src'));
  for (const f of srcFiles) {
    assert.ok(urls.includes(f), `Source file ${f} is missing from sw.js PRECACHE_ASSETS`);
  }
});

test('index.html has semantic SEO structure, Anuphan + JetBrains Mono fonts, split workbench, single h1, and unique element IDs', () => {
  const htmlPath = path.join(ROOT, 'index.html');
  assert.ok(fs.existsSync(htmlPath), 'index.html must exist');
  const html = fs.readFileSync(htmlPath, 'utf8');

  assert.match(html, /<title>[^<]*AccDrill[^<]*<\/title>/);
  assert.match(html, /<meta\s+name="description"\s+content="[^"]{30,}"/);
  assert.match(html, /<link\s+rel="manifest"\s+href="\.\/manifest\.webmanifest"/);
  assert.match(html, /Anuphan/);
  assert.match(html, /JetBrains\+Mono/);
  assert.match(html, /class="[^"]*\bdrill-workbench\b[^"]*"/);
  assert.match(html, /id="balance-meter-dr"/);
  assert.match(html, /id="balance-meter-cr"/);
  assert.match(html, /id="stats-category-breakdown"/);

  const h1Matches = [...html.matchAll(/<h1\b/gi)];
  assert.equal(h1Matches.length, 1, 'index.html must have exactly one <h1>');

  // Verify no root-absolute /src/ or /assets/ links that break GitHub Pages project sites
  assert.doesNotMatch(html, /(?:href|src)=["']\/(src|assets|manifest|sw\.js)/);

  // Verify all static id="..." attributes in index.html are unique
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length >= 25, 'index.html should expose descriptive unique IDs on interactive elements');
  const uniqueIds = new Set(ids);
  assert.equal(uniqueIds.size, ids.length, 'Duplicate element ID found in index.html');
});

test('main.css implements Tactile FinTech tokens, mobile bottom dock, 960px split grid, reduced-motion, and avoids forbidden tropes', () => {
  const cssPath = path.join(ROOT, 'src/styles/main.css');
  assert.ok(fs.existsSync(cssPath), 'src/styles/main.css must exist');
  const css = fs.readFileSync(cssPath, 'utf8');

  assert.match(css, /--brand-lime:\s*#9fe870/i, 'Stylesheet must define --brand-lime: #9FE870');
  assert.match(css, /tabular-nums/, 'Accounting figures must use tabular-nums');
  assert.match(css, /@media\s*\(\s*min-width:\s*960px\s*\)/, 'Stylesheet must include 960px 2-pane split media query');
  assert.match(css, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/, 'Stylesheet must honor prefers-reduced-motion');
  assert.doesNotMatch(css, /background-clip:\s*text/i, 'Avoid gradient text headline trope');
});

test('app.js wires scenario number chips, live balance meter, category breakdown, keyboard shortcuts, and valid DOM IDs', () => {
  const appPath = path.join(ROOT, 'src/ui/app.js');
  const htmlPath = path.join(ROOT, 'index.html');
  const appJs = fs.readFileSync(appPath, 'utf8');
  const html = fs.readFileSync(htmlPath, 'utf8');

  assert.match(appJs, /from\s+['"]\.\.\/core\/scenario-chips\.js['"]/);
  assert.match(appJs, /renderScenarioWithChips/);
  assert.match(appJs, /computeBalanceMeter/);
  assert.match(appJs, /data-scenario-num/);
  assert.match(appJs, /balance-meter-dr/);
  assert.match(appJs, /balance-meter-cr/);
  assert.match(appJs, /stats-category-breakdown/);
  assert.match(appJs, /meta-theme-color/);
  assert.match(appJs, /KeyC/);
  assert.match(appJs, /KeyH/);
  assert.match(appJs, /KeyN/);

  // Every literal getElementById('...') in app.js must exist in index.html
  const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  const referencedIds = [...appJs.matchAll(/getElementById\(\s*['"]([^'"]+)['"]\s*\)/g)].map(
    (m) => m[1]
  );
  for (const refId of referencedIds) {
    assert.ok(htmlIds.has(refId), `app.js references #${refId} which is missing in index.html`);
  }
});

test('CSS enforces global [hidden] override, >=42px mobile tap targets, dark side-btn contrast, and non-overflowing split journal rows', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/styles/main.css'), 'utf8');

  // 1. Global [hidden] rule prevents .btn / .icon-btn display:inline-flex from overriding hidden attribute
  assert.match(css, /(?:^|\n)\[hidden\]\s*\{\s*display:\s*none\s*!important;/);

  // 2. Mobile (< 680px) interactive tap targets must be at least 42px
  const preTabletCss = css.split('@media (min-width: 680px)')[0];
  for (const selector of [
    '.timer-pill',
    '.icon-btn',
    '.queue-dot',
    '.btn-sm',
    '.tax-chip',
    '.insert-num-chip',
    '.account-chip',
    '.side-toggle',
    '.remove-row-btn'
  ]) {
    const escaped = selector.replace('.', '\\.');
    const blockMatch = preTabletCss.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([\\s\\S]*?)\\}`));
    assert.ok(blockMatch, `Missing mobile rule block for ${selector}`);
    const heightMatch = blockMatch[1].match(/(?:min-height|height):\s*(\d+)px/);
    assert.ok(
      heightMatch && Number(heightMatch[1]) >= 42,
      `${selector} mobile height/min-height must be >= 42px, got: ${heightMatch?.[0] || 'none'}`
    );
  }

  // 3. Inactive .side-btn uses --ink-secondary (not --ink-muted) for >= 4.5:1 dark mode contrast
  const sideBtnBlock = preTabletCss.match(/\.side-btn\s*\{([\s\S]*?)\}/);
  assert.ok(sideBtnBlock && /color:\s*var\(--ink-secondary\)/.test(sideBtnBlock[1]));

  // 4. 4-column single-row .journal-row is bounded so 960px-1139px split right pane does not overflow
  assert.match(css, /@media\s*\(\s*min-width:\s*1140px\s*\)/);
});

test('ARIA states, progressbar attributes, % chip handler, and keydown repeat/shift guards are wired', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'src/ui/app.js'), 'utf8');

  assert.match(html, /id="today-progress-track"[^>]*role="progressbar"/);
  assert.match(html, /aria-valuenow="0"/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /aria-current="page"/);

  assert.match(appJs, /applyScenarioChipToCalculator/);
  assert.match(appJs, /aria-current/);
  assert.match(appJs, /aria-pressed/);
  assert.match(appJs, /aria-expanded/);
  assert.match(appJs, /aria-valuenow/);
  assert.match(appJs, /e\.repeat/);
  assert.match(appJs, /!e\.shiftKey/);
});
