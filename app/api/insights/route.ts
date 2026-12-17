import { NextResponse } from "next/server";
import { appDb, listAccounts, listBudgets, listTransactions, saveInsights } from "@/lib/db.ts";
import { apiError, demoRefusal } from "@/lib/api.ts";
import { insightFigures, insightPrompt, parseInsights } from "@/lib/insights.ts";
import { askClaude } from "@/lib/claude.ts";

export const runtime = "nodejs";

/** Asks the local `claude` CLI for fresh insights from summarized figures, saves them and returns them. */
export async function POST() {
  const demo = demoRefusal();
  if (demo) return demo;
  try {
    const db = appDb();
    const since = new Date();
    since.setDate(1);
    since.setMonth(since.getMonth() - 12);
    const figures = insightFigures({
      transactions: listTransactions(db, since.toISOString().slice(0, 10)),
      accounts: listAccounts(db),
      budgets: listBudgets(db),
    });
    if (figures.months.length === 0) return NextResponse.json({ error: "Sync at least one full month of transactions first." }, { status: 400 });
    const items = parseInsights(await askClaude(insightPrompt(figures)));
    if (items.length === 0) return NextResponse.json({ error: "Claude's answer couldn't be read. Try again." }, { status: 502 });
    const saved = { generatedAt: new Date().toISOString(), items };
    saveInsights(db, saved);
    return NextResponse.json(saved);
  } catch (err) {
    return apiError(err);
  }
}
