import type { AccountRow, ItemRow, SavedInsights } from "./db.ts";
import type { Txn } from "./types.ts";
import type { Budget } from "./budgets.ts";
import { demoData, demoMode, HOSTED_WITHOUT_DEMO, hostedWithoutDemo } from "./demo.ts";

export type Source = "demo" | "sandbox" | "production";

/** Everything the overview page shows. */
export type Overview = { source: Source; items: ItemRow[]; accounts: AccountRow[]; transactions: Txn[]; budgets: Budget[]; insights: SavedInsights | null };

/**
 * Loads the overview from the demo generator or from the encrypted database. Demo mode never imports the
 * database or the Plaid client, so it runs with no keys, no native SQLite build and no network.
 */
export async function loadOverview(sinceDate: string, now: Date = new Date()): Promise<Overview> {
  if (hostedWithoutDemo()) throw new Error(HOSTED_WITHOUT_DEMO);
  if (demoMode()) {
    const d = demoData(now);
    return { source: "demo", items: d.items, accounts: d.accounts, transactions: d.transactions.filter((t) => t.date >= sinceDate), budgets: d.budgets, insights: null };
  }
  const { appDb, listAccounts, listBudgets, listItems, listTransactions, loadInsights } = await import("./db.ts");
  const { plaidEnv } = await import("./plaid.ts");
  const db = appDb();
  return { source: plaidEnv(), items: listItems(db), accounts: listAccounts(db), transactions: listTransactions(db, sinceDate), budgets: listBudgets(db), insights: loadInsights(db) };
}
