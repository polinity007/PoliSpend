/*
 * PoliSpend UI — dashboard, chart, budgets, transaction CRUD,
 * search/filter and CSV export, wired to the engine in money.js.
 * Everything is stored in localStorage on this device only.
 */
(function () {
  'use strict';

  var M = window.PoliSpend;

  var els = {};
  [
    'balanceValue', 'incomeValue', 'expenseValue', 'monthInput', 'chart',
    'breakdownCard', 'categoryBreakdown', 'budgetList', 'budgetForm',
    'budgetCategory', 'budgetAmount', 'budgetHint', 'formTitle', 'txnForm',
    'typeExpense', 'typeIncome', 'amountInput', 'categoryInput', 'dateInput',
    'noteInput', 'formError', 'submitBtn', 'cancelEdit', 'searchInput',
    'filterType', 'txnList', 'emptyState', 'demoBtn', 'exportBtn',
    'clearAllBtn', 'currencySelect', 'themeToggle'
  ].forEach(function (id) { els[id] = document.getElementById(id); });

  function load(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
      '-' + String(d.getDate()).padStart(2, '0');
  }

  var state = {
    transactions: load('polispend-transactions', []),
    budgets: load('polispend-budgets', {}),
    currency: load('polispend-currency', '₦'),
    month: todayKey().slice(0, 7),
    type: 'expense',
    editingId: null
  };

  function money(minor) { return M.formatMoney(minor, state.currency); }

  function monthLabel(monthKey) {
    var parts = monthKey.split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, 1)
      .toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }

  function persist() {
    save('polispend-transactions', state.transactions);
    save('polispend-budgets', state.budgets);
    save('polispend-currency', state.currency);
  }

  /* ---------- rendering ---------- */

  function renderSummary() {
    var all = M.totals(state.transactions);
    var month = M.totals(M.filterByMonth(state.transactions, state.month));
    els.balanceValue.textContent = money(all.balance);
    els.balanceValue.classList.toggle('negative', all.balance < 0);
    els.incomeValue.textContent = money(month.income);
    els.expenseValue.textContent = money(month.expense);
    document.querySelectorAll('.month-name').forEach(function (el) {
      el.textContent = monthLabel(state.month);
    });
  }

  function renderChart() {
    var canvas = els.chart;
    var series = M.monthlySeries(state.transactions, state.month, 6);
    var dpr = window.devicePixelRatio || 1;
    var width = canvas.clientWidth || 480;
    var height = 180;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    var ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    var styles = getComputedStyle(document.documentElement);
    var incomeColor = styles.getPropertyValue('--income').trim() || '#4cc38a';
    var expenseColor = styles.getPropertyValue('--expense').trim() || '#e07a6a';
    var mutedColor = styles.getPropertyValue('--muted').trim() || '#9db1d1';

    var max = Math.max.apply(null, series.map(function (s) {
      return Math.max(s.income, s.expense);
    }).concat([1]));
    var chartHeight = height - 34;
    var groupWidth = width / series.length;
    var barWidth = Math.min(22, groupWidth / 3.4);

    ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';

    series.forEach(function (point, i) {
      var center = groupWidth * i + groupWidth / 2;
      var incomeH = (point.income / max) * chartHeight;
      var expenseH = (point.expense / max) * chartHeight;
      ctx.fillStyle = incomeColor;
      ctx.fillRect(center - barWidth - 2, chartHeight - incomeH, barWidth, incomeH);
      ctx.fillStyle = expenseColor;
      ctx.fillRect(center + 2, chartHeight - expenseH, barWidth, expenseH);
      ctx.fillStyle = mutedColor;
      ctx.fillText(point.label, center, height - 12);
    });
  }

  function renderBreakdown() {
    var summary = M.categorySummary(M.filterByMonth(state.transactions, state.month));
    els.breakdownCard.hidden = summary.length === 0;
    els.categoryBreakdown.innerHTML = '';
    summary.forEach(function (row) {
      var wrap = document.createElement('div');
      wrap.className = 'breakdown-row';
      var top = document.createElement('div');
      top.className = 'breakdown-top';
      var name = document.createElement('span');
      name.textContent = row.category;
      var amount = document.createElement('span');
      amount.className = 'amount';
      amount.textContent = money(row.amount) + ' · ' + row.percent + '%';
      top.appendChild(name);
      top.appendChild(amount);
      var bar = document.createElement('div');
      bar.className = 'bar';
      var fill = document.createElement('i');
      fill.style.width = Math.min(100, row.percent) + '%';
      bar.appendChild(fill);
      wrap.appendChild(top);
      wrap.appendChild(bar);
      els.categoryBreakdown.appendChild(wrap);
    });
  }

  function renderBudgets() {
    var statuses = M.budgetStatus(state.transactions, state.budgets, state.month);
    els.budgetList.innerHTML = '';
    els.budgetHint.hidden = statuses.length > 0;
    statuses.forEach(function (status) {
      var wrap = document.createElement('div');
      wrap.className = 'budget-row';
      var top = document.createElement('div');
      top.className = 'budget-top';
      var name = document.createElement('span');
      name.textContent = status.category;
      var amount = document.createElement('span');
      amount.className = 'amount' + (status.over ? ' over-text' : '');
      amount.textContent = status.over
        ? money(status.spent) + ' of ' + money(status.limit) + ' — over by ' + money(-status.remaining)
        : money(status.spent) + ' of ' + money(status.limit) + ' · ' + money(status.remaining) + ' left';
      top.appendChild(name);
      top.appendChild(amount);
      var bar = document.createElement('div');
      bar.className = 'bar';
      var fill = document.createElement('i');
      fill.style.width = Math.min(100, status.percent) + '%';
      if (status.over) fill.className = 'over';
      else if (status.percent >= 80) fill.className = 'near';
      bar.appendChild(fill);
      wrap.appendChild(top);
      wrap.appendChild(bar);
      els.budgetList.appendChild(wrap);
    });
  }

  function visibleTransactions() {
    var query = els.searchInput.value.trim().toLowerCase();
    var typeFilter = els.filterType.value;
    return M.filterByMonth(state.transactions, state.month)
      .filter(function (txn) {
        if (typeFilter !== 'all' && txn.type !== typeFilter) return false;
        if (!query) return true;
        return (txn.note || '').toLowerCase().indexOf(query) !== -1 ||
          txn.category.toLowerCase().indexOf(query) !== -1;
      })
      .sort(function (a, b) {
        return b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id));
      });
  }

  function renderList() {
    var txns = visibleTransactions();
    els.txnList.innerHTML = '';
    els.emptyState.hidden = txns.length > 0;
    txns.forEach(function (txn) {
      var li = document.createElement('li');

      var badge = document.createElement('span');
      badge.className = 'txn-badge ' + txn.type;
      badge.textContent = txn.category.charAt(0);
      badge.setAttribute('aria-hidden', 'true');

      var main = document.createElement('div');
      main.className = 'txn-main';
      var title = document.createElement('div');
      title.className = 'txn-title';
      title.textContent = txn.note || txn.category;
      var sub = document.createElement('div');
      sub.className = 'txn-sub';
      sub.textContent = txn.category + ' · ' + new Date(txn.date + 'T00:00:00')
        .toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      main.appendChild(title);
      main.appendChild(sub);

      var amount = document.createElement('span');
      amount.className = 'txn-amount ' + txn.type;
      amount.textContent = (txn.type === 'income' ? '+' : '−') + money(txn.amount);

      var actions = document.createElement('span');
      actions.className = 'txn-actions';
      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', function () { startEdit(txn.id); });
      var deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.textContent = 'Delete';
      deleteBtn.addEventListener('click', function () {
        state.transactions = state.transactions.filter(function (t) { return t.id !== txn.id; });
        if (state.editingId === txn.id) resetForm();
        persist();
        render();
      });
      actions.appendChild(editBtn);
      actions.appendChild(deleteBtn);

      li.appendChild(badge);
      li.appendChild(main);
      li.appendChild(amount);
      li.appendChild(actions);
      els.txnList.appendChild(li);
    });
  }

  function render() {
    renderSummary();
    renderChart();
    renderBreakdown();
    renderBudgets();
    renderList();
  }

  /* ---------- form ---------- */

  function fillCategories() {
    var categories = state.type === 'income' ? M.INCOME_CATEGORIES : M.EXPENSE_CATEGORIES;
    els.categoryInput.innerHTML = '';
    categories.forEach(function (category) {
      var option = document.createElement('option');
      option.value = category;
      option.textContent = category;
      els.categoryInput.appendChild(option);
    });
  }

  function setType(type) {
    state.type = type;
    els.typeExpense.classList.toggle('active', type === 'expense');
    els.typeIncome.classList.toggle('active', type === 'income');
    els.submitBtn.textContent = state.editingId
      ? 'Save changes'
      : (type === 'income' ? 'Add income' : 'Add expense');
    fillCategories();
  }

  function resetForm() {
    state.editingId = null;
    els.formTitle.textContent = 'Add transaction';
    els.amountInput.value = '';
    els.noteInput.value = '';
    els.dateInput.value = todayKey();
    els.formError.hidden = true;
    els.cancelEdit.hidden = true;
    setType(state.type);
  }

  function startEdit(id) {
    var txn = state.transactions.find(function (t) { return t.id === id; });
    if (!txn) return;
    state.editingId = id;
    els.formTitle.textContent = 'Edit transaction';
    setType(txn.type);
    els.amountInput.value = (txn.amount / 100).toFixed(2);
    els.categoryInput.value = txn.category;
    els.dateInput.value = txn.date;
    els.noteInput.value = txn.note || '';
    els.cancelEdit.hidden = false;
    els.submitBtn.textContent = 'Save changes';
    els.amountInput.focus();
    els.txnForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  els.typeExpense.addEventListener('click', function () { setType('expense'); });
  els.typeIncome.addEventListener('click', function () { setType('income'); });
  els.cancelEdit.addEventListener('click', resetForm);

  els.txnForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var txn = {
      id: state.editingId || (Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
      type: state.type,
      amount: M.parseAmount(els.amountInput.value),
      category: els.categoryInput.value,
      date: els.dateInput.value,
      note: els.noteInput.value.trim()
    };
    if (txn.amount === null) txn.amount = 0;
    var problems = M.validateTransaction(txn);
    if (problems.length > 0) {
      els.formError.textContent = problems.join(' ');
      els.formError.hidden = false;
      return;
    }
    if (state.editingId) {
      state.transactions = state.transactions.map(function (t) {
        return t.id === state.editingId ? txn : t;
      });
    } else {
      state.transactions.push(txn);
    }
    state.month = txn.date.slice(0, 7);
    els.monthInput.value = state.month;
    persist();
    resetForm();
    render();
  });

  /* ---------- budgets, filters, data ---------- */

  M.EXPENSE_CATEGORIES.forEach(function (category) {
    var option = document.createElement('option');
    option.value = category;
    option.textContent = category;
    els.budgetCategory.appendChild(option);
  });

  els.budgetForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var amount = M.parseAmount(els.budgetAmount.value);
    if (amount === null || amount <= 0) {
      els.budgetHint.textContent = 'Enter a valid monthly limit, e.g. 50000. Set 0 to remove a budget.';
      els.budgetHint.hidden = false;
      return;
    }
    state.budgets[els.budgetCategory.value] = amount;
    els.budgetAmount.value = '';
    persist();
    renderBudgets();
  });

  els.monthInput.addEventListener('change', function () {
    if (els.monthInput.value) {
      state.month = els.monthInput.value;
      render();
    }
  });
  els.searchInput.addEventListener('input', renderList);
  els.filterType.addEventListener('change', renderList);

  els.currencySelect.addEventListener('change', function () {
    state.currency = els.currencySelect.value;
    persist();
    render();
  });

  els.exportBtn.addEventListener('click', function () {
    var blob = new Blob([M.toCSV(state.transactions)], { type: 'text/csv' });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'polispend-transactions.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  });

  els.demoBtn.addEventListener('click', function () {
    var now = new Date();
    function daysAgo(n) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
        '-' + String(d.getDate()).padStart(2, '0');
    }
    var demo = [
      ['income', 350000, 'Freelance', 'Logo design gig', 12],
      ['income', 50000, 'Gift', 'From a friend', 5],
      ['expense', 18500, 'Food', 'Groceries', 11],
      ['expense', 4200, 'Transport', 'Bus and keke', 10],
      ['expense', 3500, 'Data & Airtime', 'Monthly data plan', 9],
      ['expense', 12000, 'Bills', 'Electricity token', 7],
      ['expense', 6800, 'Food', 'Eating out', 4],
      ['expense', 25000, 'Shopping', 'New shoes', 3],
      ['expense', 3000, 'Entertainment', 'Movie night', 2],
      ['expense', 1500, 'Transport', 'Fuel contribution', 1]
    ];
    demo.forEach(function (row, i) {
      state.transactions.push({
        id: 'demo-' + Date.now() + '-' + i,
        type: row[0],
        amount: row[1] * 100,
        category: row[2],
        note: row[3],
        date: daysAgo(row[4])
      });
    });
    if (!state.budgets.Food) state.budgets.Food = 60000 * 100;
    if (!state.budgets.Transport) state.budgets.Transport = 20000 * 100;
    persist();
    render();
  });

  var clearArmed = false;
  els.clearAllBtn.addEventListener('click', function () {
    if (!clearArmed) {
      clearArmed = true;
      els.clearAllBtn.textContent = 'Tap again to confirm delete';
      setTimeout(function () {
        clearArmed = false;
        els.clearAllBtn.textContent = 'Delete all data';
      }, 4000);
      return;
    }
    state.transactions = [];
    state.budgets = {};
    clearArmed = false;
    els.clearAllBtn.textContent = 'Delete all data';
    persist();
    resetForm();
    render();
  });

  /* ---------- theme ---------- */

  function applyTheme(theme) {
    if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
    save('polispend-theme', theme);
  }
  applyTheme(load('polispend-theme', 'dark'));
  els.themeToggle.addEventListener('click', function () {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    applyTheme(isLight ? 'dark' : 'light');
    renderChart();
  });

  window.addEventListener('resize', renderChart);

  /* ---------- init ---------- */

  els.currencySelect.value = state.currency;
  els.monthInput.value = state.month;
  els.dateInput.value = todayKey();
  setType('expense');
  render();
})();
