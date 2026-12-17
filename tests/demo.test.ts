import { test } from "node:test";
import assert from "node:assert/strict";
import { demoData, demoMode } from "../lib/demo.ts";
import { monthlyCashFlow } from "../lib/cashflow.ts";
import { loadOverview } from "../lib/overview.ts";

const NOW = new Date(2026, 11, 17, 12); // Dec 17, 2026, local time

test("demo data is the same every time for the same day", () => {
  assert.deepEqual(demoData(NOW), demoData(NOW));
});

test("demo data covers a full year plus this month, and nothing after today", () => {
  const { transactions } = demoData(NOW);
  const dates = transactions.map((t) => t.date);
  assert.ok(dates.every((d) => d <= "2026-12-17"), "no future transactions");
  assert.equal(dates[0].slice(0, 7), "2025-12");
  assert.equal(new Set(dates.map((d) => d.slice(0, 7))).size, 13);
  assert.ok(transactions.filter((t) => t.pending).every((t) => t.date > "2026-12-15"), "only the last two days are pending");
});

test("demo accounts are clearly fake", () => {
  const { accounts, items, transactions } = demoData(NOW);
  assert.equal(accounts.length, 4);
  assert.ok(accounts.every((a) => a.account_id.startsWith("demo-") && /^000\d$/.test(a.mask ?? "")));
  assert.match(items[0].institution_name ?? "", /sample data/);
  assert.ok(transactions.every((t) => t.transaction_id.startsWith("demo-")));
});

test("demo cash flow looks like a real year: paid, spent, invested, and transfers left out", () => {
  const months = monthlyCashFlow(demoData(NOW).transactions);
  assert.equal(months.length, 13);
  for (const m of months.slice(1)) {
    assert.ok(m.inflow > 6000 && m.inflow < 11000, `${m.month} inflow ${m.inflow}`);
    assert.ok(m.outflow > 2500 && m.outflow < 5500, `${m.month} outflow ${m.outflow}`);
    assert.equal(m.invested, 600);
    const cats = m.byCategory.map((c) => c.category);
    assert.ok(!cats.includes("LOAN_PAYMENTS") && !cats.includes("TRANSFER_OUT"), `${m.month}: card payments and savings moves aren't spending`);
    assert.equal(cats[0], "RENT_AND_UTILITIES");
  }
  // The trip four months back shows up as travel spending.
  assert.ok(months[4].byCategory.some((c) => c.category === "TRAVEL" && c.amount > 1000));
});

test("demo mode loads without a database key or Plaid keys", async () => {
  const saved = { ...process.env };
  try {
    process.env.RUNWAY_DEMO = "1";
    delete process.env.FINANCE_DB_KEY;
    delete process.env.PLAID_CLIENT_ID;
    delete process.env.PLAID_SECRET;
    const o = await loadOverview("2026-06-01", NOW);
    assert.equal(o.source, "demo");
    assert.equal(o.accounts.length, 4);
    assert.ok(o.transactions.every((t) => t.date >= "2026-06-01"));
  } finally {
    process.env = saved;
  }
});

test("demo mode is on only with RUNWAY_DEMO=1", () => {
  const saved = process.env.RUNWAY_DEMO;
  try {
    for (const [value, on] of [["1", true], ["0", false], ["true", false], [undefined, false]] as const) {
      if (value === undefined) delete process.env.RUNWAY_DEMO;
      else process.env.RUNWAY_DEMO = value;
      assert.equal(demoMode(), on, `RUNWAY_DEMO=${value}`);
    }
  } finally {
    if (saved === undefined) delete process.env.RUNWAY_DEMO;
    else process.env.RUNWAY_DEMO = saved;
  }
});

test("demo budgets show a mix of on track, ahead and over", async () => {
  const { budgetProgress } = await import("../lib/budgets.ts");
  const d = demoData(NOW);
  const statuses = new Set(budgetProgress(d.budgets, d.transactions, NOW).map((b) => b.status));
  assert.deepEqual([...statuses].sort(), ["ahead", "over", "under"]);
});

test("a copy on a hosting platform refuses to run without demo mode", async () => {
  const { hostedWithoutDemo } = await import("../lib/demo.ts");
  assert.equal(hostedWithoutDemo({ VERCEL: "1" } as unknown as NodeJS.ProcessEnv), true);
  assert.equal(hostedWithoutDemo({ RENDER: "true" } as unknown as NodeJS.ProcessEnv), true);
  assert.equal(hostedWithoutDemo({ VERCEL: "1", RUNWAY_DEMO: "1" } as unknown as NodeJS.ProcessEnv), false);
  assert.equal(hostedWithoutDemo({} as unknown as NodeJS.ProcessEnv), false, "your own computer");

  const saved = { ...process.env };
  try {
    process.env.VERCEL = "1";
    delete process.env.RUNWAY_DEMO;
    await assert.rejects(loadOverview("2026-01-01", NOW), /only runs in demo mode/);
  } finally {
    process.env = saved;
  }
});
