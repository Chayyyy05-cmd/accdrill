import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseBaht,
  formatBaht,
  evaluateMathExpression,
  computeThaiTaxQuick
} from '../src/core/calculator.js';
import {
  summarizeLines,
  evaluateJournalSubmission
} from '../src/core/evaluator.js';
import { getCaseById } from '../src/data/cases.js';

test('parseBaht handles formatted Thai Baht strings, whitespace, and invalid input', () => {
  assert.equal(parseBaht('21,400.00'), 21400);
  assert.equal(parseBaht(' 14,850.50 บาท '), 14850.5);
  assert.equal(parseBaht(''), 0);
  assert.equal(parseBaht(null), 0);
  assert.equal(parseBaht(53500), 53500);
  assert.ok(Number.isNaN(parseBaht('abc')));
  assert.ok(Number.isNaN(parseBaht('-500')));
});

test('formatBaht formats integers cleanly and preserves satang when present', () => {
  assert.equal(formatBaht(53500), '53,500');
  assert.equal(formatBaht(14850.5), '14,850.50');
  assert.equal(formatBaht(1400, { showDecimals: true }), '1,400.00');
});

test('evaluateMathExpression safely computes accounting formulas with commas and percentages', () => {
  assert.equal(evaluateMathExpression('50,000 * 7%'), 3500);
  assert.equal(evaluateMathExpression('21,400 * 7 / 107'), 1400);
  assert.equal(evaluateMathExpression('(125000 - 5000) ÷ 5'), 24000);
  assert.equal(evaluateMathExpression('15000 × 1.04'), 15600);
  assert.equal(evaluateMathExpression('invalid + *'), null);
});

test('computeThaiTaxQuick calculates VAT 7%, reverse VAT 7/107, WHT 1/2/3/5%, and gross-up 3%', () => {
  assert.deepEqual(computeThaiTaxQuick(20000, 'vat7'), {
    base: 20000,
    vat: 1400,
    gross: 21400
  });
  assert.deepEqual(computeThaiTaxQuick(21400, 'extractVat7'), {
    base: 20000,
    vat: 1400,
    gross: 21400
  });
  assert.deepEqual(computeThaiTaxQuick(15000, 'wht3'), {
    base: 15000,
    wht: 450,
    netNoVat: 14550,
    netWithVat7: 15600
  });
  assert.deepEqual(computeThaiTaxQuick(9700, 'grossUp3'), {
    net: 9700,
    wht: 300,
    assessable: 10000
  });
});

test('evaluateJournalSubmission grades order-independently and aggregates split same-side lines', () => {
  const c15 = getCaseById('case-15'); // Dr 5214 15000, Dr 1150 1050 / Cr 2142 450, Cr 1103 15600
  const reversedOrder = [
    { side: 'Cr', accountCode: '1103', amount: '15,600' },
    { side: 'Dr', accountCode: '1150', amount: '1,050' },
    { side: 'Cr', accountCode: '2142', amount: '450' },
    { side: 'Dr', accountCode: '5214', amount: '15,000' },
    { side: 'Dr', accountCode: '', amount: '' } // trailing blank row ignored
  ];

  const result = evaluateJournalSubmission(c15, reversedOrder);
  assert.equal(result.isCorrect, true);
  assert.equal(result.isBalanced, true);
  assert.equal(result.totalDr, 16050);
  assert.equal(result.totalCr, 16050);
  assert.equal(result.scorePct, 100);
  assert.equal(result.missingLines.length, 0);

  // Split line case-28: Dr 5211 8,000 + Dr 5211 3,440 = 11,440
  const c28 = getCaseById('case-28');
  const splitSubmission = [
    { side: 'Dr', accountCode: '5211', amount: '8000' },
    { side: 'Dr', accountCode: '5211', amount: '3440' },
    { side: 'Dr', accountCode: '1150', amount: '560' },
    { side: 'Dr', accountCode: '1103', amount: '3000' },
    { side: 'Cr', accountCode: '1130', amount: '15000' }
  ];
  const splitResult = evaluateJournalSubmission(c28, splitSubmission);
  assert.equal(splitResult.isCorrect, true);
});

test('evaluateJournalSubmission pinpoints wrong-side, wrong-amount, extra-account, and unbalanced entries', () => {
  const c01 = getCaseById('case-01'); // Dr 5101 50000, Dr 1150 3500, Cr 2101 53500
  const flawed = [
    { side: 'Dr', accountCode: '5101', amount: '50000' },
    { side: 'Cr', accountCode: '1150', amount: '3500' }, // wrong-side!
    { side: 'Cr', accountCode: '2101', amount: '50000' }, // wrong-amount!
    { side: 'Dr', accountCode: '1103', amount: '3500' } // extra-account!
  ];

  const summary = summarizeLines(flawed);
  assert.equal(summary.totalDr, 53500);
  assert.equal(summary.totalCr, 53500);
  assert.equal(summary.isBalanced, true);

  const res = evaluateJournalSubmission(c01, flawed);
  assert.equal(res.isCorrect, false);
  const statuses = res.lineFeedback.map((f) => f.status);
  assert.deepEqual(statuses, ['correct', 'wrong-side', 'wrong-amount', 'extra-account']);
});
