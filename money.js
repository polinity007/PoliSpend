/*
 * PoliSpend money engine.
 *
 * All amounts are stored as integer minor units (kobo for naira,
 * cents for dollars) so totals never suffer floating-point drift:
 * 0.10 + 0.20 is exactly 30 kobo, every time.
 *
 * Works in the browser (window.PoliSpend) and in Node
 * (module.exports), which is how the test suite exercises it.
 */
(function (global) {
  'use strict';

  var EXPENSE_CATEGORIES = [
    'Food', 'Transport', 'Data & Airtime', 'Shopping',
    'Bills', 'Health', 'Entertainment', 'Other'
  ];
  var INCOME_CATEGORIES = ['Salary', 'Business', 'Freelance', 'Gift', 'Other'];

  /*
   * Parse a user-typed amount ("1,500", "1500.50", "₦2,000") into
   * integer minor units. Returns null for anything invalid.
   */
  function parseAmount(input) {
    if (typeof input === 'number') {
      if (!Number.isFinite(input) || input < 0) return null;
      return Math.round(input * 100);
    }
    var cleaned = String(input).trim().replace(/[₦$€£,\s]/g, '');
    if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
    var parts = cleaned.split('.');
    var major = parseInt(parts[0], 10);
    var minor = parts[1] ? parseInt((parts[1] + '0').slice(0, 2), 10) : 0;
    return major * 100 + minor;
  }

  /* Format integer minor units as "₦1,500.50" (symbol configurable). */
  function formatMoney(minorUnits, symbol) {
    var sign = minorUnits < 0 ? '-' : '';
    var abs = Math.abs(Math.round(minorUnits));
    var major = Math.floor(abs / 100);
    var minor = abs % 100;
    var majorText = String(major).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var minorText = minor === 0 ? '' : '.' + String(minor).padStart(2, '0');
    return sign + (symbol || '₦') + majorText + minorText;
  }

  function isValidDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    var parts = value.split('-').map(Number);
    var d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.getFullYear() === parts[0] &&
      d.getMonth() === parts[1] - 1 &&
      d.getDate() === parts[2];
  }

  /*
   * Validate a transaction before it is stored. Returns a list of
   * human-readable problems; an empty list means it is good to save.
   */
  function validateTransaction(txn) {
    var problems = [];
    if (!txn || (txn.type !== 'income' && txn.type !== 'expense')) {
      problems.push('Choose income or expense.');
    }
    if (!txn || !Number.isInteger(txn.amount) || txn.amount <= 0) {
      problems.push('Enter an amount greater than zero.');
    }
    var allowed = txn && txn.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!txn || allowed.indexOf(txn.category) === -1) {
      problems.push('Pick a category.');
    }
    if (!txn || !isValidDate(txn.date)) {
      problems.push('Pick a valid date.');
    }
    if (txn && txn.note && String(txn.note).length > 120) {
      problems.push('Note is too long (120 characters max).');
    }
    return problems;
  }

  function totals(transactions) {
    var income = 0;
    var expense = 0;
    transactions.forEach(function (txn) {
      if (txn.type === 'income') income += txn.amount;
      else if (txn.type === 'expense') expense += txn.amount;
    });
    return { income: income, expense: expense, balance: income - expense };
  }

  /* monthKey is "YYYY-MM". */
  function filterByMonth(transactions, monthKey) {
    return transactions.filter(function (txn) {
      return txn.date.slice(0, 7) === monthKey;
    });
  }

  /*
   * Spending per category for the given transactions, largest first,
   * each with its share of total spending as a percentage.
   */
  function categorySummary(transactions) {
    var byCategory = {};
    var total = 0;
    transactions.forEach(function (txn) {
      if (txn.type !== 'expense') return;
      byCategory[txn.category] = (byCategory[txn.category] || 0) + txn.amount;
      total += txn.amount;
    });
    return Object.keys(byCategory)
      .map(function (category) {
        return {
          category: category,
          amount: byCategory[category],
          percent: total === 0 ? 0 : Math.round((byCategory[category] / total) * 1000) / 10
        };
      })
      .sort(function (a, b) { return b.amount - a.amount; });
  }

  /*
   * Income vs expense for the last `count` months ending at
   * `endMonthKey` ("YYYY-MM"), oldest first — chart-ready.
   */
  function monthlySeries(transactions, endMonthKey, count) {
    var parts = endMonthKey.split('-');
    var endYear = parseInt(parts[0], 10);
    var endMonth = parseInt(parts[1], 10) - 1;
    var series = [];
    for (var i = count - 1; i >= 0; i--) {
      var d = new Date(endYear, endMonth - i, 1);
      var key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      var monthTxns = filterByMonth(transactions, key);
      var t = totals(monthTxns);
      series.push({
        month: key,
        label: d.toLocaleDateString('en-GB', { month: 'short' }),
        income: t.income,
        expense: t.expense
      });
    }
    return series;
  }

  /*
   * Budget status per category for one month. budgets maps category
   * to a monthly limit in minor units. percent can exceed 100.
   */
  function budgetStatus(transactions, budgets, monthKey) {
    var spent = {};
    filterByMonth(transactions, monthKey).forEach(function (txn) {
      if (txn.type === 'expense') {
        spent[txn.category] = (spent[txn.category] || 0) + txn.amount;
      }
    });
    return Object.keys(budgets)
      .filter(function (category) { return budgets[category] > 0; })
      .map(function (category) {
        var used = spent[category] || 0;
        var limit = budgets[category];
        return {
          category: category,
          spent: used,
          limit: limit,
          remaining: limit - used,
          percent: Math.round((used / limit) * 1000) / 10,
          over: used > limit
        };
      })
      .sort(function (a, b) { return b.percent - a.percent; });
  }

  function csvEscape(value) {
    var text = String(value === null || value === undefined ? '' : value);
    return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  /* Export transactions as CSV, newest first, amounts in major units. */
  function toCSV(transactions) {
    var rows = [['Date', 'Type', 'Category', 'Note', 'Amount']];
    transactions
      .slice()
      .sort(function (a, b) { return b.date.localeCompare(a.date); })
      .forEach(function (txn) {
        rows.push([
          txn.date,
          txn.type,
          txn.category,
          txn.note || '',
          (txn.amount / 100).toFixed(2)
        ]);
      });
    return rows.map(function (row) { return row.map(csvEscape).join(','); }).join('\n');
  }

  var api = {
    EXPENSE_CATEGORIES: EXPENSE_CATEGORIES,
    INCOME_CATEGORIES: INCOME_CATEGORIES,
    parseAmount: parseAmount,
    formatMoney: formatMoney,
    isValidDate: isValidDate,
    validateTransaction: validateTransaction,
    totals: totals,
    filterByMonth: filterByMonth,
    categorySummary: categorySummary,
    monthlySeries: monthlySeries,
    budgetStatus: budgetStatus,
    toCSV: toCSV
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.PoliSpend = api;
})(typeof window !== 'undefined' ? window : globalThis);
