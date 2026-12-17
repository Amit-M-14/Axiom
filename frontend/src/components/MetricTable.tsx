import type { MetricRow, MetricStatus } from '../types/audit'

const STATUS_DOT: Record<MetricStatus, string> = {
  pass: 'bg-success',
  fail: 'bg-danger',
  warn: 'bg-warning',
  neutral: 'bg-secondary',
}

export default function MetricTable({ rows }: { rows: MetricRow[] }) {
  return (
    <div className="overflow-hidden rounded-[6px] border border-border bg-panel">
      <table className="w-full border-collapse">
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="h-10 border-b border-border last:border-b-0">
              <td className="px-3 text-[14px] leading-[20px] text-ink">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[row.status ?? 'neutral']}`}
                    aria-hidden="true"
                  />
                  <span>{row.label}</span>
                </div>
              </td>
              <td className="px-3 text-right text-[14px] leading-[20px] font-medium tabular-nums text-ink">
                {row.value}
              </td>
              <td className="px-3 text-right text-[12px] leading-[16px] tabular-nums text-secondary">
                {row.delta ?? ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
