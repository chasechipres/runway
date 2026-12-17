import { NextResponse } from "next/server";
import { appDb, setBudget } from "@/lib/db.ts";
import { apiError, demoRefusal } from "@/lib/api.ts";
import { parseBudgetInput } from "@/lib/budgets.ts";

export const runtime = "nodejs";

/** Sets or clears one category's monthly budget: `{ category: "FOOD_AND_DRINK", monthly: 600 }`, or `monthly: null`. */
export async function POST(req: Request) {
  const demo = demoRefusal();
  if (demo) return demo;
  try {
    const parsed = parseBudgetInput(await req.json().catch(() => null));
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    setBudget(appDb(), parsed.category, parsed.monthly);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
