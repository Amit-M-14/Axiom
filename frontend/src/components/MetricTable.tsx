import type { MetricRow, MetricStatus } from '../types/audit'

const STATUS_DOT: Record<MetricStatus, string> = {
  pass: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]',
  fail: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.5)]',
  warn: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.5)]',
  neutral: 'bg-slate-500',
}

export default function MetricTable({ rows }: { rows: MetricRow[] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-slate-900/50">
      <table className="w-full border-collapse text-xs">
        <tbody>
          {rows.map((row, idx) => (
            <tr
              key={row.label}
              className={
                'transition-colors duration-150 hover:bg-white/[0.03] ' +
                (idx % 2 === 0 ? 'bg-white/[0.015]' : 'bg-transparent')
              }
            >
              <td className="border-b border-white/[0.05] px-3 py-2 text-slate-300">
                <div className="flex items-center gap-2">
                  <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[row.status ?? 'neutral']}`} />
                  <span>{row.label}</span>
                </div>
              </td>
              <td className="border-b border-white/[0.05] px-3 py-2 text-right font-mono font-medium tabular-nums text-slate-100">
                {row.value}
              </td>
              <td className="border-b border-white/[0.05] px-3 py-2 text-right font-mono text-[11px] tabular-nums text-slate-500">
                {row.delta ?? ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
