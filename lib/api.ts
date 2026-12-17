import { NextResponse } from "next/server";
import { plaidErrorCode } from "./plaid.ts";
import { demoMode, HOSTED_WITHOUT_DEMO, hostedWithoutDemo } from "./demo.ts";

/** A JSON error the page can show, with Plaid's error code when there is one. Never echoes tokens. */
export function apiError(err: unknown, status = 500) {
  const code = plaidErrorCode(err);
  const raw = err instanceof Error ? err.message : "Something went wrong";
  const message = code ? `Plaid: ${code}` : /fetch failed|ENOTFOUND|ECONNREFUSED|timed? ?out/i.test(raw) ? "Couldn't reach Plaid. Check your internet connection." : raw;
  return NextResponse.json({ error: message }, { status });
}

/**
 * In demo mode the Plaid and database routes are off: the data is generated, and there are no keys to use. On a
 * public host without demo mode they're off too, so real accounts are never reachable from the internet.
 */
export function demoRefusal() {
  if (hostedWithoutDemo()) return NextResponse.json({ error: HOSTED_WITHOUT_DEMO }, { status: 403 });
  return demoMode() ? NextResponse.json({ error: "Demo mode shows sample data, so nothing can be linked, synced or saved." }, { status: 400 }) : null;
}
