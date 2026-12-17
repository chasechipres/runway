import { NextResponse } from "next/server";
import { syncAll } from "@/lib/plaid.ts";
import { appDb, passphrase } from "@/lib/db.ts";
import { apiError, demoRefusal } from "@/lib/api.ts";

export const runtime = "nodejs";

export async function POST() {
  const demo = demoRefusal();
  if (demo) return demo;
  try {
    return NextResponse.json({ results: await syncAll(appDb(), passphrase()) });
  } catch (err) {
    return apiError(err);
  }
}
