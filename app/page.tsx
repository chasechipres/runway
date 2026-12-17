import Actions from "@/components/Actions.tsx";
import { categoryLabel, monthlyCashFlow } from "@/lib/cashflow.ts";
import { loadOverview, type Overview } from "@/lib/overview.ts";
import { budgetProgress, suggestBudgets } from "@/lib/budgets.ts";
import Budgets from "@/components/Budgets.tsx";
import BudgetEditor, { type BudgetOption } from "@/components/BudgetEditor.tsx";

export const dynamic = "force-dynamic";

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

export default async function CashFlowPage() {
  let overview: Overview;
  try {
    overview = await loadOverview(monthsAgo(11));
  } catch (err) {
    return (
      <main>
        <h1>Runway</h1>
        <p className="error">{err instanceof Error ? err.message : String(err)}</p>
        <p>
          See the README: copy <code>.env.example</code> to <code>.env.local</code>, fill it in, and restart. Or try it
          with sample data first: <code>npm run demo</code>.
        </p>
      </main>
    );
  }
  const { items, accounts, source } = overview;
  const months = monthlyCashFlow(overview.transactions).slice(0, 12);
  const peak = Math.max(1, ...months.flatMap((m) => [m.inflow, m.outflow + m.invested]));
  const sandbox = source === "sandbox";
  const now = new Date();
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

  return (
    <main>
      <header>
        <h1>Cash flow</h1>
        {sandbox && <span className="badge">Sandbox: Plaid test data</span>}
        {source === "demo" && <span className="badge">Demo: sample data, no bank linked</span>}
      </header>
      <Actions sandbox={sandbox} demo={source === "demo"} hasItems={items.length > 0} />

      {months.length === 0 ? (
        <p className="empty">No transactions yet. Link an account{sandbox ? " or load Plaid's test bank" : ""} to start.</p>
      ) : (
        <section>
          <table className="flow">
            <thead>
              <tr>
                <th>Month</th>
                <th>In</th>
                <th>Spent</th>
                <th>Invested</th>
                <th>Net</th>
                <th aria-label="Bars" />
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month}>
                  <td>{monthLabel(m.month)}</td>
                  <td>{money.format(m.inflow)}</td>
                  <td>{money.format(m.outflow)}</td>
                  <td>{money.format(m.invested)}</td>
                  <td className={m.net >= 0 ? "pos" : "neg"}>{money.format(m.net)}</td>
                  <td className="bars">
                    <div className="bar in" style={{ width: `${(m.inflow / peak) * 100}%` }} />
                    <div className="bar out" style={{ width: `${(m.outflow / peak) * 100}%` }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2>Budgets for {thisMonth}</h2>
          {progress.length > 0 ? (
            <Budgets progress={progress} />
          ) : (
            <p className="empty">No budgets yet. Pick a category below; the suggested amount is your average of the last three months.</p>
          )}
          {source !== "demo" && <BudgetEditor options={budgetOptions} />}
          <h2>Where {monthLabel(months[0].month)} went</h2>
          <ul className="cats">
            {months[0].byCategory.slice(0, 8).map((c) => (
              <li key={c.category}>
                <span>{categoryLabel(c.category)}</span>
                <span>{money.format(c.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {accounts.length > 0 && (
        <section>
          <h2>Accounts</h2>
          <ul className="accounts">
            {accounts.map((a) => (
              <li key={a.account_id}>
                <span>
                  {a.name}
                  {a.mask ? ` ••${a.mask}` : ""}
                </span>
                <span>{a.current_balance == null ? "-" : money.format(a.current_balance)}</span>
              </li>
            ))}
          </ul>
          <p className="muted">
            {items.map((i) => `${i.institution_name ?? "Linked login"}: ${i.last_error ? `needs attention (${i.last_error})` : i.last_synced_at ? `synced ${new Date(i.last_synced_at).toLocaleString()}` : "not synced yet"}`).join(" · ")}
          </p>
        </section>
      )}
    </main>
  );
}
