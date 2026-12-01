import { parseBaht, round2 } from './calculator.js';
import { getAccountByCode } from '../data/accounts.js';

export function summarizeLines(rawRows = []) {
  let totalDr = 0;
  let totalCr = 0;

  for (const row of rawRows) {
    const amt = parseBaht(row?.amount);
    if (!Number.isFinite(amt) || amt <= 0) continue;
    if (row?.side === 'Cr') totalCr += amt;
    else totalDr += amt;
  }

  totalDr = round2(totalDr);
  totalCr = round2(totalCr);
  const diff = round2(Math.abs(totalDr - totalCr));

  return {
    totalDr,
    totalCr,
    diff,
    isBalanced: totalDr > 0 && diff < 0.01
  };
}

export function evaluateJournalSubmission(caseItem, rawRows = []) {
  const activeRows = [];
  rawRows.forEach((row, index) => {
    const code = String(row?.accountCode || '').trim();
    const rawAmt = String(row?.amount ?? '').trim();
    if (!code && (rawAmt === '' || rawAmt === '0')) return;
    activeRows.push({
      index,
      side: row?.side === 'Cr' ? 'Cr' : 'Dr',
      accountCode: code,
      amount: parseBaht(row?.amount)
    });
  });

  const { totalDr, totalCr, diff, isBalanced } = summarizeLines(activeRows);

  // Build canonical aggregated solution map: key = `${side}:${accountCode}`
  const expectedByKey = new Map();
  const expectedByAccount = new Map();
  for (const line of caseItem.solution) {
    const key = `${line.side}:${line.accountCode}`;
    expectedByKey.set(key, round2((expectedByKey.get(key) || 0) + line.amount));
    expectedByAccount.set(line.accountCode, line.side);
  }

  // Aggregate user active rows by `${side}:${accountCode}`
  const userAggregated = new Map();
  let hasInvalidInput = false;
  for (const row of activeRows) {
    if (!row.accountCode || !Number.isFinite(row.amount) || row.amount <= 0) {
      hasInvalidInput = true;
      continue;
    }
    const key = `${row.side}:${row.accountCode}`;
    userAggregated.set(key, round2((userAggregated.get(key) || 0) + row.amount));
  }

  const lineFeedback = activeRows.map((row) => {
    if (!row.accountCode || !Number.isFinite(row.amount) || row.amount <= 0) {
      return {
        index: row.index,
        side: row.side,
        accountCode: row.accountCode,
        amount: row.amount,
        status: 'incomplete',
        message: 'กรุณาเลือกชื่อบัญชีและระบุจำนวนเงินที่มากกว่า 0'
      };
    }

    const key = `${row.side}:${row.accountCode}`;
    const accountName = getAccountByCode(row.accountCode)?.name || row.accountCode;

    if (expectedByKey.has(key)) {
      const expectedAmt = expectedByKey.get(key);
      const userTotalForKey = userAggregated.get(key) || 0;
      if (Math.abs(userTotalForKey - expectedAmt) < 0.01) {
        return {
          index: row.index,
          side: row.side,
          accountCode: row.accountCode,
          amount: row.amount,
          status: 'correct',
          message: `${row.side}. ${accountName} ถูกต้อง`
        };
      }
      return {
        index: row.index,
        side: row.side,
        accountCode: row.accountCode,
        amount: row.amount,
        status: 'wrong-amount',
        expectedAmount: expectedAmt,
        message: `${accountName} อยู่ถูกด้านแล้ว แต่ยอดที่ถูกต้องคือ ${expectedAmt.toLocaleString('en-US')} บาท`
      };
    }

    if (expectedByAccount.has(row.accountCode)) {
      const rightSide = expectedByAccount.get(row.accountCode);
      return {
        index: row.index,
        side: row.side,
        accountCode: row.accountCode,
        amount: row.amount,
        status: 'wrong-side',
        expectedSide: rightSide,
        message: `${accountName} ต้องบันทึกด้าน ${rightSide}. ไม่ใช่ ${row.side}.`
      };
    }

    return {
      index: row.index,
      side: row.side,
      accountCode: row.accountCode,
      amount: row.amount,
      status: 'extra-account',
      message: `${accountName} ไม่ได้ใช้ในรายการบัญชีของเคสนี้`
    };
  });

  const missingLines = [];
  let matchedKeys = 0;
  for (const [key, expectedAmt] of expectedByKey.entries()) {
    const [side, accountCode] = key.split(':');
    const userAmt = userAggregated.get(key);
    if (userAmt !== undefined && Math.abs(userAmt - expectedAmt) < 0.01) {
      matchedKeys += 1;
    } else if (userAmt === undefined) {
      missingLines.push({
        side,
        accountCode,
        accountName: getAccountByCode(accountCode)?.name || accountCode,
        amount: expectedAmt
      });
    }
  }

  const exactKeyCountMatch = userAggregated.size === expectedByKey.size;
  const isCorrect =
    !hasInvalidInput &&
    activeRows.length > 0 &&
    isBalanced &&
    exactKeyCountMatch &&
    matchedKeys === expectedByKey.size;

  const rawScore = expectedByKey.size > 0 ? Math.round((matchedKeys / expectedByKey.size) * 100) : 0;
  const scorePct = isCorrect ? 100 : Math.min(95, rawScore);

  let summaryMessage = 'บันทึกสมุดรายวันถูกต้องครบถ้วน สมดุลทั้งเดบิตและเครดิต!';
  if (!isCorrect) {
    if (activeRows.length === 0) {
      summaryMessage = 'ยังไม่ได้เลือกรายการบัญชี ลองเลือกบัญชีและกรอกจำนวนเงินก่อนตรวจคำตอบครับ';
    } else if (!isBalanced) {
      summaryMessage = `ยอดเดบิตและเครดิตยังไม่ดุลกัน (ต่างกันอยู่ ${diff.toLocaleString('en-US')} บาท)`;
    } else {
      summaryMessage = 'ยอดรวมดุลแล้ว แต่ยังมีชื่อบัญชี ด้าน Dr./Cr. หรือตัวเลขบางบรรทัดที่คลาดเคลื่อน';
    }
  }

  return {
    isCorrect,
    isBalanced,
    totalDr,
    totalCr,
    diff,
    scorePct,
    lineFeedback,
    missingLines,
    summaryMessage
  };
}
