import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  renderScenarioWithChips,
  computeBalanceMeter,
  applyScenarioChipToCalculator
} from '../src/core/scenario-chips.js';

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
  assert.equal(escapeHtml('<b>"test"</b>'), '&lt;b&gt;&quot;test&quot;&lt;/b&gt;');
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

test('applyScenarioChipToCalculator composes base * rate% when tapping percentage chip and never offers bare rate as Baht', () => {
  const bahtTap = applyScenarioChipToCalculator('', '100000', false);
  assert.deepEqual(bahtTap, {
    nextExpr: '100000',
    insertValue: 100000,
    needsBaseHint: false
  });

  const pctAfterBaht = applyScenarioChipToCalculator('100000', '10', true);
  assert.deepEqual(pctAfterBaht, {
    nextExpr: '100000 * 10%',
    insertValue: 10000,
    needsBaseHint: false
  });

  const pctAlone = applyScenarioChipToCalculator('', '7', true);
  assert.deepEqual(pctAlone, {
    nextExpr: '7%',
    insertValue: null,
    needsBaseHint: true
  });
});
