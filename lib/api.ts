import { NextResponse } from "next/server";
import { plaidErrorCode } from "./plaid.ts";

/** A JSON error the page can show, with Plaid's error code when there is one. Never echoes tokens. */
export function apiError(err: unknown, status = 500) {
  const code = plaidErrorCode(err);
  const raw = err instanceof Error ? err.message : "Something went wrong";
  const message = code ? `Plaid: ${code}` : /fetch failed|ENOTFOUND|ECONNREFUSED|timed? ?out/i.test(raw) ? "Couldn't reach Plaid. Check your internet connection." : raw;
  return NextResponse.json({ error: message }, { status });
}
