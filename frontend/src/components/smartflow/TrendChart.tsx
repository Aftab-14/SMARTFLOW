type TrendChartProps = {
  title: string;
  description: string;
  values: number[];
  color: "blue" | "mint" | "amber";
  suffix?: string;
};

export function TrendChart({ title, description, values, color, suffix = "" }: TrendChartProps) {
  const maxValue = Math.max(1, ...values);
  const currentValue = values[values.length - 1] ?? 0;
  const peakValue = Math.max(0, ...values);

  return (
    <article className="chart-card">
      <div className="chart-heading">
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
        <strong className={`chart-current chart-current-${color}`}>
          {currentValue.toFixed(suffix === "s" ? 0 : 0)}{suffix}
        </strong>
      </div>
      <div className={`chart-bars chart-bars-${color}`} role="img" aria-label={`${title}: ${currentValue}${suffix} now, peak ${peakValue}${suffix}`}>
        {values.map((value, index) => (
          <span
            className="chart-bar"
            key={`${title}-${index}`}
            style={{ height: `${Math.max(5, (value / maxValue) * 100)}%` }}
          />
        ))}
      </div>
      <div className="chart-axis"><span>30 seconds ago</span><span>Now</span></div>
    </article>
  );
}