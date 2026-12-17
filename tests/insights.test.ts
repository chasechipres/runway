import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { demoData } from "../lib/demo.ts";
import { insightFigures, insightPrompt, parseInsights, quickTakes } from "../lib/insights.ts";
import { askClaude, CLAUDE_ARGS, claudeEnv } from "../lib/claude.ts";
import { loadInsights, openDb, saveInsights } from "../lib/db.ts";

const NOW = new Date(2026, 11, 17, 12);

test("the prompt holds totals only: no merchants, account names, masks or ids", () => {
  const d = demoData(NOW);
  const prompt = insightPrompt(insightFigures(d, NOW));
  for (const t of d.transactions) {
    assert.ok(!prompt.includes(t.name), `merchant ${t.name}`);
    assert.ok(!prompt.includes(t.transaction_id), "transaction id");
  }
  for (const a of d.accounts) {
    assert.ok(!prompt.includes(a.name), `account ${a.name}`);
    assert.ok(!prompt.includes(a.account_id), "account id");
  }
  assert.ok(!prompt.includes("Demo Bank"));
  assert.match(prompt, /general education/);
  assert.match(prompt, /"topCategories"/);
});

test("figures summarize full months, this month so far, budgets and balances", () => {
  const f = insightFigures(demoData(NOW), NOW);
  assert.equal(f.today, "2026-12-17");
  assert.equal(f.months.length, 12);
  assert.equal(f.months[0].month, "2026-11");
  assert.equal(f.thisMonthSoFar?.dayOfMonth, 17);
  assert.ok(f.topCategories.length > 0 && f.topCategories[0].category === "Rent and utilities");
  assert.equal(f.budgets.length, 4);
  assert.ok(f.runwayMonths && f.runwayMonths > 0);
});

test("Claude's reply is read as a JSON array, fenced or not, and junk is dropped", () => {
  const good = '[{"title":"Food is up","detail":"You spent more.","kind":"spending"}]';
  assert.equal(parseInsights(good).length, 1);
  assert.equal(parseInsights("Here you go:\n```json\n" + good + "\n```").length, 1);
  assert.deepEqual(parseInsights('[{"title":"T","detail":"D","kind":"weird"}]')[0].kind, "spending");
  assert.deepEqual(parseInsights('[{"title":"","detail":"D"},{"nope":1},"x"]'), []);
  assert.deepEqual(parseInsights("not json"), []);
  assert.deepEqual(parseInsights("[1, 2"), []);
  assert.equal(parseInsights(JSON.stringify(Array.from({ length: 9 }, (_, i) => ({ title: `t${i}`, detail: "d" })))).length, 5);
});

test("quick takes need no AI and flag the demo's over and ahead budgets", () => {
  const q = quickTakes(insightFigures(demoData(NOW), NOW));
  assert.ok(q.length >= 3 && q.length <= 4);
  assert.match(q[0].title, /Entertainment is over budget/);
  assert.match(q[1].title, /Food and drink is running ahead of pace/);
  assert.ok(q.some((i) => i.kind === "investing" && /not advice/.test(i.detail)));
});

test("claude runs with no tools and without this app's secrets", () => {
  assert.deepEqual(CLAUDE_ARGS.slice(0, 3), ["-p", "--tools", ""]);
  const env = claudeEnv({ PATH: "/bin", HOME: "/h", PLAID_SECRET: "s", PLAID_CLIENT_ID: "c", FINANCE_DB_KEY: "k", FINANCE_DB_PATH: "p" } as unknown as NodeJS.ProcessEnv);
  assert.deepEqual(Object.keys(env).sort(), ["HOME", "PATH"]);
});

test("askClaude sends the prompt on stdin and returns the reply", async () => {
  const dir = mkdtempSync(join(tmpdir(), "runway-"));
  try {
    const bin = join(dir, "fake-claude");
    writeFileSync(bin, '#!/bin/sh\n[ "$1" = "-p" ] || exit 3\ncat\n');
    chmodSync(bin, 0o755);
    assert.equal(await askClaude("hello", 5000, bin), "hello");
    await assert.rejects(askClaude("x", 5000, join(dir, "missing")), /isn't installed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Claude's insights are kept in the encrypted database", () => {
  const dir = mkdtempSync(join(tmpdir(), "runway-"));
  try {
    const db = openDb(join(dir, "finance.db"), "test passphrase");
    assert.equal(loadInsights(db), null);
    const saved = { generatedAt: "2026-12-17T12:00:00.000Z", items: [{ title: "T", detail: "D", kind: "saving" as const }] };
    saveInsights(db, saved);
    assert.deepEqual(loadInsights(db), saved);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
