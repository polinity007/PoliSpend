/*
 * PoliSpend money-engine tests. Run with:  node tests/money.test.js
 * Exits non-zero if any check fails.
 */
'use strict';

const M = require('../money.js');

let passed = 0;
let failed = 0;

function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passed++;
  else {
    failed++;
    console.error(`FAIL ${name}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  }
}

// Parsing into integer kobo
check('parse plain', M.parseAmount('1500'), 150000);
check('parse decimals', M.parseAmount('1500.50'), 150050);
check('parse one decimal', M.parseAmount('99.9'), 9990);
check('parse commas and symbol', M.parseAmount('₦2,000'), 200000);
check('parse zero', M.parseAmount('0'), 0);
check('parse rejects letters', M.parseAmount('abc'), null);
check('parse rejects negative', M.parseAmount('-50'), null);
check('parse rejects 3 decimals', M.parseAmount('1.234'), null);
check('parse rejects empty', M.parseAmount(''), null);

// No floating-point drift: 10 kobo + 20 kobo is exactly 30 kobo
check('exact kobo maths', M.parseAmount('0.10') + M.parseAmount('0.20'), 30);

// Formatting
check('format whole', M.formatMoney(150000), '₦1,500');
check('format kobo', M.formatMoney(150050), '₦1,500.50');
check('format millions', M.formatMoney(123456789), '₦1,234,567.89');
check('format negative', M.formatMoney(-50000), '-₦500');
check('format other symbol', M.formatMoney(2500, '$'), '$25');

// Validation
check('valid transaction', M.validateTransaction(
  { type: 'expense', amount: 50000, category: 'Food', date: '2026-12-28', note: 'Lunch' }
), []);
check('zero amount rejected', M.validateTransaction(
  { type: 'expense', amount: 0, category: 'Food', date: '2026-12-28' }
).length > 0, true);
check('wrong category rejected', M.validateTransaction(
  { type: 'income', amount: 100, category: 'Food', date: '2026-12-28' }
).length > 0, true);
check('bad date rejected', M.validateTransaction(
  { type: 'expense', amount: 100, category: 'Food', date: '2026-02-30' }
).length > 0, true);

// Totals and month filtering
const txns = [
  { id: '1', type: 'income', amount: 50000000, category: 'Salary', note: '', date: '2026-12-01' },
  { id: '2', type: 'expense', amount: 250000, category: 'Food', note: '', date: '2026-12-03' },
  { id: '3', type: 'expense', amount: 150000, category: 'Transport', note: '', date: '2026-12-10' },
  { id: '4', type: 'expense', amount: 100000, category: 'Food', note: '', date: '2026-11-15' }
];
check('totals', M.totals(txns), { income: 50000000, expense: 500000, balance: 49500000 });
check('filter month count', M.filterByMonth(txns, '2026-12').length, 3);
check('filter empty month', M.filterByMonth(txns, '2026-01').length, 0);

// Category summary with percentages, largest first
const summary = M.categorySummary(M.filterByMonth(txns, '2026-12'));
check('top category', summary[0], { category: 'Food', amount: 250000, percent: 62.5 });
check('second category', summary[1], { category: 'Transport', amount: 150000, percent: 37.5 });

// Monthly series across a year boundary
const series = M.monthlySeries(txns, '2027-01', 3);
check('series length', series.length, 3);
check('series months', series.map(s => s.month), ['2026-11', '2026-12', '2027-01']);
check('series december expense', series[1].expense, 400000);
check('series january zero', series[2].income + series[2].expense, 0);

// Budgets, including going over
const budgets = M.budgetStatus(txns, { Food: 200000, Transport: 200000 }, '2026-12');
check('budget over flagged', budgets[0].category, 'Food');
check('budget over true', budgets[0].over, true);
check('budget percent', budgets[0].percent, 125);
check('budget remaining negative', budgets[0].remaining, -50000);
check('budget under', budgets[1].over, false);

// CSV export escapes commas and quotes in notes
const csv = M.toCSV([
  { type: 'expense', amount: 123450, category: 'Food', note: 'Rice, "special"', date: '2026-12-05' }
]);
check('csv header', csv.split('\n')[0], 'Date,Type,Category,Note,Amount');
check('csv escaped row', csv.split('\n')[1], '2026-12-05,expense,Food,"Rice, ""special""",1234.50');

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
