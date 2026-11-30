import { groupDigits } from "@/lib/format";

/**
 * Lightweight, accessible SVG bar chart (server-rendered, no chart library).
 * Each bar has a <title> tooltip; a visually hidden table mirrors the data.
 */
export function BarChart({
  data,
  label,
  height = 180,
  formatLabel,
}: {
  data: { label: string; value: number }[];
  label: string;
  height?: number;
  formatLabel?: (l: string) => string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const barWidth = 100 / Math.max(1, data.length);
  const ticks = [max, Math.round(max / 2), 0];
  return (
    <figure className="w-full">
      <div className="flex gap-3">
        <div
          className="flex flex-col justify-between py-1 text-right text-[10px] text-muted-foreground"
          style={{ height }}
        >
          {ticks.map((t, i) => (
            <span key={i}>{groupDigits(t)}</span>
          ))}
        </div>
        <svg
          viewBox={`0 0 100 ${height}`}
          preserveAspectRatio="none"
          className="w-full overflow-visible"
          style={{ height }}
          role="img"
          aria-label={label}
        >
          {[0, 0.5, 1].map((f) => (
            <line
              key={f}
              x1="0"
              x2="100"
              y1={height * f}
              y2={height * f}
              stroke="var(--border)"
              strokeWidth="0.5"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {data.map((d, i) => {
            const h = (d.value / max) * (height - 4);
            return (
              <rect
                key={d.label}
                x={i * barWidth + barWidth * 0.18}
                y={height - h}
                width={barWidth * 0.64}
                height={Math.max(h, d.value > 0 ? 2 : 0)}
                rx="1.2"
                className="fill-primary transition-opacity hover:opacity-80"
              >
                <title>{`${formatLabel ? formatLabel(d.label) : d.label}: ${groupDigits(d.value)}`}</title>
              </rect>
            );
          })}
        </svg>
      </div>
      <div className="mt-2 flex justify-between pl-8 text-[10px] text-muted-foreground">
        <span>{formatLabel ? formatLabel(data[0]?.label ?? "") : data[0]?.label}</span>
        <span>{formatLabel ? formatLabel(data.at(-1)?.label ?? "") : data.at(-1)?.label}</span>
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{d.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
