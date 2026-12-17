import type { MonthFlow } from "@/lib/types.ts";
import { niceMax } from "@/lib/summary.ts";

const W = 720;
const H = 240;
const PAD = { top: 12, right: 8, bottom: 28, left: 48 };


const short = (n: number) => (n >= 1000 ? `$${Math.round(n / 100) / 10}k`.replace(".0k", "k") : `$${Math.round(n)}`);

/**
 * Money in against money out, month by month, oldest on the left. The out bar stacks spending and investing, so
 * the gap above it is what you kept. The current month is drawn lighter because it isn't over.
 */
export default function CashFlowChart({ months, thisMonth }: { months: MonthFlow[]; thisMonth: string }) {
  const data = [...months].reverse();
  const top = niceMax(Math.max(0, ...data.flatMap((m) => [m.inflow, m.outflow + m.invested])));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + plotH - (Math.max(0, v) / top) * plotH;
  const slot = plotW / Math.max(1, data.length);
  const bar = Math.min(16, slot * 0.3);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Money in and out per month for the last year">
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="axis" x={PAD.left - 8} y={y(t) + 4} textAnchor="end">
              {short(t)}
            </text>
          </g>
        ))}
        {data.map((m, i) => {
          const cx = PAD.left + slot * i + slot / 2;
          const partial = m.month === thisMonth;
          const [yr, mo] = m.month.split("-").map(Number);
          const label = new Date(yr, mo - 1, 1).toLocaleDateString("en-US", { month: "short" });
          return (
            <g key={m.month} className={partial ? "partial" : undefined}>
              <title>{`${label} ${yr}: in ${short(m.inflow)}, spent ${short(m.outflow)}, invested ${short(m.invested)}`}</title>
              <rect className="in" x={cx - bar - 1} y={y(m.inflow)} width={bar} height={y(0) - y(m.inflow)} rx={3} />
              <rect className="out" x={cx + 1} y={y(m.outflow)} width={bar} height={y(0) - y(m.outflow)} rx={3} />
              {m.invested > 0 && (
                <rect className="inv" x={cx + 1} y={y(m.outflow + m.invested)} width={bar} height={y(m.outflow) - y(m.outflow + m.invested)} rx={3} />
              )}
              <text className="axis" x={cx} y={H - 8} textAnchor="middle">
                {label}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        <span>
          <i className="key in" /> In
        </span>
        <span>
          <i className="key out" /> Spent
        </span>
        <span>
          <i className="key inv" /> Invested
        </span>
      </figcaption>
    </figure>
  );
}
