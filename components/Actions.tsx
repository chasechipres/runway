"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { usePlaidLink } from "react-plaid-link";

type Props = { sandbox: boolean; demo?: boolean; hasItems: boolean };

/**
 * Link an account with Plaid Link, sync, and (in Sandbox) load Plaid's test bank in one click. In demo mode there's
 * nothing to link, so it only says where the data comes from.
 */
export default function Actions({ sandbox, demo = false, hasItems }: Props) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const call = useCallback(
    async (label: string, url: string, body?: unknown) => {
      setBusy(label);
      setMessage(null);
      try {
        const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? res.statusText);
        const errors = (json.results ?? []).filter((r: { error?: string }) => r.error);
        setMessage(errors.length ? `Some logins need attention: ${errors.map((e: { error: string }) => e.error).join(", ")}` : "Up to date");
        router.refresh();
        return json;
      } catch (err) {
        setMessage(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(null);
      }
    },
    [router],
  );

  const { open, ready } = usePlaidLink({
    token,
    onSuccess: (public_token, metadata) => {
      void call("link", "/api/link/exchange", { public_token, institution_name: metadata.institution?.name ?? null });
      setToken(null);
    },
    onExit: () => setToken(null),
  });

  useEffect(() => {
    if (token && ready) open();
  }, [token, ready, open]);

  async function startLink() {
    setBusy("link");
    setMessage(null);
    try {
      const res = await fetch("/api/link/token", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? res.statusText);
      setToken(json.link_token);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  if (demo) {
    return (
      <div className="actions">
        <span className="message">
          You&apos;re looking at a made-up year of money. Run without <code>RUNWAY_DEMO</code> to link your own accounts.
        </span>
      </div>
    );
  }

  return (
    <div className="actions">
      <button onClick={startLink} disabled={busy !== null}>
        {busy === "link" ? "Opening Plaid…" : "Link an account"}
      </button>
      {hasItems && (
        <button onClick={() => call("sync", "/api/sync")} disabled={busy !== null}>
          {busy === "sync" ? "Syncing…" : "Sync now"}
        </button>
      )}
      {sandbox && (
        <button className="quiet" onClick={() => call("seed", "/api/sandbox/seed")} disabled={busy !== null}>
          {busy === "seed" ? "Loading…" : "Load Plaid test bank"}
        </button>
      )}
      {message && <span className="message">{message}</span>}
    </div>
  );
}
