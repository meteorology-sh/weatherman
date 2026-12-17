/*
 * Percentages print at one decimal, truncated, the rule `score-season.mjs`
 * uses for `docs/EVALUATION.md`: the tenth shown is one the count actually
 * reached. Rounding would print a tenth the data does not reach, so 232/255
 * would read 91.0% at 90.98%. The epsilon keeps a share that is exact in
 * decimal from falling a tenth on binary error alone.
 */
export const percent = (fraction: number) =>
  `${(Math.floor(fraction * 1000 + 1e-9) / 10).toFixed(1)}%`;

/** A count's share of its denominator, or a dash when nothing was counted. */
export const share = (n: number, d: number) => (d === 0 ? "—" : percent(n / d));
