import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryLabel, classify, monthlyCashFlow, pairedTransfers } from "../lib/cashflow.ts";
import type { Txn } from "../lib/types.ts";

let n = 0;
function txn(p: Partial<Txn> & Pick<Txn, "amount" | "date">): Txn {
  return {
    transaction_id: `t${++n}`,
    account_id: "checking",
    name: "x",
    merchant_name: null,
    category_primary: null,
    category_detailed: null,
    pending: false,
    ...p,
  };
}

test("paycheck is inflow, purchases are outflow, net is the difference", () => {
  const [m] = monthlyCashFlow([
    txn({ date: "2026-11-01", amount: -3000, category_primary: "INCOME", category_detailed: "INCOME_WAGES" }),
    txn({ date: "2026-11-03", amount: 42.5, category_primary: "FOOD_AND_DRINK" }),
    txn({ date: "2026-11-04", amount: 1800, category_primary: "RENT_AND_UTILITIES" }),
  ]);
  assert.equal(m.month, "2026-11");
  assert.equal(m.inflow, 3000);
  assert.equal(m.outflow, 1842.5);
  assert.equal(m.net, 1157.5);
  assert.deepEqual(m.byCategory.map((c) => c.category), ["RENT_AND_UTILITIES", "FOOD_AND_DRINK"]);
});

test("a credit card payment is a transfer, not spending twice", () => {
  const months = monthlyCashFlow([
    txn({ date: "2026-11-10", amount: 500, category_primary: "LOAN_PAYMENTS", category_detailed: "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT" }),
    txn({ date: "2026-11-11", amount: -500, account_id: "card", category_primary: "LOAN_PAYMENTS", category_detailed: "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT" }),
  ]);
  assert.equal(months.length, 0);
});

test("same amount out of one account and into another within days pairs as a transfer", () => {
  const out = txn({ date: "2026-11-10", amount: 250, category_primary: "GENERAL_SERVICES" });
  const inn = txn({ date: "2026-11-12", amount: -250, account_id: "savings", category_primary: "OTHER" });
  const far = txn({ date: "2026-11-25", amount: -250, account_id: "savings2", category_primary: "OTHER" });
  const paired = pairedTransfers([out, inn, far]);
  assert.ok(paired.has(out.transaction_id) && paired.has(inn.transaction_id));
  assert.ok(!paired.has(far.transaction_id), "outside the window, and each transaction pairs once");
});

test("same account never pairs with itself", () => {
  const a = txn({ date: "2026-11-10", amount: 20 });
  const b = txn({ date: "2026-11-10", amount: -20 });
  assert.equal(pairedTransfers([a, b]).size, 0);
});

test("money sent to a brokerage counts as invested, not spent", () => {
  const [m] = monthlyCashFlow([
    txn({ date: "2026-11-01", amount: -2000, category_primary: "INCOME" }),
    txn({ date: "2026-11-02", amount: 600, category_primary: "TRANSFER_OUT", category_detailed: "TRANSFER_OUT_INVESTMENT_AND_RETIREMENT_FUNDS" }),
  ]);
  assert.equal(m.invested, 600);
  assert.equal(m.outflow, 0);
  assert.equal(m.net, 1400);
});

test("a refund lowers spending instead of counting as income", () => {
  const t = txn({ date: "2026-11-05", amount: -30, category_primary: "GENERAL_MERCHANDISE" });
  assert.equal(classify(t, new Set()), "refund");
  const [m] = monthlyCashFlow([txn({ date: "2026-11-04", amount: 100, category_primary: "GENERAL_MERCHANDISE" }), t]);
  assert.equal(m.inflow, 0);
  assert.equal(m.outflow, 70);
});

test("pending transactions wait until they post", () => {
  assert.equal(monthlyCashFlow([txn({ date: "2026-11-05", amount: 10, pending: true })]).length, 0);
});

test("months come newest first", () => {
  const months = monthlyCashFlow([txn({ date: "2026-10-05", amount: 10 }), txn({ date: "2026-12-01", amount: 5 })]);
  assert.deepEqual(months.map((m) => m.month), ["2026-12", "2026-10"]);
});

test("category labels read as words", () => {
  assert.equal(categoryLabel("FOOD_AND_DRINK"), "Food and drink");
});
