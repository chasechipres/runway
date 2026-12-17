# Runway

A private, local-first money overview for one person. It links your bank, card and brokerage accounts through
[Plaid](https://plaid.com), keeps everything in an encrypted database on your own computer, and shows where your
money came from and went each month. Claude insights come later, run through the `claude` CLI on your machine.

Status: **first version, Plaid Sandbox (test data) only.** Cash flow and budgets work; recurring bills, net worth,
holdings and Claude insights are on the roadmap below.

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
- **Where the month went:** this month's top spending categories.
- **Accounts:** balances grouped into cash, investments, and credit and loans, and when each login last synced.

## Try it with sample data

```bash
npm install
npm run demo           # http://127.0.0.1:3000
```

Demo mode (`RUNWAY_DEMO=1`) shows a made-up year of money: paychecks, rent, everyday card spending, a trip, a
return, monthly savings and brokerage deposits. It needs no Plaid keys, no `FINANCE_DB_KEY` and no database, and
it never calls Plaid: the data is generated in `lib/demo.ts`, the same for a given day, and every name and number
in it is invented. Linking and syncing are switched off while it's on.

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

## Security

- The server listens on `127.0.0.1` only, never on your network.
- The whole database is encrypted with SQLCipher (`better-sqlite3-multiple-ciphers`) using `FINANCE_DB_KEY`.
  Plaid access tokens are also sealed with AES-256-GCM inside it.
- Nothing is sent anywhere except Plaid's own API. No analytics, no third-party scripts.
- `.env*`, `data/` and database files are git-ignored, and the pre-commit hook refuses to commit them or
  anything that looks like a Plaid token or private key.
- When Claude insights land, `claude -p` will get only summarized figures (totals by month and category),
  never access tokens, account numbers or raw transactions.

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
4. Weekly Claude check-in through `claude -p`: plain-language insights and general investing education,
   not personal advice.
5. Local HTTPS for OAuth banks in Production.

## Project layout

```
app/                Next.js pages and API routes (link token, exchange, sync, sandbox seed, budgets)
components/         Link and Sync buttons, cash flow chart, budget bars and the budget form
lib/plaid.ts        Plaid client, Link token, transactions sync
lib/db.ts           encrypted SQLite: items, accounts, transactions, budgets, balance snapshots
lib/budgets.ts      budget progress and pace, suggested amounts, form checks
lib/summary.ts      averages, savings rate, net worth, runway, chart axis
lib/crypto.ts       AES-256-GCM sealing for access tokens
lib/cashflow.ts     in / spent / invested / net per month, transfer detection
lib/demo.ts         demo mode's generated sample year (RUNWAY_DEMO=1)
lib/overview.ts     loads the page's data from the demo generator or the database
tests/              node:test unit tests
.githooks/          commit-msg (no Claude attribution) and pre-commit (secrets, README rule)
.claude/            Claude Code settings and the README hook for pull requests
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on 127.0.0.1:3000 |
| `npm run demo` | Dev server with made-up sample data, no keys needed |
| `npm run build` / `npm start` | Production build and server (127.0.0.1) |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (`node --test`) |

## Workflow

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: a branch and a squash-merged pull request per change, no
Claude attribution in commits or pull requests (the `commit-msg` hook and the `pr-text` check refuse it), and
README.md updated in the same commit as any change to the app (the `pre-commit` hook checks).
