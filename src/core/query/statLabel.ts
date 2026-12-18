/**
 * How a stat row's text is shown. A row's `label` is the raw clipboard line,
 * which is right for searching and keys but reads badly in a one-line row:
 *  - a Time-Lost jewel line spends ~42 characters on "Small Passive Skills in
 *    Radius also grant" before the stat it grants, so the row's ellipsis cuts
 *    off the only part that differs between mods. The scope moves to a chip.
 *  - the advanced copy's " — Unscalable Value" marker (a value that effects
 *    scaling mod magnitudes don't touch) means nothing for pricing.
 */
export interface StatLabelParts {
  /** Which passives in the jewel's radius get the bonus, or null for an ordinary mod. */
  scope: 'Small' | 'Notable' | null
  /** The line without the radius preamble or the Unscalable marker. */
  text: string
}

// Every radius line in the trade2 stats uses one of these two preambles.
const RADIUS_PREAMBLE = /^(Small|Notable) Passive Skills in Radius also grant (.+)$/
const UNSCALABLE = / — Unscalable Value$/

export function statLabelParts(label: string): StatLabelParts {
  const text = label.replace(UNSCALABLE, '')
  const radius = text.match(RADIUS_PREAMBLE)
  if (radius) return { scope: radius[1] as 'Small' | 'Notable', text: radius[2] }
  return { scope: null, text }
}
