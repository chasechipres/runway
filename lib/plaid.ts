import { Plaid, PlaidClient, PlaidEnvironment, PlaidError } from "plaid";
import { accessToken, applyTxnChanges, listItems, markSynced, upsertAccounts, type DB } from "./db.ts";
import type { Txn } from "./types.ts";

export function plaidEnv(): "sandbox" | "production" {
  return process.env.PLAID_ENV === "production" ? "production" : "sandbox";
}

let client: PlaidClient | null = null;

export function plaid(): PlaidClient {
  if (client) return client;
  const id = process.env.PLAID_CLIENT_ID;
  const secret = process.env.PLAID_SECRET;
  if (!id || !secret) throw new Error("PLAID_CLIENT_ID and PLAID_SECRET aren't set. Copy .env.example to .env.local and fill them in.");
  client = new PlaidClient({
    environment: plaidEnv() === "production" ? PlaidEnvironment.Production : PlaidEnvironment.Sandbox,
    clientId: id,
    secret,
  });
  return client;
}

/** Products asked for when linking. Investments is optional so bank-only logins still link. */
export const LINK_PRODUCTS = [Plaid.Products.Transactions];
export const OPTIONAL_PRODUCTS = [Plaid.Products.Investments];

export async function createLinkToken(): Promise<string> {
  const res = await plaid().link.createToken({
    user: { client_user_id: "local-user" },
    client_name: "Finance Coach",
    products: LINK_PRODUCTS,
    optional_products: OPTIONAL_PRODUCTS,
    country_codes: [Plaid.CountryCode.Us],
    language: "en",
    transactions: { days_requested: 730 },
  });
  return res.link_token;
}

export function toTxn(t: Plaid.Transaction): Txn & { iso_currency_code: string | null } {
  return {
    transaction_id: t.transaction_id,
    account_id: t.account_id,
    date: t.date,
    name: t.name,
    merchant_name: t.merchant_name ?? null,
    amount: t.amount,
    iso_currency_code: t.iso_currency_code ?? null,
    category_primary: t.personal_finance_category?.primary ?? null,
    category_detailed: t.personal_finance_category?.detailed ?? null,
    pending: t.pending,
  };
}

function toAccount(a: Plaid.AccountBase) {
  return {
    account_id: a.account_id,
    name: a.official_name || a.name,
    mask: a.mask ?? null,
    type: a.type ?? null,
    subtype: a.subtype ?? null,
    current_balance: a.balances.current ?? null,
    available_balance: a.balances.available ?? null,
    iso_currency_code: a.balances.iso_currency_code ?? null,
  };
}

/** Pulls every change since the item's cursor with /transactions/sync, plus fresh (cached) balances. */
export async function syncItem(db: DB, passphrase: string, itemId: string, cursor: string | null) {
  const token = accessToken(db, passphrase, itemId);
  const start = cursor ?? undefined;
  let next = start;
  let added = 0;
  let status: string | undefined;
  for (let page = 0; page < 200; page++) {
    let data;
    try {
      data = await plaid().transactions.sync({ access_token: token, cursor: next, count: 500 });
    } catch (err) {
      // Plaid asks to restart from the last saved cursor when data changed mid-pagination.
      if (plaidErrorCode(err) === "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION") {
        next = start;
        continue;
      }
      throw err;
    }
    applyTxnChanges(
      db,
      itemId,
      { upsert: [...data.added, ...data.modified].map(toTxn), remove: data.removed.map((r) => r.transaction_id) },
      data.next_cursor,
    );
    added += data.added.length;
    status = data.transactions_update_status;
    if (data.accounts?.length) upsertAccounts(db, itemId, data.accounts.map(toAccount), today());
    next = data.next_cursor;
    if (!data.has_more) break;
  }
  return { added, status };
}

export async function syncAll(db: DB, passphrase: string) {
  const results = [];
  for (const item of listItems(db)) {
    try {
      const r = await syncItem(db, passphrase, item.item_id, item.cursor);
      markSynced(db, item.item_id, null);
      results.push({ item_id: item.item_id, institution: item.institution_name, ...r });
    } catch (err) {
      const msg = plaidErrorCode(err) ?? (err instanceof Error ? err.message : String(err));
      markSynced(db, item.item_id, msg);
      results.push({ item_id: item.item_id, institution: item.institution_name, error: msg });
    }
  }
  return results;
}

export function plaidErrorCode(err: unknown): string | undefined {
  if (!(err instanceof PlaidError)) return undefined;
  const body = err.body as { error_code?: string } | null | undefined;
  return body?.error_code;
}

function today() {
  // Local calendar date, so a balance snapshot lands on the day you see on your clock.
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
