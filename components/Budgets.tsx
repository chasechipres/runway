import type { BudgetProgress } from "@/lib/budgets.ts";
import { categoryLabel } from "@/lib/cashflow.ts";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function statusText(b: BudgetProgress) {
  if (b.status === "over") return `Over by ${money.format(-b.left)}`;
  if (b.status === "ahead") return `Ahead of pace · ${money.format(b.left)} left`;
  return `On track · ${money.format(b.left)} left`;
}

/** This month's budgets: a bar per category, filled to what's spent, with a tick where an even pace would be. */
export default function Budgets({ progress }: { progress: BudgetProgress[] }) {
  return (
    <ul className="budgets">
      {progress.map((b) => {
        const fill = Math.min(1, b.spent / b.monthly) * 100;
        const tick = Math.min(1, b.pace / b.monthly) * 100;
        return (
          <li key={b.category} className={b.status}>
            <div className="budget-head">
              <span>{categoryLabel(b.category)}</span>
              <span>
                {money.format(b.spent)} <span className="muted">of {money.format(b.monthly)}</span>
              </span>
            </div>
            <div className="track" role="img" aria-label={`${categoryLabel(b.category)}: ${money.format(b.spent)} of ${money.format(b.monthly)}, ${statusText(b)}`}>
              <div className="fill" style={{ width: `${fill}%` }} />
              <div className="tick" style={{ left: `${tick}%` }} />
            </div>
            <div className="budget-status">{statusText(b)}</div>
          </li>
        );
      })}
    </ul>
  );
}
