import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { accessToken, applyTxnChanges, listItems, listTransactions, openDb, saveItem } from "../lib/db.ts";
import { decrypt, deriveKey, encrypt } from "../lib/crypto.ts";

const KEY = "correct horse battery staple";

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), "finance-coach-"));
  return { dir, path: join(dir, "finance.db") };
}

test("the database file is encrypted and needs the passphrase", () => {
  const { dir, path } = tempDb();
  try {
    const db = openDb(path, KEY);
    saveItem(db, KEY, { item_id: "item-1", access_token: "access-sandbox-0000-secret", institution_name: "Test Bank" });
    db.pragma("wal_checkpoint(TRUNCATE)");
    db.close();
    const raw = readFileSync(path);
    assert.ok(!raw.includes(Buffer.from("SQLite format 3")), "no plain SQLite header");
    assert.ok(!raw.includes(Buffer.from("Test Bank")), "no readable rows");
    assert.throws(() => openDb(path, "wrong passphrase"), /wrong FINANCE_DB_KEY/);
    const again = openDb(path, KEY);
    assert.equal(listItems(again)[0].institution_name, "Test Bank");
    again.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("access tokens are sealed inside the database and come back intact", () => {
  const { dir, path } = tempDb();
  try {
    const db = openDb(path, KEY);
    saveItem(db, KEY, { item_id: "item-1", access_token: "access-sandbox-1234", institution_name: null });
    const sealed = db.prepare("SELECT access_token_enc FROM items").get() as { access_token_enc: string };
    assert.ok(!sealed.access_token_enc.includes("access-sandbox"));
    assert.equal(accessToken(db, KEY, "item-1"), "access-sandbox-1234");
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("sync pages upsert, remove and move the cursor", () => {
  const { dir, path } = tempDb();
  try {
    const db = openDb(path, KEY);
    saveItem(db, KEY, { item_id: "item-1", access_token: "a", institution_name: null });
    const base = { account_id: "acc", name: "Coffee", merchant_name: null, iso_currency_code: "USD", category_primary: "FOOD_AND_DRINK", category_detailed: null, pending: true };
    applyTxnChanges(db, "item-1", { upsert: [{ ...base, transaction_id: "t1", date: "2026-11-02", amount: 4.5 }], remove: [] }, "c1");
    applyTxnChanges(db, "item-1", { upsert: [{ ...base, transaction_id: "t1", date: "2026-11-02", amount: 5, pending: false }], remove: [] }, "c2");
    assert.deepEqual(listTransactions(db, "2026-01-01").map((t) => [t.amount, t.pending]), [[5, false]]);
    applyTxnChanges(db, "item-1", { upsert: [], remove: ["t1"] }, "c3");
    assert.equal(listTransactions(db, "2026-01-01").length, 0);
    assert.equal(listItems(db)[0].cursor, "c3");
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("sealed values fail loudly with the wrong key", () => {
  const salt = Buffer.alloc(16, 1);
  const sealed = encrypt("hello", deriveKey("a", salt));
  assert.equal(decrypt(sealed, deriveKey("a", salt)), "hello");
  assert.throws(() => decrypt(sealed, deriveKey("b", salt)));
});
