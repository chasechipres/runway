import { monthlyCashFlow } from "./cashflow.ts";
import type { Txn } from "./types.ts";

/** A monthly spending limit for one Plaid primary category, like FOOD_AND_DRINK. */
export type Budget = { category: string; monthly: number };

export type BudgetStatus = "under" | "ahead" | "over";

export type BudgetProgress = Budget & {
  spent: number; // this month so far, net of refunds
  pace: number; // what the budget allows by today if spent evenly through the month
  left: number; // budget minus spent (negative when over)
  status: BudgetStatus; // under pace, ahead of pace, or over the whole month's budget
};

const round = (n: number) => Math.round(n * 100) / 100;

/** Day of month and month length for a local date. */
function monthPosition(today: Date) {
  const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  return { day: today.getDate(), days };
}

export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * How each budget is doing this month. Spending is counted the same way as the Cash flow table (transfers, card
 * payments and investing left out, refunds taken off), and pace is the share of the budget the month so far
 * allows: on the 15th of a 30-day month, half of it.
 */
export function budgetProgress(budgets: Budget[], txns: Txn[], today: Date = new Date()): BudgetProgress[] {
  const current = monthlyCashFlow(txns).find((m) => m.month === monthKey(today));
  const spentBy = new Map(current?.byCategory.map((c) => [c.category, c.amount]) ?? []);
  const { day, days } = monthPosition(today);
  return budgets
    .filter((b) => b.monthly > 0)
    .map((b) => {
      const spent = spentBy.get(b.category) ?? 0;
      const pace = round((b.monthly * day) / days);
      const status: BudgetStatus = spent > b.monthly ? "over" : spent > pace ? "ahead" : "under";
      return { ...b, spent, pace, left: round(b.monthly - spent), status };
    })
    .sort((a, b) => b.spent / b.monthly - a.spent / a.monthly);
}

/**
 * A starting budget per category: the average of the last three full months' spending, rounded up to the next
 * $10, for categories that had any. Used to fill in the form, never saved on its own.
 */
export function suggestBudgets(txns: Txn[], today: Date = new Date()): Budget[] {
  const thisMonth = monthKey(today);
  const full = monthlyCashFlow(txns).filter((m) => m.month < thisMonth).slice(0, 3);
  if (full.length === 0) return [];
  const totals = new Map<string, number>();
  for (const m of full) for (const c of m.byCategory) totals.set(c.category, (totals.get(c.category) ?? 0) + c.amount);
  return [...totals.entries()]
    .map(([category, total]) => ({ category, monthly: Math.ceil(total / full.length / 10) * 10 }))
    .filter((b) => b.monthly > 0)
    .sort((a, b) => b.monthly - a.monthly);
}

/** Checks a budget form submission. `monthly` of null or 0 means remove the budget. */
export function parseBudgetInput(body: unknown): { category: string; monthly: number | null } | { error: string } {
  if (!body || typeof body !== "object") return { error: "Send a category and a monthly amount." };
  const { category, monthly } = body as { category?: unknown; monthly?: unknown };
  if (typeof category !== "string" || !/^[A-Z][A-Z_]{1,60}$/.test(category)) return { error: "Unknown category." };
  if (monthly === null || monthly === 0) return { category, monthly: null };
  if (typeof monthly !== "number" || !Number.isFinite(monthly) || monthly < 0 || monthly > 1_000_000)
    return { error: "The budget must be an amount between $0 and $1,000,000." };
  return { category, monthly: round(monthly) };
}
