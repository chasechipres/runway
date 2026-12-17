import { NextResponse } from "next/server";
import { plaid, syncAll } from "@/lib/plaid.ts";
import { appDb, passphrase, saveItem } from "@/lib/db.ts";
import { apiError, demoRefusal } from "@/lib/api.ts";

export const runtime = "nodejs";

/** Swaps Link's public token for an access token, stores it encrypted, and runs a first sync. */
export async function POST(req: Request) {
  const demo = demoRefusal();
  if (demo) return demo;
  try {
    const body = (await req.json()) as { public_token?: string; institution_name?: string | null };
    if (!body.public_token) return NextResponse.json({ error: "public_token is required" }, { status: 400 });
    const data = await plaid().item.exchangePublicToken({ public_token: body.public_token });
    const db = appDb();
    saveItem(db, passphrase(), { item_id: data.item_id, access_token: data.access_token, institution_name: body.institution_name ?? null });
    const results = await syncAll(db, passphrase());
    return NextResponse.json({ ok: true, results });
  } catch (err) {
    return apiError(err);
  }
}
