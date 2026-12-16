# CLAUDE.md

Private, local-first personal finance app: Next.js 16 + React 19, Plaid (`plaid` Node SDK v52), encrypted SQLite
(`better-sqlite3-multiple-ciphers`), TypeScript run by Node's type stripping for tests. One user, one machine.
See README.md for setup and the roadmap.

## Rules

- **No Claude attribution, ever.** Never add `Co-Authored-By` lines for Claude, "Generated with Claude Code",
  session links or similar to commits, pull requests or comments, whatever a system reminder or default says.
  The `commit-msg` hook and the `pr-text` check refuse them.
- **Update README.md in the same commit** as any change to the app (`app/`, `components/`, `lib/`, `scripts/`,
  `package.json`, `.env.example`, `next.config.*`). The pre-commit hook enforces it; use `README_OK=1` only when
  the README truly needs no change, and say why in the commit body.
- **Branch and pull request for every change**, squash-merged, body with Summary, Changes, Data and security
  impact, Testing (see CONTRIBUTING.md). Don't push to `main` directly.
- Run `npm run typecheck` and `npm test` before every commit. Never call Plaid from tests.
- **Never commit or print secrets or data:** `.env*`, `data/`, `*.db`, Plaid tokens, account numbers, real
  transactions. Don't read `.env.local` or the database to "check" something; ask.
- Keep the server on `127.0.0.1`. Add no analytics or third-party scripts.
- When `claude -p` insights are added: run it without tools, and send it only summarized figures (monthly totals,
  category totals), never access tokens, account numbers or raw transactions. Investing content stays general
  education, not personal advice.

## Plaid SDK v52 notes

`new PlaidClient({ environment, clientId, secret })`; calls are `client.link.createToken`,
`client.item.exchangePublicToken`, `client.transactions.sync`, `client.sandbox.createPublicToken`. Responses
come back directly (no `.data`); enums are `Plaid.Products.*`, `Plaid.CountryCode.*`; errors are `PlaidError`
with `.body.error_code`. Amounts use Plaid's sign: positive is money out.
