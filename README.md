# PoliSpend — Expense Tracker

A free, private expense tracker that runs entirely in the browser.
No account, no server, no tracking — your financial data never leaves
your device.

**Live demo:** enable GitHub Pages on this repo (Settings → Pages →
Deploy from branch → `main` / root) and it serves from
`https://polinity007.github.io/PoliSpend/`.

## Features

- **Dashboard** — all-time balance plus income and spending for any
  month you pick
- **6-month chart** — income vs spending bars, drawn on canvas with
  no chart library
- **Category breakdown** — where the money went, with percentages
- **Monthly budgets** — set a limit per category; bars warn at 80%
  and flag clearly when you go over
- **Full transaction management** — add, edit, delete, search and
  filter by type; demo data included so you can explore instantly
- **CSV export** — take your data to Excel or Google Sheets anytime
- **Multi-currency display** — ₦, $, €, £
- **Dark/light themes**, installable PWA manifest, works offline
  after first load, accessible labels and focus states

## Exact money maths

Amounts are stored as integer minor units (kobo/cents), never as
floating-point naira. `₦0.10 + ₦0.20` is exactly 30 kobo — totals
cannot drift the way float-based trackers do. The engine
(`money.js`) is dependency-free, runs in the browser and in Node,
and is covered by tests.

## Privacy

Transactions, budgets and settings live in `localStorage` on your
device only. Nothing is uploaded anywhere. Use **Export CSV** for
backup, and **Delete all data** in the footer to wipe everything.

## Run locally

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Or simply open `index.html` in a browser.

## Tests

```bash
node tests/money.test.js
```

35 checks covering amount parsing, exact kobo arithmetic, formatting,
validation, totals, month filtering, category percentages, monthly
series across year boundaries, budget overruns and CSV escaping.

## Project structure

| File | Purpose |
| --- | --- |
| `index.html` | Page structure |
| `styles.css` | Midnight blue + gold theme, light mode included |
| `money.js` | Money engine: parsing, totals, budgets, CSV (browser + Node) |
| `script.js` | UI wiring: dashboard, chart, CRUD, search, export |
| `tests/money.test.js` | Engine test suite |
| `manifest.json`, `icon.svg` | PWA install metadata and icon |

## Author

Built by [Akinbowale Emmanuel Omoniyi](https://github.com/polinity007).
