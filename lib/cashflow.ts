import type { MonthFlow, Txn } from "./types.ts";

/** Plaid categories that move money between your own accounts: never income or spending. */
const OWN_TRANSFER = new Set([
  "TRANSFER_IN_ACCOUNT_TRANSFER",
  "TRANSFER_OUT_ACCOUNT_TRANSFER",
  "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT",
]);

/** Money sent to a brokerage or retirement account: counted as invested, not spent. */
const INVESTED = new Set(["TRANSFER_OUT_INVESTMENT_AND_RETIREMENT_FUNDS"]);
/** Money coming back from a brokerage or retirement account: not income. */
const DIVESTED = new Set(["TRANSFER_IN_INVESTMENT_AND_RETIREMENT_FUNDS"]);

const PAIR_WINDOW_DAYS = 4;

function days(a: string, b: string) {
  return Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
}

/**
 * Transaction ids that are transfers between two of your linked accounts: the same amount leaving one account
 * and arriving in another within a few days. Plaid labels many of these, but not all (a card payment can show up
 * as a plain debit at the bank), so pairing catches the rest. Each transaction pairs at most once.
 */
export function pairedTransfers(txns: Txn[]): Set<string> {
  const out = new Set<string>();
  const posted = txns.filter((t) => !t.pending);
  const ins = posted.filter((t) => t.amount < 0);
  const used = new Set<string>();
  for (const o of posted) {
    if (o.amount <= 0) continue;
    const match = ins.find(
      (i) =>
        !used.has(i.transaction_id) &&
        i.account_id !== o.account_id &&
        Math.abs(i.amount + o.amount) < 0.005 &&
        days(i.date, o.date) <= PAIR_WINDOW_DAYS,
    );
    if (match) {
      used.add(match.transaction_id);
      out.add(o.transaction_id);
      out.add(match.transaction_id);
    }
  }
  return out;
}

export type Kind = "income" | "spending" | "refund" | "invested" | "transfer";

export function classify(t: Txn, paired: Set<string>): Kind {
  const detailed = t.category_detailed ?? "";
  if (INVESTED.has(detailed)) return "invested";
  if (OWN_TRANSFER.has(detailed) || DIVESTED.has(detailed) || paired.has(t.transaction_id)) return "transfer";
  if (t.amount > 0) return "spending";
  // Money in. A negative amount in a spending category (a return at a store) is a refund, not income.
  const primary = t.category_primary ?? "";
  if (primary === "INCOME" || primary === "TRANSFER_IN" || primary === "") return "income";
  return "refund";
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Inflow, outflow and spending by category per calendar month, newest month first. Pending transactions wait. */
export function monthlyCashFlow(txns: Txn[]): MonthFlow[] {
  const paired = pairedTransfers(txns);
  const months = new Map<string, { inflow: number; outflow: number; invested: number; cats: Map<string, number> }>();
  for (const t of txns) {
    if (t.pending) continue;
    const kind = classify(t, paired);
    if (kind === "transfer") continue;
    const key = t.date.slice(0, 7);
    let m = months.get(key);
    if (!m) months.set(key, (m = { inflow: 0, outflow: 0, invested: 0, cats: new Map() }));
    const cat = t.category_primary ?? "UNCATEGORIZED";
    if (kind === "income") m.inflow += -t.amount;
    else if (kind === "invested") m.invested += t.amount;
    else {
      // spending (positive) and refunds (negative) both land on outflow and on their category
      m.outflow += t.amount;
      m.cats.set(cat, (m.cats.get(cat) ?? 0) + t.amount);
    }
  }
  return [...months.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([month, m]) => ({
      month,
      inflow: round(m.inflow),
      outflow: round(m.outflow),
      invested: round(m.invested),
      net: round(m.inflow - m.outflow - m.invested),
      byCategory: [...m.cats.entries()]
        .map(([category, amount]) => ({ category, amount: round(amount) }))
        .filter((c) => c.amount > 0)
        .sort((a, b) => b.amount - a.amount),
    }));
}

/** "FOOD_AND_DRINK" -> "Food and drink" */
export function categoryLabel(category: string): string {
  const s = category.toLowerCase().replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
