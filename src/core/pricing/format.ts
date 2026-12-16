import type { PriceEstimate } from './types'

function round(value: number): string {
  const rounded = value >= 10 ? Math.round(value) : Math.round(value * 10) / 10
  return String(rounded)
}

interface DisplayUnit {
  label: 'div' | 'chaos' | 'ex'
  /** Exalted per one of this unit. */
  rate: number
}

/**
 * The unit a price reads in: divine from one divine up, chaos from one chaos up,
 * else exalted. On 1.0 prices (1 chaos ≈ 7 ex) that keeps only sub-chaos prices
 * in exalted. A unit without a known rate is skipped.
 */
function unitFor(exalted: number, divineRate: number | null, chaosRate: number | null): DisplayUnit {
  if (divineRate !== null && divineRate > 0 && exalted >= divineRate) return { label: 'div', rate: divineRate }
  if (chaosRate !== null && chaosRate > 0 && exalted >= chaosRate) return { label: 'chaos', rate: chaosRate }
  return { label: 'ex', rate: 1 }
}

/** "3.5 ex" below one chaos, "14 chaos" below one divine, "2.1 div" from there. */
export function formatExalted(
  exalted: number,
  divineRate: number | null,
  chaosRate: number | null = null
): string {
  const unit = unitFor(exalted, divineRate, chaosRate)
  return `${round(exalted / unit.rate)} ${unit.label}`
}

/** "5–8 chaos", "1.2–1.5 div" — collapses to one number when the range does. */
export function formatEstimateRange(estimate: PriceEstimate): string {
  const { lowExalted, highExalted, divineRate, chaosRate } = estimate
  // Same unit for both ends: the high end picks it.
  const unit = unitFor(highExalted, divineRate, chaosRate)
  const high = round(highExalted / unit.rate)
  const low = round(lowExalted / unit.rate)
  return low === high ? `${high} ${unit.label}` : `${low}–${high} ${unit.label}`
}
