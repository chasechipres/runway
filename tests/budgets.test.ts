import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { budgetProgress, parseBudgetInput, suggestBudgets } from "../lib/budgets.ts";
import { listBudgets, openDb, setBudget } from "../lib/db.ts";
import type { Txn } from "../lib/types.ts";

let n = 0;
function txn(p: Partial<Txn> & Pick<Txn, "amount" | "date">): Txn {
  return { transaction_id: `b${++n}`, account_id: "card", name: "x", merchant_name: null, category_primary: null, category_detailed: null, pending: false, ...p };
}

const MID_NOV = new Date(2026, 10, 15, 12); // Nov 15 of a 30-day month: pace is half the budget

test("pace is the share of the month gone by, and status compares spending to it", () => {
  const txns = [
    txn({ date: "2026-11-02", amount: 200, category_primary: "FOOD_AND_DRINK" }), // 200 of 600: under the 300 pace
    txn({ date: "2026-11-03", amount: 150, category_primary: "TRANSPORTATION" }), // 150 of 200: ahead of the 100 pace
    txn({ date: "2026-11-04", amount: 90, category_primary: "ENTERTAINMENT" }), // 90 of 60: over
  ];
  const p = budgetProgress(
    [
      { category: "FOOD_AND_DRINK", monthly: 600 },
      { category: "TRANSPORTATION", monthly: 200 },
      { category: "ENTERTAINMENT", monthly: 60 },
    ],
    txns,
    MID_NOV,
  );
  const by = Object.fromEntries(p.map((b) => [b.category, b]));
  assert.equal(by.FOOD_AND_DRINK.pace, 300);
  assert.equal(by.FOOD_AND_DRINK.status, "under");
  assert.equal(by.FOOD_AND_DRINK.left, 400);
  assert.equal(by.TRANSPORTATION.status, "ahead");
  assert.equal(by.ENTERTAINMENT.status, "over");
  assert.equal(by.ENTERTAINMENT.left, -30);
  assert.deepEqual(p.map((b) => b.category), ["ENTERTAINMENT", "TRANSPORTATION", "FOOD_AND_DRINK"], "most used first");
});

test("budgets count only this month, net of refunds, and leave out card payments and pending charges", () => {
  const txns = [
    txn({ date: "2026-10-30", amount: 500, category_primary: "GENERAL_MERCHANDISE" }), // last month
    txn({ date: "2026-11-05", amount: 120, category_primary: "GENERAL_MERCHANDISE" }),
    txn({ date: "2026-11-09", amount: -40, category_primary: "GENERAL_MERCHANDISE" }), // a return
    txn({ date: "2026-11-14", amount: 75, category_primary: "GENERAL_MERCHANDISE", pending: true }),
    txn({ date: "2026-11-06", amount: 900, account_id: "checking", category_primary: "LOAN_PAYMENTS", category_detailed: "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT" }),
  ];
  const [b] = budgetProgress([{ category: "GENERAL_MERCHANDISE", monthly: 300 }], txns, MID_NOV);
  assert.equal(b.spent, 80);
  const [none] = budgetProgress([{ category: "LOAN_PAYMENTS", monthly: 100 }], txns, MID_NOV);
  assert.equal(none.spent, 0);
});

test("a budget with nothing spent yet is on track, and zero budgets are ignored", () => {
  const p = budgetProgress([{ category: "TRAVEL", monthly: 400 }, { category: "MEDICAL", monthly: 0 }], [], MID_NOV);
  assert.equal(p.length, 1);
  assert.equal(p[0].spent, 0);
  assert.equal(p[0].status, "under");
});

test("suggestions average the last three full months, rounded up to $10", () => {
  const txns = [
    txn({ date: "2026-07-10", amount: 999, category_primary: "FOOD_AND_DRINK" }), // four months back: ignored
    txn({ date: "2026-08-10", amount: 300, category_primary: "FOOD_AND_DRINK" }),
    txn({ date: "2026-09-10", amount: 310, category_primary: "FOOD_AND_DRINK" }),
    txn({ date: "2026-10-10", amount: 320, category_primary: "FOOD_AND_DRINK" }),
    txn({ date: "2026-10-12", amount: 25, category_primary: "MEDICAL" }),
    txn({ date: "2026-11-01", amount: 5000, category_primary: "FOOD_AND_DRINK" }), // this month: ignored
  ];
  assert.deepEqual(suggestBudgets(txns, MID_NOV), [
    { category: "FOOD_AND_DRINK", monthly: 310 },
    { category: "MEDICAL", monthly: 10 },
  ]);
  assert.deepEqual(suggestBudgets([], MID_NOV), []);
});

test("budget form input is checked before it's saved", () => {
  assert.deepEqual(parseBudgetInput({ category: "FOOD_AND_DRINK", monthly: 612.345 }), { category: "FOOD_AND_DRINK", monthly: 612.35 });
  assert.deepEqual(parseBudgetInput({ category: "FOOD_AND_DRINK", monthly: null }), { category: "FOOD_AND_DRINK", monthly: null });
  assert.deepEqual(parseBudgetInput({ category: "FOOD_AND_DRINK", monthly: 0 }), { category: "FOOD_AND_DRINK", monthly: null });
  for (const bad of [null, "x", { category: "food", monthly: 10 }, { category: "FOOD'; DROP", monthly: 10 }, { category: "FOOD", monthly: -5 }, { category: "FOOD", monthly: "10" }, { category: "FOOD", monthly: Infinity }])
    assert.ok("error" in parseBudgetInput(bad), JSON.stringify(bad));
});

test("budgets are saved in the encrypted database, updated and removed", () => {
  const dir = mkdtempSync(join(tmpdir(), "runway-"));
  try {
    const db = openDb(join(dir, "finance.db"), "test passphrase");
    setBudget(db, "FOOD_AND_DRINK", 600);
    setBudget(db, "TRAVEL", 200);
    setBudget(db, "FOOD_AND_DRINK", 650);
    assert.deepEqual(listBudgets(db), [
      { category: "FOOD_AND_DRINK", monthly: 650 },
      { category: "TRAVEL", monthly: 200 },
    ]);
    setBudget(db, "TRAVEL", null);
    assert.deepEqual(listBudgets(db), [{ category: "FOOD_AND_DRINK", monthly: 650 }]);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
