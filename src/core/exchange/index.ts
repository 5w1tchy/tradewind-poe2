import type { CurrencyPoint, Denominations, ExchangeRates, Liquidity, PricePart, PriceUnit } from './types'

export type {
  CurrencyPoint,
  CurrencyQuote,
  Denominations,
  ExchangeRates,
  Liquidity,
  PricePart,
  PriceUnit,
  UncutQuote,
  UniqueQuote
} from './types'

/**
 * Express an exalted price in all three denominations. A unit whose rate is
 * unset (poe2scout can lack one — launch night logged "1 div = ? ex") comes back
 * null, never 0: callers skip it instead of printing a confident "0 div".
 */
export function toDenominations(exalted: number, rates: ExchangeRates): Denominations {
  const via = (rate: number): number | null =>
    Number.isFinite(rate) && rate > 0 ? exalted / rate : null
  return { exalted, divine: via(rates.divine), chaos: via(rates.chaos) }
}

/**
 * The denomination to lead a price with: divine once it reads as a whole-ish
 * number (at least 1 div), else chaos from 1 chaos, else exalted. A unit with no
 * rate is skipped, so exalted is always the last resort.
 */
export function leadPrice(d: Denominations): PricePart {
  if (d.divine !== null && d.divine >= 1) return { unit: 'divine', amount: d.divine }
  if (d.chaos !== null && d.chaos >= 1) return { unit: 'chaos', amount: d.chaos }
  return { unit: 'exalted', amount: d.exalted }
}

/**
 * Every denomination that has a rate, in ex/div/chaos order, except `skip`
 * (usually the lead unit). A unit with no rate is left out, so nothing renders
 * as "0 div".
 */
export function knownPrices(d: Denominations, skip?: PriceUnit): PricePart[] {
  return (['exalted', 'divine', 'chaos'] as const).flatMap((unit) => {
    const amount = d[unit]
    return unit !== skip && amount !== null ? [{ unit, amount }] : []
  })
}

/**
 * Percent change from the first to the last sample. 0 when there's nothing to
 * compare (fewer than two points, or a non-positive opening price).
 */
export function priceTrend(history: CurrencyPoint[]): number {
  if (history.length < 2) return 0
  const first = history[0].priceExalted
  const last = history[history.length - 1].priceExalted
  if (first <= 0) return 0
  return ((last - first) / first) * 100
}

/**
 * Market depth from the typical (median) quantity across the window — our
 * confidence cue, standing in for the outlier math the live order book needs.
 * Thresholds are deliberately coarse: this only drives a one-word label.
 */
export function liquidityOf(history: CurrencyPoint[]): Liquidity {
  const qtys = history.map((p) => p.quantity).filter((q) => q > 0)
  if (qtys.length === 0) return 'thin'
  qtys.sort((a, b) => a - b)
  const mid = qtys[Math.floor(qtys.length / 2)]
  if (mid >= 200) return 'deep'
  if (mid >= 30) return 'moderate'
  return 'thin'
}

/**
 * Compact human number for a denomination amount: thousands-separated whole
 * numbers at scale, one decimal in the single/double/triple-digit range, two
 * below one. "22,570", "112.0", "0.45".
 */
export function formatAmount(n: number): string {
  if (!Number.isFinite(n)) return '—'
  if (n >= 1000) return Math.round(n).toLocaleString('en-US')
  if (n >= 1) return n.toFixed(1)
  return n.toFixed(2)
}

/** "+21.7%" / "−4.0%" / "0%" — signed, one decimal, real minus glyph. */
export function formatTrend(percent: number): string {
  const r = Math.round(percent * 10) / 10
  if (r === 0) return '0%'
  return `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(1)}%`
}
