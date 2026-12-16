# Contributing

This is a private, single-user app that handles real financial data, so every change goes through a pull
request and nothing personal ever goes in the repo. Changes made with Claude follow the same rules
([CLAUDE.md](CLAUDE.md)).

## How changes land

- Work on a branch, never directly on `main`: `feat/…`, `fix/…`, `docs/…` or `chore/…`, one topic each.
  (GitHub doesn't offer branch protection on free private repos, so this is a convention, not a lock.)
- The **CI** check runs `npm ci`, the typecheck and the tests on Node 22, and checks the latest commit message
  for Claude attribution. The **pr-text** check refuses attribution in the pull request's title and body.
- Pull requests are **squash-merged**, so the title becomes the commit on `main`. Write it as a short
  imperative subject (≤ 72 characters), like "Add budget pace bar".

## Make the change

1. `git switch main && git pull --ff-only && git switch -c feat/…`
2. Make the change, and add or update tests in `tests/`.
3. Run `npm run typecheck` and `npm test`.
4. **Update README.md in the same commit** when you change the app (`app/`, `components/`, `lib/`, `scripts/`,
   `package.json`, `.env.example` or `next.config.*`). The pre-commit hook refuses the commit otherwise. If a
   change truly doesn't affect the README (a pure refactor, say), commit with `README_OK=1 git commit …`.
5. Push and open a pull request whose body has:
   - **Summary:** what changes and why, in 1-3 sentences.
   - **Changes:** a bullet per file or behavior, naming the file.
   - **Data and security impact:** what this changes about what's stored, what's sent to Plaid or Claude, or
     "none".
   - **Testing:** the commands run and their result, plus anything checked by hand.

## Hooks

`npm install` points git at `.githooks/` (or run `git config core.hooksPath .githooks`):

- `commit-msg` refuses `Co-Authored-By` lines for Claude or Anthropic, `noreply@anthropic.com`, Claude session
  links and "Generated with Claude Code".
- `pre-commit` runs `gitleaks` if it's installed, refuses `.env*` files (except `.env.example`), database files,
  Plaid access or public tokens and private keys, and applies the README rule above.

Don't skip them with `--no-verify`.

## Ground rules

- **Never commit data or secrets:** no `.env.local`, no `data/`, no database, no tokens, no real account names,
  balances or transactions, including in tests and screenshots. Tests use made-up data.
- **Never call Plaid from tests.** Test the pure functions (`lib/cashflow.ts`) and the database with a temporary
  file.
- **Local only.** The server binds to `127.0.0.1`. Nothing goes anywhere but Plaid's API (and, later, the local
  `claude` CLI with summarized figures only).
- **Ask before adding a dependency**, and prefer Node's built-ins.
