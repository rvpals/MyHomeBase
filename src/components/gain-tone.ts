// The text colour for a signed money or percent move: green up, red down.
//
// Literal Tailwind colours, not theme tokens, on purpose: `design.md` keeps
// semantic gain/loss red and green fixed on every theme.
//
// The screens disagree about exactly zero, and each keeps its answer:
//   "muted" -- flat reads as no move (tax lots, the glance, indexes, currencies)
//   "gain"  -- zero counts with the gains (dashboard, biggest changes, favorites, playback)
//   "ink"   -- flat is plain body text (the simulation)

export type GainToneZero = "muted" | "gain" | "ink";

const ZERO_CLASS: Record<GainToneZero, string> = {
  muted: "text-muted",
  gain: "text-emerald-400",
  ink: "text-ink",
};

/** `text-emerald-400` above zero, `text-red-400` below, and `zero`'s class at zero. */
export function gainToneClass(value: number, options: { zero?: GainToneZero } = {}): string {
  if (value > 0) return "text-emerald-400";
  if (value < 0) return "text-red-400";
  return ZERO_CLASS[options.zero ?? "muted"];
}
