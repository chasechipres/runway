import Database from "better-sqlite3-multiple-ciphers";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { decrypt, deriveKey, encrypt } from "./crypto.ts";
import type { Txn } from "./types.ts";
import type { Budget } from "./budgets.ts";
import type { Insight } from "./insights.ts";

export type DB = Database.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS items (
  item_id TEXT PRIMARY KEY,
  institution_name TEXT,
  access_token_enc TEXT NOT NULL,
  cursor TEXT,
  created_at TEXT NOT NULL,
  last_synced_at TEXT,
  last_error TEXT
);
CREATE TABLE IF NOT EXISTS accounts (
  account_id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  name TEXT NOT NULL,
  mask TEXT,
  type TEXT,
  subtype TEXT,
  current_balance REAL,
  available_balance REAL,
  iso_currency_code TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS transactions (
  transaction_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  date TEXT NOT NULL,
  name TEXT NOT NULL,
  merchant_name TEXT,
  amount REAL NOT NULL,
  iso_currency_code TEXT,
  category_primary TEXT,
  category_detailed TEXT,
  pending INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS transactions_date ON transactions(date);
CREATE TABLE IF NOT EXISTS budgets (
  category TEXT PRIMARY KEY,
  monthly REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS balance_snapshots (
  date TEXT NOT NULL,
  account_id TEXT NOT NULL,
  current_balance REAL,
  PRIMARY KEY (date, account_id)
);
`;

/** Opens (or creates) the SQLCipher-encrypted database. The same passphrase also seals the access tokens. */
export function openDb(path: string, passphrase: string): DB {
  if (!passphrase) throw new Error("FINANCE_DB_KEY is not set. Copy .env.example to .env.local and set it.");
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma(`cipher='sqlcipher'`);
  db.pragma(`key=${quote(passphrase)}`);
  try {
    db.exec(SCHEMA);
  } catch (err) {
    db.close();
    throw new Error("Couldn't open the database: wrong FINANCE_DB_KEY, or the file isn't this app's database.", { cause: err });
  }
  db.pragma("journal_mode = WAL");
  return db;
}

function quote(s: string) {
  return `'${s.replace(/'/g, "''")}'`;
}

function tokenKey(db: DB, passphrase: string): Buffer {
  let row = db.prepare("SELECT value FROM meta WHERE key = 'token_salt'").get() as { value: string } | undefined;
  if (!row) {
    row = { value: randomBytes(16).toString("base64") };
    db.prepare("INSERT INTO meta (key, value) VALUES ('token_salt', ?)").run(row.value);
  }
  return deriveKey(passphrase, Buffer.from(row.value, "base64"));
}

export function saveItem(db: DB, passphrase: string, item: { item_id: string; access_token: string; institution_name: string | null }) {
  db.prepare(
    `INSERT INTO items (item_id, institution_name, access_token_enc, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(item_id) DO UPDATE SET access_token_enc = excluded.access_token_enc, institution_name = excluded.institution_name`,
  ).run(item.item_id, item.institution_name, encrypt(item.access_token, tokenKey(db, passphrase)), new Date().toISOString());
}

export type ItemRow = { item_id: string; institution_name: string | null; cursor: string | null; last_synced_at: string | null; last_error: string | null };

export function listItems(db: DB): ItemRow[] {
  return db.prepare("SELECT item_id, institution_name, cursor, last_synced_at, last_error FROM items ORDER BY created_at").all() as ItemRow[];
}

/** The decrypted access token, for server-side Plaid calls only. Never send it to the browser. */
export function accessToken(db: DB, passphrase: string, itemId: string): string {
  const row = db.prepare("SELECT access_token_enc FROM items WHERE item_id = ?").get(itemId) as { access_token_enc: string } | undefined;
  if (!row) throw new Error(`No linked item ${itemId}`);
  return decrypt(row.access_token_enc, tokenKey(db, passphrase));
}

export type AccountRow = {
  account_id: string; item_id: string; name: string; mask: string | null; type: string | null; subtype: string | null;
  current_balance: number | null; available_balance: number | null; iso_currency_code: string | null;
};

export function upsertAccounts(db: DB, itemId: string, accounts: Omit<AccountRow, "item_id">[], today: string) {
  const up = db.prepare(
    `INSERT INTO accounts (account_id, item_id, name, mask, type, subtype, current_balance, available_balance, iso_currency_code, updated_at)
     VALUES (@account_id, @item_id, @name, @mask, @type, @subtype, @current_balance, @available_balance, @iso_currency_code, @updated_at)
     ON CONFLICT(account_id) DO UPDATE SET name = excluded.name, mask = excluded.mask, type = excluded.type, subtype = excluded.subtype,
       current_balance = excluded.current_balance, available_balance = excluded.available_balance,
       iso_currency_code = excluded.iso_currency_code, updated_at = excluded.updated_at`,
  );
  const snap = db.prepare(
    `INSERT INTO balance_snapshots (date, account_id, current_balance) VALUES (?, ?, ?)
     ON CONFLICT(date, account_id) DO UPDATE SET current_balance = excluded.current_balance`,
  );
  const now = new Date().toISOString();
  db.transaction(() => {
    for (const a of accounts) {
      up.run({ ...a, item_id: itemId, updated_at: now });
      snap.run(today, a.account_id, a.current_balance);
    }
  })();
}

export function listAccounts(db: DB): AccountRow[] {
  return db.prepare("SELECT * FROM accounts ORDER BY item_id, name").all() as AccountRow[];
}

export type TxnChanges = { upsert: (Txn & { iso_currency_code: string | null })[]; remove: string[] };

/** Applies one /transactions/sync page and moves the item's cursor, in one database transaction. */
export function applyTxnChanges(db: DB, itemId: string, changes: TxnChanges, nextCursor: string) {
  const up = db.prepare(
    `INSERT INTO transactions (transaction_id, account_id, item_id, date, name, merchant_name, amount, iso_currency_code, category_primary, category_detailed, pending)
     VALUES (@transaction_id, @account_id, @item_id, @date, @name, @merchant_name, @amount, @iso_currency_code, @category_primary, @category_detailed, @pending)
     ON CONFLICT(transaction_id) DO UPDATE SET account_id = excluded.account_id, date = excluded.date, name = excluded.name,
       merchant_name = excluded.merchant_name, amount = excluded.amount, iso_currency_code = excluded.iso_currency_code,
       category_primary = excluded.category_primary, category_detailed = excluded.category_detailed, pending = excluded.pending`,
  );
  const del = db.prepare("DELETE FROM transactions WHERE transaction_id = ?");
  const cursor = db.prepare("UPDATE items SET cursor = ? WHERE item_id = ?");
  db.transaction(() => {
    for (const t of changes.upsert) up.run({ ...t, item_id: itemId, pending: t.pending ? 1 : 0 });
    for (const id of changes.remove) del.run(id);
    cursor.run(nextCursor, itemId);
  })();
}

export function markSynced(db: DB, itemId: string, error: string | null) {
  db.prepare("UPDATE items SET last_synced_at = ?, last_error = ? WHERE item_id = ?").run(new Date().toISOString(), error, itemId);
}

export function listTransactions(db: DB, sinceDate: string): Txn[] {
  const rows = db
    .prepare(
      `SELECT transaction_id, account_id, date, name, merchant_name, amount, category_primary, category_detailed, pending
       FROM transactions WHERE date >= ? ORDER BY date`,
    )
    .all(sinceDate) as (Omit<Txn, "pending"> & { pending: number })[];
  return rows.map((r) => ({ ...r, pending: r.pending === 1 }));
}

export function listBudgets(db: DB): Budget[] {
  return db.prepare("SELECT category, monthly FROM budgets ORDER BY category").all() as Budget[];
}

/** Sets one category's monthly budget, or removes it when `monthly` is null or 0. */
export function setBudget(db: DB, category: string, monthly: number | null) {
  if (!monthly) db.prepare("DELETE FROM budgets WHERE category = ?").run(category);
  else
    db.prepare("INSERT INTO budgets (category, monthly) VALUES (?, ?) ON CONFLICT(category) DO UPDATE SET monthly = excluded.monthly").run(
      category,
      monthly,
    );
}

export type SavedInsights = { generatedAt: string; items: Insight[] };

/** The latest insights from Claude, kept in the encrypted database so they show again after a restart. */
export function saveInsights(db: DB, saved: SavedInsights) {
  db.prepare("INSERT INTO meta (key, value) VALUES ('insights', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify(saved));
}

export function loadInsights(db: DB): SavedInsights | null {
  const row = db.prepare("SELECT value FROM meta WHERE key = 'insights'").get() as { value: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.value) as SavedInsights;
  } catch {
    return null;
  }
}

let shared: DB | null = null;

/** The app's database, opened once per server process from the environment. */
export function appDb(): DB {
  if (!shared) shared = openDb(dbPath(), passphrase());
  return shared;
}

export function passphrase(): string {
  return process.env.FINANCE_DB_KEY ?? "";
}

export function dbPath(): string {
  return resolve(/*turbopackIgnore: true*/ process.env.FINANCE_DB_PATH || "data/finance.db");
}
