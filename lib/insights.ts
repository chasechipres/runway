import { categoryLabel, monthlyCashFlow } from "./cashflow.ts";
import { budgetProgress, monthKey, type Budget } from "./budgets.ts";
import { balances, flowSummary, runwayMonths } from "./summary.ts";
import type { AccountRow } from "./db.ts";
import type { Txn } from "./types.ts";

/**
 * Everything Claude is shown: totals only. No merchant names, account names or numbers, transaction ids,
 * dates of single purchases, institution names or tokens ever go in here, so they can't reach the prompt.
 */
export type InsightFigures = {
  today: string; // YYYY-MM-DD
  months: { month: string; in: number; spent: number; invested: number; net: number }[]; // newest first, full months
  thisMonthSoFar: { in: number; spent: number; invested: number; dayOfMonth: number; daysInMonth: number } | null;
  topCategories: { category: string; avgPerMonth: number; lastMonth: number }[]; // last 3 full months
  budgets: { category: string; monthly: number; spent: number; status: string }[];
  savingsRate: number | null;
  cash: number;
  invested: number;
  owed: number;
  runwayMonths: number | null;
};

const round = (n: number) => Math.round(n);

export function insightFigures(input: { transactions: Txn[]; accounts: Pick<AccountRow, "type" | "current_balance">[]; budgets: Budget[] }, now: Date = new Date()): InsightFigures {
  const thisMonth = monthKey(now);
  const all = monthlyCashFlow(input.transactions);
  const full = all.filter((m) => m.month < thisMonth).slice(0, 12);
  const current = all.find((m) => m.month === thisMonth) ?? null;
  const flow = flowSummary(all, thisMonth);
  const totals = balances(input.accounts);

  const recent = full.slice(0, 3);
  const cats = new Map<string, number>();
  for (const m of recent) for (const c of m.byCategory) cats.set(c.category, (cats.get(c.category) ?? 0) + c.amount);
  const lastMonth = new Map(recent[0]?.byCategory.map((c) => [c.category, c.amount]) ?? []);

  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return {
    today: `${thisMonth}-${String(now.getDate()).padStart(2, "0")}`,
    months: full.map((m) => ({ month: m.month, in: round(m.inflow), spent: round(m.outflow), invested: round(m.invested), net: round(m.net) })),
    thisMonthSoFar: current
      ? { in: round(current.inflow), spent: round(current.outflow), invested: round(current.invested), dayOfMonth: now.getDate(), daysInMonth: days }
      : null,
    topCategories: [...cats.entries()]
      .map(([category, total]) => ({ category: categoryLabel(category), avgPerMonth: round(total / Math.max(1, recent.length)), lastMonth: round(lastMonth.get(category) ?? 0) }))
      .sort((a, b) => b.avgPerMonth - a.avgPerMonth)
      .slice(0, 8),
    budgets: budgetProgress(input.budgets, input.transactions, now).map((b) => ({
      category: categoryLabel(b.category),
      monthly: round(b.monthly),
      spent: round(b.spent),
      status: b.status === "under" ? "on track" : b.status === "ahead" ? "ahead of pace" : "over budget",
    })),
    savingsRate: flow.savingsRate,
    cash: round(totals.cash),
    invested: round(totals.invested),
    owed: round(totals.owed),
    runwayMonths: runwayMonths(totals.cash, flow.avgSpent),
  };
}

/** The whole prompt sent to `claude -p`: instructions plus the figures as JSON. */
export function insightPrompt(figures: InsightFigures): string {
  return `You are the insights writer inside Runway, a personal finance overview that one person runs on their own computer.
Below are summarized figures from their linked accounts, in US dollars. Amounts are monthly totals, category totals and balances only.

Write 3 to 5 short insights that would help this person understand their money this month. Each one:
- states something specific that the figures show (a trend, a change from usual, a budget running ahead, how much cash covers), with the numbers;
- says in one sentence what they could consider doing about it;
- uses plain, friendly language, no jargon, no judgement.

At most one insight may be about investing, and it must be general education (for example what an emergency fund is, or how diversified index funds work), never a recommendation to buy or sell a particular security, and never presented as personal financial advice.
Don't invent figures that aren't below. If the data is too thin to say something, say less.

Reply with only a JSON array, no prose around it, like:
[{"title": "Short headline", "detail": "One to three sentences.", "kind": "spending" | "saving" | "budget" | "investing" | "income"}]

Figures:
${JSON.stringify(figures, null, 2)}
`;
}

export type Insight = { title: string; detail: string; kind: "spending" | "saving" | "budget" | "investing" | "income" };
const KINDS = new Set(["spending", "saving", "budget", "investing", "income"]);

/** Reads Claude's reply. Accepts the JSON array alone or wrapped in a code fence; drops anything malformed. */
export function parseInsights(text: string): Insight[] {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((i): i is Insight => !!i && typeof i.title === "string" && typeof i.detail === "string")
    .map((i) => ({ title: i.title.trim().slice(0, 120), detail: i.detail.trim().slice(0, 600), kind: KINDS.has(i.kind) ? i.kind : "spending" }))
    .filter((i) => i.title && i.detail)
    .slice(0, 5);
}

const money = (n: number) => `$${Math.round(Math.abs(n)).toLocaleString("en-US")}`;

/**
 * Quick takes worked out on this computer from the same figures, with no AI: shown always, including in demo
 * mode, and as a fallback when the `claude` CLI isn't installed.
 */
export function quickTakes(f: InsightFigures): Insight[] {
  const out: Insight[] = [];
  const over = f.budgets.filter((b) => b.status === "over budget");
  const ahead = f.budgets.filter((b) => b.status === "ahead of pace");
  if (over.length) {
    const b = over[0];
    out.push({ kind: "budget", title: `${b.category} is over budget`, detail: `${money(b.spent)} spent against a ${money(b.monthly)} budget this month.` });
  }
  if (ahead.length) {
    const b = ahead[0];
    out.push({
      kind: "budget",
      title: `${b.category} is running ahead of pace`,
      detail: `${money(b.spent)} of ${money(b.monthly)} spent by day ${f.thisMonthSoFar?.dayOfMonth ?? "?"}. Slowing down a little keeps it inside the budget.`,
    });
  }
  const top = f.topCategories.find((c) => c.avgPerMonth > 0 && c.lastMonth > c.avgPerMonth * 1.25);
  if (top) {
    out.push({
      kind: "spending",
      title: `${top.category} was higher last month`,
      detail: `${money(top.lastMonth)}, against a ${money(top.avgPerMonth)} average over the last three months.`,
    });
  }
  if (f.savingsRate != null) {
    out.push({
      kind: "saving",
      title: `You kept ${Math.round(f.savingsRate * 100)}% of what you earned`,
      detail: `Over the last ${f.months.length} full months, after spending, that went to savings and investing.`,
    });
  }
  if (f.runwayMonths != null) {
    out.push({
      kind: "investing",
      title: `Your cash covers ${f.runwayMonths} months of spending`,
      detail:
        f.runwayMonths >= 6
          ? "A common guideline is an emergency fund of three to six months of expenses. Cash beyond that is what people often consider for longer-term goals. General information, not advice."
          : "A common guideline is an emergency fund of three to six months of expenses before investing for the long term. General information, not advice.",
    });
  }
  return out.slice(0, 4);
}
