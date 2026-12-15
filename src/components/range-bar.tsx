// Where a value sits between a low and a high — the day's range, the 52-week
// range. A thin track with a tick at the value and the two ends printed under it.
//
// Pure presentation: the caller formats the end labels (cents, percent, whatever
// the unit is) and passes the raw numbers only for the tick's position.

export interface RangeBarProps {
  /** The bottom of the range, in the same unit as `value` and `high`. */
  low: number;
  /** The top of the range. */
  high: number;
  /** Where the tick goes. Clamped into the range, so a print outside it pins to an end. */
  value: number;
  /** Text under the left end, already formatted, e.g. "$427.95". */
  lowLabel: string;
  /** Text under the right end. */
  highLabel: string;
  /**
   * Read in place of the drawing by a screen reader, e.g.
   * "Day range $427.95 to $443.05, now $428.19". The bar itself is decorative.
   */
  label: string;
  /** Caller-supplied classes, merged last so they win. */
  className?: string;
}

export function RangeBar({ low, high, value, lowLabel, highLabel, label, className = "" }: RangeBarProps) {
  // A collapsed or inverted range (one print all day, or bad data) has no
  // meaningful position: centre the tick rather than divide by zero.
  const span = high - low;
  const fraction = span > 0 ? Math.min(1, Math.max(0, (value - low) / span)) : 0.5;

  return (
    <div role="img" aria-label={label} className={className}>
      <div className="relative mt-2 h-1 rounded-full bg-line">
        <span
          aria-hidden="true"
          className="absolute -top-1 h-3 w-0.5 -translate-x-1/2 rounded-full bg-ink"
          style={{ left: `${fraction * 100}%` }}
        />
      </div>
      <div aria-hidden="true" className="mt-1 flex justify-between gap-2 font-mono text-xs text-muted">
        <span>{lowLabel}</span>
        <span>{highLabel}</span>
      </div>
    </div>
  );
}
