import { NextResponse } from "next/server";
import { createLinkToken } from "@/lib/plaid.ts";
import { apiError, demoRefusal } from "@/lib/api.ts";

export const runtime = "nodejs";

/** A short-lived Link token for the browser to open Plaid Link. */
export async function POST() {
  const demo = demoRefusal();
  if (demo) return demo;
  try {
    return NextResponse.json({ link_token: await createLinkToken() });
  } catch (err) {
    return apiError(err);
  }
}
