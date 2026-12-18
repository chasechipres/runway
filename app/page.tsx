import Actions from "@/components/Actions.tsx";
import { categoryLabel, monthlyCashFlow } from "@/lib/cashflow.ts";
import { loadOverview, type Overview } from "@/lib/overview.ts";
import { hostedWithoutDemo } from "@/lib/demo.ts";
import { budgetProgress, suggestBudgets } from "@/lib/budgets.ts";
import Budgets from "@/components/Budgets.tsx";
import BudgetEditor, { type BudgetOption } from "@/components/BudgetEditor.tsx";
import CashFlowChart from "@/components/CashFlowChart.tsx";
import { balances, flowSummary, runwayMonths } from "@/lib/summary.ts";
import { monthKey } from "@/lib/budgets.ts";
import type { AccountRow } from "@/lib/db.ts";
import { insightFigures, quickTakes } from "@/lib/insights.ts";
import Insights from "@/components/Insights.tsx";
import { connection } from "next/server";


const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function monthsAgo(n: number) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - n);
  return d.toISOString().slice(0, 10);
}

function monthLabel(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

const ACCOUNT_GROUPS: { title: string; types: string[] }[] = [
  { title: "Cash", types: ["depository"] },
  { title: "Investments", types: ["investment"] },
  { title: "Credit and loans", types: ["credit", "loan"] },
  { title: "Other", types: [] },
];

function groupOf(a: AccountRow) {
  return ACCOUNT_GROUPS.find((g) => g.types.includes(a.type ?? "")) ?? ACCOUNT_GROUPS[3];
}

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" />
      <path d="M9 24 L14 8 M23 24 L18 8" />
      <path d="M16 11 v2 M16 16 v2 M16 21 v2" />
    </svg>
  );
}

export default async function OverviewPage() {
  // Render on every request, except in the static demo build, which renders once at build time.
  if (process.env.RUNWAY_STATIC !== "1") await connection();
  let overview: Overview;
  try {
    overview = await loadOverview(monthsAgo(12));
  } catch (err) {
    return (
      <main>
        <header className="top">
          <div className="brand">
            <Logo /> Runway
          </div>
        </header>
        <p className="error">{err instanceof Error ? err.message : String(err)}</p>
        {!hostedWithoutDemo() && (
          <p>
            See the README: copy <code>.env.example</code> to <code>.env.local</code>, fill it in, and restart. Or try it
            with sample data first: <code>npm run demo</code>.
          </p>
        )}
      </main>
    );
  }
  const { items, accounts, source } = overview;
  const now = new Date();
  const thisMonthKey = monthKey(now);
  const months = monthlyCashFlow(overview.transactions).slice(0, 13);
  const sandbox = source === "sandbox";
  const progress = budgetProgress(overview.budgets, overview.transactions, now);
  const suggested = new Map(suggestBudgets(overview.transactions, now).map((b) => [b.category, b.monthly]));
  const current = new Map(overview.budgets.map((b) => [b.category, b.monthly]));
  const budgetOptions: BudgetOption[] = [...new Set([...suggested.keys(), ...current.keys()])].map((category) => ({
    category,
    label: categoryLabel(category),
    current: current.get(category) ?? null,
    suggested: suggested.get(category) ?? null,
  }));
  const thisMonth = now.toLocaleDateString("en-US", { month: "long" });
  const flow = flowSummary(months, thisMonthKey);
  const totals = balances(accounts);
  const runway = runwayMonths(totals.cash, flow.avgSpent);
  const latest = months[0];
  const catPeak = Math.max(1, ...(latest?.byCategory.map((c) => c.amount) ?? []));
  const quick = quickTakes(insightFigures(overview, now));

  return (
    <main>
      <header className="top">
        <div className="brand">
          <Logo /> Runway
        </div>
        {sandbox && <span className="badge">Sandbox: Plaid test data</span>}
        {source === "demo" && <span className="badge">Demo: sample data, no bank linked</span>}
      </header>
      <Actions sandbox={sandbox} demo={source === "demo"} hasItems={items.length > 0} />

      {months.length === 0 ? (
        <section className="panel empty-state">
          <h2>No transactions yet</h2>
          <p className="muted">
            Link an account{sandbox ? " or load Plaid's test bank" : ""} to start. Everything stays in an encrypted database on this computer.
          </p>
        </section>
      ) : (
        <>
          <section className="stats" aria-label="Summary">
            <div className="stat">
              <div className="stat-label">{thisMonth} so far</div>
              <div className={`stat-value ${(flow.current?.net ?? 0) >= 0 ? "pos" : "neg"}`}>{money.format(flow.current?.net ?? 0)}</div>
              <div className="stat-note">
                {money.format(flow.current?.inflow ?? 0)} in · {money.format(flow.current?.outflow ?? 0)} spent
              </div>
            </div>
            <div className="stat">
              <div className="stat-label">Kept of what you earned</div>
              <div className="stat-value">{flow.savingsRate == null ? "-" : `${Math.round(flow.savingsRate * 100)}%`}</div>
              <div className="stat-note">saved or invested, last {flow.months} full months</div>
            </div>
            <div className="stat">
              <div className="stat-label">Net worth</div>
              <div className="stat-value">{money.format(totals.netWorth)}</div>
              <div className="stat-note">
                {money.format(totals.cash + totals.invested)} owned · {money.format(totals.owed)} owed
              </div>
            </div>
            <div className="stat">
              <div className="stat-label">Runway</div>
              <div className="stat-value">{runway == null ? "-" : `${runway} months`}</div>
              <div className="stat-note">of average spending covered by cash</div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Cash flow</h2>
              <span className="muted">
                Avg {money.format(flow.avgIn)} in · {money.format(flow.avgSpent)} spent a month
              </span>
            </div>
            <CashFlowChart months={months} thisMonth={thisMonthKey} />
            <details>
              <summary>Month by month</summary>
              <table className="flow">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>In</th>
                    <th>Spent</th>
                    <th>Invested</th>
                    <th>Net</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((m) => (
                    <tr key={m.month}>
                      <td>
                        {monthLabel(m.month)}
                        {m.month === thisMonthKey ? <span className="muted"> (so far)</span> : null}
                      </td>
                      <td>{money.format(m.inflow)}</td>
                      <td>{money.format(m.outflow)}</td>
                      <td>{money.format(m.invested)}</td>
                      <td className={m.net >= 0 ? "pos" : "neg"}>{money.format(m.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </section>

          <section className="panel">
            <h2>Insights</h2>
            <Insights quick={quick} saved={overview.insights} canAsk={source !== "demo"} />
          </section>

          <div className="grid2">
            <section className="panel">
              <h2>Budgets for {thisMonth}</h2>
              {progress.length > 0 ? (
                <Budgets progress={progress} />
              ) : (
                <p className="empty">No budgets yet. Pick a category below; the suggested amount is your average of the last three months.</p>
              )}
              {source !== "demo" && <BudgetEditor options={budgetOptions} />}
            </section>

            <section className="panel">
              <h2>Where {monthLabel(latest.month)} went</h2>
              <ul className="cats">
                {latest.byCategory.slice(0, 8).map((c) => (
                  <li key={c.category}>
                    <div className="cat-row">
                      <span>{categoryLabel(c.category)}</span>
                      <span>{money.format(c.amount)}</span>
                    </div>
                    <div className="cat-bar" style={{ width: `${(c.amount / catPeak) * 100}%` }} />
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}

      {accounts.length > 0 && (
        <section className="panel">
          <h2>Accounts</h2>
          <div className="account-groups">
            {ACCOUNT_GROUPS.map((g) => {
              const list = accounts.filter((a) => groupOf(a) === g);
              if (list.length === 0) return null;
              return (
                <div key={g.title}>
                  <h3>{g.title}</h3>
                  <ul className="accounts">
                    {list.map((a) => (
                      <li key={a.account_id}>
                        <span>
                          {a.name}
                          {a.mask ? <span className="muted"> ••{a.mask}</span> : null}
                        </span>
                        <span>{a.current_balance == null ? "-" : money.format(a.current_balance)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
          <p className="muted">
            {items.map((i) => `${i.institution_name ?? "Linked login"}: ${i.last_error ? `needs attention (${i.last_error})` : i.last_synced_at ? `synced ${new Date(i.last_synced_at).toLocaleString("en-US")}` : "not synced yet"}`).join(" · ")}
          </p>
        </section>
      )}

      <footer className="foot muted">
        {source === "demo"
          ? "Demo mode: every name, account and number on this page is made up."
          : "Runway runs on your own computer. Your data stays in an encrypted database here, and nothing is sent anywhere but Plaid."}
      </footer>
    </main>
  );
}
