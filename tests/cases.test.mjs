import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNTS, getAccountByCode } from '../src/data/accounts.js';
import { CATEGORIES, CASES } from '../src/data/cases.js';

test('ACCOUNTS provides complete Thai Chart of Accounts with unique codes', () => {
  assert.ok(Array.isArray(ACCOUNTS), 'ACCOUNTS must be an array');
  assert.ok(ACCOUNTS.length >= 40, 'Chart of accounts should cover at least 40 standard Thai accounts');

  const seenCodes = new Set();
  const validTypes = new Set(['asset', 'contra-asset', 'liability', 'equity', 'revenue', 'contra-revenue', 'expense']);

  for (const acc of ACCOUNTS) {
    assert.match(acc.code, /^\d{4}$/, `Account code ${acc.code} must be 4 digits`);
    assert.ok(!seenCodes.has(acc.code), `Duplicate account code ${acc.code}`);
    seenCodes.add(acc.code);
    assert.ok(acc.name && acc.name.trim().length > 1, `Account ${acc.code} needs Thai name`);
    assert.ok(validTypes.has(acc.type), `Invalid account type ${acc.type} on ${acc.code}`);
    assert.deepEqual(getAccountByCode(acc.code), acc);
  }
});

test('CATEGORIES has exactly 5 Thai accounting practice categories', () => {
  assert.equal(CATEGORIES.length, 5);
  const expectedIds = ['cat-vat', 'cat-wht', 'cat-payroll', 'cat-assets', 'cat-closing'];
  assert.deepEqual(CATEGORIES.map((c) => c.id), expectedIds);
  for (const cat of CATEGORIES) {
    assert.ok(cat.title.length > 4);
    assert.ok(cat.shortTitle.length > 2);
    assert.ok(cat.description.length > 10);
  }
});

test('CASES contains 50 authentic cases evenly distributed (10 per category) and strictly balanced Dr === Cr', () => {
  assert.equal(CASES.length, 50, 'Must have exactly 50 cases');

  const countsByCategory = new Map(CATEGORIES.map((c) => [c.id, 0]));
  const seenIds = new Set();
  const seenTitles = new Set();
  const validDifficulties = new Set(['easy', 'medium', 'hard']);

  for (const c of CASES) {
    assert.ok(!seenIds.has(c.id), `Duplicate case id: ${c.id}`);
    seenIds.add(c.id);
    assert.ok(!seenTitles.has(c.title), `Duplicate case title: ${c.title}`);
    seenTitles.add(c.title);

    assert.ok(countsByCategory.has(c.categoryId), `Unknown categoryId ${c.categoryId} on ${c.id}`);
    countsByCategory.set(c.categoryId, countsByCategory.get(c.categoryId) + 1);

    assert.ok(validDifficulties.has(c.difficulty), `Invalid difficulty on ${c.id}`);
    assert.ok(c.docType && c.docNo && c.date, `Missing document header fields on ${c.id}`);
    assert.ok(c.scenario && c.scenario.length >= 25, `Scenario too short on ${c.id}`);
    assert.ok(c.hint && c.hint.length >= 10, `Hint missing on ${c.id}`);
    assert.ok(c.explanation && c.explanation.length >= 25, `Explanation missing on ${c.id}`);
    assert.ok(c.proTip && c.proTip.length >= 15, `Pro tip missing on ${c.id}`);

    assert.ok(Array.isArray(c.accountChoices), `accountChoices missing on ${c.id}`);
    assert.ok(
      c.accountChoices.length >= 5 && c.accountChoices.length <= 9,
      `accountChoices on ${c.id} must have 5..9 options, got ${c.accountChoices.length}`
    );
    const choiceSet = new Set(c.accountChoices);
    assert.equal(choiceSet.size, c.accountChoices.length, `Duplicate accountChoices on ${c.id}`);
    for (const code of c.accountChoices) {
      assert.ok(getAccountByCode(code), `Unknown account code ${code} in choices of ${c.id}`);
    }

    assert.ok(Array.isArray(c.solution) && c.solution.length >= 2, `Solution on ${c.id} needs >= 2 lines`);

    let sumDr = 0;
    let sumCr = 0;
    const solutionCodes = new Set();

    for (const line of c.solution) {
      assert.ok(line.side === 'Dr' || line.side === 'Cr', `Invalid side ${line.side} on ${c.id}`);
      assert.ok(getAccountByCode(line.accountCode), `Unknown solution account ${line.accountCode} on ${c.id}`);
      assert.ok(
        choiceSet.has(line.accountCode),
        `Solution account ${line.accountCode} missing from accountChoices on ${c.id}`
      );
      assert.ok(typeof line.amount === 'number' && line.amount > 0, `Invalid amount on ${c.id}`);
      const rounded = Math.round(line.amount * 100) / 100;
      assert.ok(Math.abs(line.amount - rounded) < 1e-6, `Amount ${line.amount} has >2 decimals on ${c.id}`);

      solutionCodes.add(line.accountCode);
      if (line.side === 'Dr') sumDr += line.amount;
      else sumCr += line.amount;
    }

    assert.ok(
      choiceSet.size >= solutionCodes.size + 2,
      `Case ${c.id} should include at least 2 distractor accounts in accountChoices`
    );
    assert.ok(
      Math.abs(sumDr - sumCr) < 0.005,
      `Unbalanced journal entry on ${c.id}: Dr=${sumDr.toFixed(2)} vs Cr=${sumCr.toFixed(2)}`
    );
  }

  for (const [catId, count] of countsByCategory.entries()) {
    assert.equal(count, 10, `Category ${catId} must have exactly 10 cases, got ${count}`);
  }
});
