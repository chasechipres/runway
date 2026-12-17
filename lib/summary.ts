import type { AccountRow } from "./db.ts";
import type { MonthFlow } from "./types.ts";

const round = (n: number) => Math.round(n * 100) / 100;

export type FlowSummary = {
  current: MonthFlow | null; // this month so far
  months: number; // full months averaged (up to 12)
  avgIn: number;
  avgSpent: number;
  avgNet: number;
  savingsRate: number | null; // share of income not spent (saved or invested), 0-1, over the full months
};

/** Averages over the last 12 full months (this month left out, since it isn't over), plus this month so far. */
export function flowSummary(months: MonthFlow[], thisMonth: string): FlowSummary {
  const current = months.find((m) => m.month === thisMonth) ?? null;
  const full = months.filter((m) => m.month < thisMonth).slice(0, 12);
  const sum = (f: (m: MonthFlow) => number) => full.reduce((s, m) => s + f(m), 0);
  const n = full.length;
  const income = sum((m) => m.inflow);
  return {
    current,
    months: n,
    avgIn: n ? round(income / n) : 0,
    avgSpent: n ? round(sum((m) => m.outflow) / n) : 0,
    avgNet: n ? round(sum((m) => m.net) / n) : 0,
    savingsRate: income > 0 ? round((income - sum((m) => m.outflow)) / income) : null,
  };
}

export type Balances = {
  cash: number; // checking and savings
  invested: number; // brokerage and retirement
  owed: number; // credit cards and loans
  netWorth: number;
};

/** Totals by kind of account. Plaid reports what's owed on a card or loan as a positive balance. */
export function balances(accounts: Pick<AccountRow, "type" | "current_balance">[]): Balances {
  let cash = 0;
  let invested = 0;
  let owed = 0;
  for (const a of accounts) {
    const b = a.current_balance ?? 0;
    if (a.type === "depository") cash += b;
    else if (a.type === "investment") invested += b;
    else if (a.type === "credit" || a.type === "loan") owed += b;
  }
  return { cash: round(cash), invested: round(invested), owed: round(owed), netWorth: round(cash + invested - owed) };
}

/**
 * The app's namesake: how many months your cash would cover your average spending if income stopped today.
 * Null when there's no spending history to measure against.
 */
export function runwayMonths(cash: number, avgSpent: number): number | null {
  if (avgSpent <= 0) return null;
  return Math.max(0, Math.round((cash / avgSpent) * 10) / 10);
}

/** A round top for a chart's y axis, at or above the peak, so the gridlines land on even amounts. */
export function niceMax(peak: number): number {
  if (!(peak > 0)) return 1000;
  const pow = 10 ** Math.floor(Math.log10(peak));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * pow >= peak) return Math.round(m * pow);
  return 10 * pow;
}
