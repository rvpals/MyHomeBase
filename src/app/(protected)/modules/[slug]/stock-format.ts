// Display formatters shared by the Tax Lots screens (one ticker, and several).
// Presentation only: every figure arrives already computed by `@/lib/tax-lots`.

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatDollars(value: number): string {
  return currency.format(value);
}

/** Signed to the cent, with an explicit + so a gain reads as one at a glance. */
export function formatSignedDollars(value: number): string {
  return `${value >= 0 ? "+" : "−"}${currency.format(Math.abs(value))}`;
}

export function formatPercent(value: number, digits = 2): string {
  return `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(digits)}%`;
}

/** A rate stored as a fraction (0.15) shown as a percent (15.00%). */
export function formatRate(value: number): string {
  return formatPercent(value * 100);
}

export function formatShares(value: number): string {
  // Whole shares read better without trailing zeros; fractional ones need them.
  return Number.isInteger(value) ? value.toLocaleString() : value.toFixed(4);
}
