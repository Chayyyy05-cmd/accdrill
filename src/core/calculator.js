export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function parseBaht(input) {
  if (input === null || input === undefined) return 0;
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0) return Number.NaN;
    return round2(input);
  }
  const cleaned = String(input)
    .replace(/บาท|฿|THB/gi, '')
    .replace(/,/g, '')
    .trim();
  if (cleaned === '') return 0;
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return Number.NaN;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return Number.NaN;
  return round2(num);
}

export function formatBaht(amount, { showDecimals = false } = {}) {
  const num = round2(Number(amount) || 0);
  const hasDecimals = Math.abs(num - Math.trunc(num)) > 0.001;
  return num.toLocaleString('en-US', {
    minimumFractionDigits: showDecimals || hasDecimals ? 2 : 0,
    maximumFractionDigits: 2
  });
}

/**
 * Safe arithmetic expression evaluator (shunting-yard) with zero eval().
 * Supports +, -, *, ×, /, ÷, parentheses, commas in numbers, and postfix %.
 */
export function evaluateMathExpression(expr) {
  if (typeof expr !== 'string') return null;
  const normalized = expr
    .replace(/,/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '');

  if (!normalized || !/^[0-9.+\-*/()%]+$/.test(normalized)) return null;

  const tokens = [];
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if (/\d|\./.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < normalized.length && /\d|\./.test(normalized[i])) {
        if (normalized[i] === '.') dotCount += 1;
        numStr += normalized[i];
        i += 1;
      }
      if (dotCount > 1 || numStr === '.') return null;
      let val = Number(numStr);
      if (i < normalized.length && normalized[i] === '%') {
        val /= 100;
        i += 1;
      }
      tokens.push({ type: 'num', value: val });
    } else if ('+-*/()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
    } else {
      return null;
    }
  }

  const precedence = { '+': 1, '-': 1, '*': 2, '/': 2 };
  const output = [];
  const ops = [];

  for (let idx = 0; idx < tokens.length; idx += 1) {
    const t = tokens[idx];
    if (t.type === 'num') {
      output.push(t.value);
    } else if (t.value === '(') {
      ops.push(t.value);
    } else if (t.value === ')') {
      while (ops.length && ops[ops.length - 1] !== '(') {
        if (!applyTopOp(output, ops.pop())) return null;
      }
      if (ops.pop() !== '(') return null;
    } else {
      const prev = tokens[idx - 1];
      if ((t.value === '+' || t.value === '-') && (!prev || (prev.type === 'op' && prev.value !== ')'))) {
        output.push(0);
      }
      while (
        ops.length &&
        ops[ops.length - 1] !== '(' &&
        precedence[ops[ops.length - 1]] >= precedence[t.value]
      ) {
        if (!applyTopOp(output, ops.pop())) return null;
      }
      ops.push(t.value);
    }
  }

  while (ops.length) {
    const op = ops.pop();
    if (op === '(') return null;
    if (!applyTopOp(output, op)) return null;
  }

  if (output.length !== 1 || !Number.isFinite(output[0])) return null;
  return round2(output[0]);
}

function applyTopOp(stack, op) {
  if (stack.length < 2) return false;
  const b = stack.pop();
  const a = stack.pop();
  if (op === '+') stack.push(a + b);
  else if (op === '-') stack.push(a - b);
  else if (op === '*') stack.push(a * b);
  else if (op === '/') {
    if (Math.abs(b) < 1e-12) return false;
    stack.push(a / b);
  } else return false;
  return true;
}

export function computeThaiTaxQuick(amountInput, mode) {
  const val = parseBaht(amountInput);
  if (!Number.isFinite(val) || val <= 0) return null;

  switch (mode) {
    case 'vat7': {
      const vat = round2(val * 0.07);
      return { base: val, vat, gross: round2(val + vat) };
    }
    case 'extractVat7': {
      const vat = round2((val * 7) / 107);
      const base = round2(val - vat);
      return { base, vat, gross: val };
    }
    case 'wht1':
    case 'wht2':
    case 'wht3':
    case 'wht5': {
      const rateMap = { wht1: 0.01, wht2: 0.02, wht3: 0.03, wht5: 0.05 };
      const wht = round2(val * rateMap[mode]);
      const vat7 = round2(val * 0.07);
      return {
        base: val,
        wht,
        netNoVat: round2(val - wht),
        netWithVat7: round2(val + vat7 - wht)
      };
    }
    case 'grossUp3': {
      const wht = round2((val * 3) / 97);
      return {
        net: val,
        wht,
        assessable: round2(val + wht)
      };
    }
    default:
      return null;
  }
}
