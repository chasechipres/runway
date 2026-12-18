# Runway

[![tests](https://github.com/chasechipres/runway/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/chasechipres/runway/actions/workflows/ci.yml)

**[Live demo](https://chasechipres.github.io/runway/)**: a made-up year of money, no bank or sign-in needed.

A private, local-first money overview for one person. It links your bank, card and brokerage accounts through
[Plaid](https://plaid.com), keeps everything in an encrypted database on your own computer, shows where your
money came from and went each month, and asks Claude (through the `claude` CLI on your machine) for plain-language
insights from your monthly totals.

<p>
  <img src="docs/screenshots/hero.png" alt="Runway's overview in demo mode on a laptop: four summary cards and a year of cash flow" width="74%">
  <img src="docs/screenshots/mobile.png" alt="The same overview on a phone" width="24%">
</p>

Status: **first version, Plaid Sandbox (test data) only.** Cash flow, budgets and Claude insights work; recurring
bills, net worth history and holdings are on the roadmap below.

## What it does today

- **Link accounts** with Plaid Link (or load Plaid's test bank in Sandbox with one click).
- **Sync transactions** with Plaid's `/transactions/sync`, up to 24 months back, kept up to date with a cursor.
- **Overview at a glance:** four cards up top: this month so far, the share of income you kept (saved or
  invested) over the last 12 full months, net worth (cash and investments minus what's owed on cards and
  loans), and your **runway**: how many months your cash would cover your average spending.
- **Cash flow:** a chart of money in against money spent and invested for the last 13 months, with a
  month-by-month table under it. Moves between your own accounts and credit card payments don't count as
  spending; money sent to a brokerage counts as invested, not spent; refunds come off spending.
- **Budgets:** a monthly limit per spending category, with this month's spending against it and a tick showing
  where an even pace would be by today, so you see "ahead of pace" before you see "over". The form suggests a
  starting amount from your average of the last three full months. Fixed bills paid early in the month (rent, a
  gym) will read as ahead of pace, so budgets work best for everyday categories.
- **Insights:** quick takes worked out on your computer (a budget over or ahead of pace, a category above its
  usual, how much you kept, how many months your cash covers), and on request, 3 to 5 insights from Claude. See
  [How Claude gives insights](#how-claude-gives-insights).
- **Where the month went:** this month's top spending categories.
- **Accounts:** balances grouped into cash, investments, and credit and loans, and when each login last synced.

<img src="docs/screenshots/budgets.png" alt="Budgets with this month's pace, insights and top categories, in demo mode" width="640">

## Try it with sample data

```bash
npm install
npm run demo           # http://127.0.0.1:3000
```

Demo mode (`RUNWAY_DEMO=1`) shows a made-up year of money: paychecks, rent, everyday card spending, a trip, a
return, monthly savings and brokerage deposits. It needs no Plaid keys, no `FINANCE_DB_KEY` and no database, and
it never calls Plaid: the data is generated in `lib/demo.ts`, the same for a given day, and every name and number
in it is invented. Linking and syncing are switched off while it's on.

## Deploy the demo

The demo holds no real data and needs no keys, so it can be a public, read-only showcase. There are two ways
to host it.

- **GitHub Pages (static files):** `npm run build:demo` renders the demo once into plain files in `out/`, with
  no server and no API. The [pages workflow](.github/workflows/pages.yml) builds it on pull requests, and on
  pushes to `main`, a run by hand and once a day it also publishes it, so the demo's dates stay current. It
  publishes only once Pages is turned on (Settings > Pages > Source: GitHub Actions); until then it builds and
  stops there. The static build refuses to run without `RUNWAY_DEMO=1`. Set `RUNWAY_BASE_PATH` when the site
  lives under a path; the workflow uses `/runway`, the repository's name.
- **Vercel (a server):** import the repository, add the environment variable `RUNWAY_DEMO=1`, and deploy.
  Nothing else is needed: no Plaid keys, no database, no `FINANCE_DB_KEY`.

A hosted copy only ever runs in demo mode. When Runway sees a hosting platform's environment (Vercel, Netlify,
Render, Fly.io, Railway or Cloud Run) without `RUNWAY_DEMO=1`, the page shows an error and every API route
refuses, so a misconfigured deploy can't serve or link real accounts. Your real copy stays on your own computer.

## Setup

You need Node 22.18 or newer.

```bash
npm install            # also turns on the git hooks (see Workflow)
cp .env.example .env.local
```

Fill in `.env.local`:

- `PLAID_CLIENT_ID` and `PLAID_SECRET`: from your Plaid dashboard (Developers > Keys). Use the **Sandbox**
  secret while `PLAID_ENV=sandbox`.
- `FINANCE_DB_KEY`: a long random passphrase that encrypts the database. Make one with
  `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` and keep a copy somewhere
  safe: without it the data can't be opened.
- `FINANCE_DB_PATH` (optional): where the database lives. Default `data/finance.db`.

Then:

```bash
npm run dev            # http://127.0.0.1:3000
```

In Sandbox, press **Load Plaid test bank** to fill the app with Plaid's test transactions, or **Link an
account** and sign in to any test bank with `user_good` / `pass_good`.

## How Claude gives insights

Press **Ask Claude for insights** and Runway:

1. **Summarizes** your data into totals only (`lib/insights.ts`): the last 12 months' money in, spent, invested
   and net; this month so far; your top categories' three-month averages; each budget's spent amount and status;
   and your cash, invested and owed balances. No merchant names, account names or numbers, transaction ids or
   tokens go in, and a test checks that.
2. **Asks Claude** through the `claude` CLI already signed in on your computer (`lib/claude.ts`), in print mode
   with every tool turned off (`claude -p --tools ""`), no MCP servers and no saved session, run from the temp
   folder with Runway's Plaid and database secrets removed from its environment. The prompt asks for 3 to 5
   specific, plain-language insights with the numbers behind them and one thing to consider for each. Investing
   notes must be general education (what an emergency fund is, how index funds spread risk), never a pick or
   personal advice.
3. **Checks and saves** the reply: it must be a JSON list of insights; anything malformed is dropped. The latest
   set is kept in the encrypted database and shown until you refresh it.

You need [Claude Code](https://claude.com/claude-code) installed and signed in for this. Without it (and in demo
mode) the panel shows the quick takes, which are computed locally with no AI. Set `RUNWAY_CLAUDE_BIN` if
`claude` isn't on your `PATH`.

## Security

- The server listens on `127.0.0.1` only, never on your network.
- The whole database is encrypted with SQLCipher (`better-sqlite3-multiple-ciphers`) using `FINANCE_DB_KEY`.
  Plaid access tokens are also sealed with AES-256-GCM inside it.
- Nothing is sent anywhere except Plaid's own API. No analytics, no third-party scripts.
- `.env*`, `data/` and database files are git-ignored, and the pre-commit hook refuses to commit them or
  anything that looks like a Plaid token or private key.
- Claude insights send only summarized figures (totals by month and category, budget status, balance totals) to
  `claude -p`, never access tokens, account names or numbers, merchants or raw transactions. Claude runs with no
  tools, so it can't read files or run anything.

## Moving to real accounts

Real data needs your own Plaid sign-up for the free **Trial** plan (up to 10 linked logins, US and Canada).
Plaid asks for an identity check and for you to accept its terms, so that step is yours. Then:

1. Set `PLAID_ENV=production` and use the Production secret.
2. Many big banks sign in through OAuth, and Plaid only allows an `https://` redirect in Production. Serving
   the app over local HTTPS (for example with `mkcert`) is on the roadmap.
3. Removing a linked login on Trial doesn't give its slot back, so link carefully.

Robinhood: Plaid lists Robinhood as supported, but I couldn't confirm that Plaid's Investments product returns
Robinhood holdings. Check once you're on Trial.

## Roadmap

1. Recurring bills and subscriptions (Plaid's recurring transactions).
2. Net worth over time from the daily balance snapshots already being saved.
3. Investment holdings (Plaid Investments).
4. A weekly scheduled insights run, so fresh insights are waiting when you open Runway.
5. Local HTTPS for OAuth banks in Production.

## Project layout

```
app/                Next.js pages and API routes (link token, exchange, sync, sandbox seed, budgets, insights)
components/         Link and Sync buttons, cash flow chart, budgets, insights
lib/plaid.ts        Plaid client, Link token, transactions sync
lib/db.ts           encrypted SQLite: items, accounts, transactions, budgets, balance snapshots
lib/budgets.ts      budget progress and pace, suggested amounts, form checks
lib/summary.ts      averages, savings rate, net worth, runway, chart axis
lib/insights.ts     summarized figures, the Claude prompt, reading the reply, local quick takes
lib/claude.ts       runs `claude -p` with no tools and without Runway's secrets
lib/crypto.ts       AES-256-GCM sealing for access tokens
lib/cashflow.ts     in / spent / invested / net per month, transfer detection
lib/demo.ts         demo mode's generated sample year (RUNWAY_DEMO=1)
lib/overview.ts     loads the page's data from the demo generator or the database
tests/              node:test unit tests
docs/screenshots/   README images, taken in demo mode by the screenshots workflow (a run by hand with
                    "commit" ticked commits them to the branch)
.githooks/          commit-msg (no Claude attribution) and pre-commit (secrets, README rule)
.claude/            Claude Code settings and the README hook for pull requests
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on 127.0.0.1:3000 |
| `npm run demo` | Dev server with made-up sample data, no keys needed |
| `npm run build` / `npm start` | Production build and server (127.0.0.1) |
| `npm run build:demo` | The demo as static files in `out/`, for GitHub Pages |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (`node --test`) |
| `npm run screenshots` | Screenshots of a running demo server into `docs/screenshots/` (Playwright) |

## Workflow

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: a branch and a squash-merged pull request per change, no
Claude attribution in commits or pull requests (the `commit-msg` hook and the `pr-text` check refuse it), and
README.md updated in the same commit as any change to the app (the `pre-commit` hook checks).
