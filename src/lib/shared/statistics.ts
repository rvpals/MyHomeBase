// Small descriptive statistics over plain number arrays: mean, sample standard
// deviation, z-score and least-squares slope.
//
// Every function returns `undefined` rather than NaN or Infinity when the answer
// does not exist (an empty list, a single value, a zero spread). Callers decide
// what "no answer" means for them — a spike detector skips the row, a chart draws
// nothing — instead of a NaN quietly sorting to the top of a ranked list.

/** Arithmetic mean, or undefined for an empty list. */
export function mean(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  let sum = 0;
  for (const value of values) sum += value;
  return sum / values.length;
}

/**
 * Sample standard deviation (n − 1 denominator), or undefined below two values.
 *
 * Sample rather than population: the values are a handful of past months
 * standing in for "how this usually varies", which is exactly the estimate the
 * n − 1 correction exists for. With one value there is no spread to estimate.
 */
export function sampleStandardDeviation(values: readonly number[]): number | undefined {
  if (values.length < 2) return undefined;
  const average = mean(values) as number;
  let squaredDeviations = 0;
  for (const value of values) squaredDeviations += (value - average) ** 2;
  return Math.sqrt(squaredDeviations / (values.length - 1));
}

/**
 * How many standard deviations `value` sits from `average`.
 *
 * Undefined when the spread is zero or unknown: a perfectly flat history makes
 * any departure "infinitely" unusual, which is a division by zero rather than a
 * finding.
 */
export function zScore(
  value: number,
  average: number | undefined,
  standardDeviation: number | undefined,
): number | undefined {
  if (average === undefined || standardDeviation === undefined) return undefined;
  if (standardDeviation === 0) return undefined;
  return (value - average) / standardDeviation;
}

/**
 * Least-squares slope of `values` against their index (0, 1, 2, …) — the change
 * per step of the best-fit straight line. Undefined below two values.
 *
 * Index rather than a supplied x because every caller here has evenly spaced
 * points (one per calendar month), so the slope reads directly as "per month".
 */
export function linearRegressionSlope(values: readonly number[]): number | undefined {
  const count = values.length;
  if (count < 2) return undefined;

  const meanIndex = (count - 1) / 2;
  const meanValue = mean(values) as number;

  let covariance = 0;
  let indexVariance = 0;
  for (let index = 0; index < count; index++) {
    covariance += (index - meanIndex) * (values[index] - meanValue);
    indexVariance += (index - meanIndex) ** 2;
  }
  return covariance / indexVariance;
}
