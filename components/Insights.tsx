"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Insight } from "@/lib/insights.ts";
import type { SavedInsights } from "@/lib/db.ts";

type Props = { quick: Insight[]; saved: SavedInsights | null; canAsk: boolean };

function List({ items }: { items: Insight[] }) {
  return (
    <ul className="insights">
      {items.map((i) => (
        <li key={i.title} className={i.kind}>
          <div className="insight-title">{i.title}</div>
          <div className="insight-detail">{i.detail}</div>
        </li>
      ))}
    </ul>
  );
}

/** Quick takes worked out locally, plus Claude's latest insights and a button to ask for fresh ones. */
export default function Insights({ quick, saved, canAsk }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function ask() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/insights", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? res.statusText);
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {saved && saved.items.length > 0 ? (
        <>
          <h3>From Claude · {new Date(saved.generatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</h3>
          <List items={saved.items} />
          <h3>Quick takes</h3>
        </>
      ) : null}
      <List items={quick} />
      <div className="insight-actions">
        {canAsk ? (
          <button className="quiet" onClick={ask} disabled={busy}>
            {busy ? "Asking Claude…" : saved ? "Refresh with Claude" : "Ask Claude for insights"}
          </button>
        ) : (
          <span className="muted">In your own copy, Claude writes insights here from your monthly totals.</span>
        )}
        {message && <span className="message">{message}</span>}
      </div>
    </>
  );
}
