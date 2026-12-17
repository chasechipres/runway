import { test } from "node:test";
import assert from "node:assert/strict";
import { balances, flowSummary, niceMax, runwayMonths } from "../lib/summary.ts";
import type { MonthFlow } from "../lib/types.ts";

const month = (m: string, inflow: number, outflow: number, invested = 0): MonthFlow => ({
  month: m, inflow, outflow, invested, net: inflow - outflow - invested, byCategory: [],
});

test("averages use full months only and the savings rate counts investing as saved", () => {
  const s = flowSummary(
    [month("2026-11", 1000, 900), month("2026-10", 6000, 3000, 600), month("2026-09", 4000, 3000, 600)],
    "2026-11",
  );
  assert.equal(s.current?.month, "2026-11");
  assert.equal(s.months, 2);
  assert.equal(s.avgIn, 5000);
  assert.equal(s.avgSpent, 3000);
  assert.equal(s.avgNet, 1400);
  assert.equal(s.savingsRate, 0.4);
});

test("with no history there's no savings rate and no runway", () => {
  const s = flowSummary([], "2026-11");
  assert.equal(s.current, null);
  assert.equal(s.savingsRate, null);
  assert.equal(runwayMonths(5000, s.avgSpent), null);
});

test("balances add cash and investments and take off what's owed", () => {
  const b = balances([
    { type: "depository", current_balance: 6000 },
    { type: "depository", current_balance: 14000 },
    { type: "investment", current_balance: 40000 },
    { type: "credit", current_balance: 800 },
    { type: "loan", current_balance: 12000 },
    { type: "other", current_balance: 99 },
    { type: "depository", current_balance: null },
  ]);
  assert.deepEqual(b, { cash: 20000, invested: 40000, owed: 12800, netWorth: 47200 });
});

test("runway is cash over average monthly spending, to one decimal", () => {
  assert.equal(runwayMonths(20000, 3000), 6.7);
  assert.equal(runwayMonths(-100, 3000), 0);
});

test("the chart's axis tops out at a round number at or above the peak", () => {
  assert.equal(niceMax(10290), 12000);
  assert.equal(niceMax(6880), 8000);
  assert.equal(niceMax(400), 400);
  assert.equal(niceMax(0), 1000);
  assert.equal(niceMax(NaN), 1000);
});
