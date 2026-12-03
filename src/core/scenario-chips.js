import { evaluateMathExpression, parseBaht } from './calculator.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const SCENARIO_AMOUNT_OR_RATE_RE = /(?<![A-Za-z0-9.\-])((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(\s*(?:บาท|%))/g;

export function renderScenarioWithChips(scenarioText) {
  const safe = escapeHtml(scenarioText);
  return safe.replace(SCENARIO_AMOUNT_OR_RATE_RE, (fullMatch, rawNum) => {
    const normalized = rawNum.replace(/,/g, '');
    return `<button type="button" class="scenario-num-chip" data-scenario-num="${normalized}" title="แตะเพื่อส่งยอดเข้าเครื่องคิดเลข">${fullMatch}</button>`;
  });
}

export function applyScenarioChipToCalculator(currentExpr, rawChipNum, isPercent = false) {
  const numVal = parseBaht(rawChipNum);
  if (!Number.isFinite(numVal) || numVal <= 0) {
    return { nextExpr: String(currentExpr || ''), insertValue: null, needsBaseHint: false };
  }

  if (!isPercent) {
    return { nextExpr: String(numVal), insertValue: numVal, needsBaseHint: false };
  }

  const trimmed = String(currentExpr || '').trim();
  const existingVal = evaluateMathExpression(trimmed) ?? parseBaht(trimmed);
  if (Number.isFinite(existingVal) && existingVal > 0 && !trimmed.endsWith('%')) {
    const baseStr = /^[0-9.,\s]+$/.test(trimmed) ? String(existingVal) : `(${trimmed})`;
    const nextExpr = `${baseStr} * ${numVal}%`;
    const evaluated = evaluateMathExpression(nextExpr);
    return {
      nextExpr,
      insertValue: evaluated,
      needsBaseHint: false
    };
  }

  return {
    nextExpr: `${numVal}%`,
    insertValue: null,
    needsBaseHint: true
  };
}

export function computeBalanceMeter(totalDr, totalCr) {
  const dr = Math.max(0, Number(totalDr) || 0);
  const cr = Math.max(0, Number(totalCr) || 0);
  const sum = dr + cr;

  if (sum <= 0) {
    return { drPct: 0, crPct: 0, isBalanced: false, isEmpty: true };
  }

  const isBalanced = Math.abs(dr - cr) < 0.005 && dr > 0;
  if (isBalanced) {
    return { drPct: 50, crPct: 50, isBalanced: true, isEmpty: false };
  }

  const drPct = Math.round((dr / sum) * 1000) / 10;
  const crPct = Math.round((100 - drPct) * 10) / 10;
  return { drPct, crPct, isBalanced: false, isEmpty: false };
}
