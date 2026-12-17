"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type BudgetOption = { category: string; label: string; current: number | null; suggested: number | null };

/** Set or remove one category's monthly budget. Suggestions are the last three months' average. */
export default function BudgetEditor({ options }: { options: BudgetOption[] }) {
  const router = useRouter();
  const [category, setCategory] = useState(options[0]?.category ?? "");
  const chosen = options.find((o) => o.category === category);
  const [amount, setAmount] = useState(String(chosen?.current ?? chosen?.suggested ?? ""));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (options.length === 0) return null;

  function pick(next: string) {
    setCategory(next);
    const o = options.find((x) => x.category === next);
    setAmount(String(o?.current ?? o?.suggested ?? ""));
    setMessage(null);
  }

  async function save(monthly: number | null) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/budgets", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ category, monthly }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? res.statusText);
      setMessage(monthly ? "Saved" : "Removed");
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="budget-editor"
      onSubmit={(e) => {
        e.preventDefault();
        void save(Number(amount) || null);
      }}
    >
      <select value={category} onChange={(e) => pick(e.target.value)} aria-label="Category">
        {options.map((o) => (
          <option key={o.category} value={o.category}>
            {o.label}
            {o.current ? "" : o.suggested ? ` (about $${o.suggested}/mo)` : ""}
          </option>
        ))}
      </select>
      <label className="amount">
        $
        <input type="number" min="0" step="10" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Monthly budget" />
        / month
      </label>
      <button type="submit" disabled={busy}>
        {chosen?.current ? "Update" : "Set budget"}
      </button>
      {chosen?.current ? (
        <button type="button" className="quiet" disabled={busy} onClick={() => void save(null)}>
          Remove
        </button>
      ) : null}
      {message && <span className="message">{message}</span>}
    </form>
  );
}
