import { NextResponse } from "next/server";
import { Plaid } from "plaid";
import { plaid, plaidEnv, syncAll } from "@/lib/plaid.ts";
import { appDb, passphrase, saveItem } from "@/lib/db.ts";
import { apiError, demoRefusal } from "@/lib/api.ts";

export const runtime = "nodejs";

/**
 * Sandbox only: links Plaid's test bank without opening Link, using the `user_transactions_dynamic` test user,
 * whose transactions look like a real person's (paychecks, rent, subscriptions).
 */
export async function POST() {
  const demo = demoRefusal();
  if (demo) return demo;
  if (plaidEnv() !== "sandbox") return NextResponse.json({ error: "Only available with PLAID_ENV=sandbox" }, { status: 400 });
  try {
    const created = await plaid().sandbox.createPublicToken({
      institution_id: "ins_109508", // First Platypus Bank, Plaid's test institution
      initial_products: [Plaid.Products.Transactions],
      options: { override_username: "user_transactions_dynamic", override_password: "pass_good" },
    });
    const data = await plaid().item.exchangePublicToken({ public_token: created.public_token });
    const db = appDb();
    saveItem(db, passphrase(), { item_id: data.item_id, access_token: data.access_token, institution_name: "First Platypus Bank (test)" });
    return NextResponse.json({ ok: true, results: await syncAll(db, passphrase()) });
  } catch (err) {
    return apiError(err);
  }
}
