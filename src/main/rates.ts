import type { ExchangeRates } from '../core/exchange'
import { estimatePrice, type RateTable } from '../core/pricing'
import type { TradeApiClient } from './tradeApi'

const TTL_MS = 30 * 60 * 1000

/** Currencies worth a bulk-exchange lookup; everything else stays unpriceable. */
const RATE_CURRENCIES = ['divine', 'chaos'] as const

/**
 * Exalted rates per league. poe2scout's aggregate (the in-game Currency
 * Exchange) comes first; the trade site's bulk-exchange book is only a fallback
 * for a rate poe2scout lacks. That book is thin and troll-ridden: the live chaos
 * book on 2026-12-15 was 21 asks, 10 of them at 200-100,000 ex for one chaos
 * (poe2scout: 6.7 ex), and the estimate read 1 chaos = 5000 ex. Serves stale
 * values immediately and refreshes in the background past the TTL, so a price
 * check never waits on a rate older than one request cycle.
 */
export class RatesProvider {
  private cache = new Map<string, { rates: RateTable; fetchedAt: number }>()
  private pending = new Map<string, Promise<RateTable>>()

  constructor(
    private client: TradeApiClient,
    /** poe2scout's exalted-per-unit rates; null, or a 0 rate, when it lacks one. */
    private scoutRates: (league: string) => Promise<ExchangeRates | null>
  ) {}

  async get(league: string): Promise<RateTable> {
    const entry = this.cache.get(league)
    if (entry) {
      if (Date.now() - entry.fetchedAt > TTL_MS) {
        this.refresh(league).catch((err) => console.warn('[rates] refresh failed:', err))
      }
      return entry.rates
    }
    try {
      return await this.refresh(league)
    } catch (err) {
      console.warn('[rates] fetch failed — estimating from exalted listings only:', err)
      return { exalted: 1 }
    }
  }

  private refresh(league: string): Promise<RateTable> {
    const inFlight = this.pending.get(league)
    if (inFlight) return inFlight
    const job = this.fetchRates(league).finally(() => this.pending.delete(league))
    this.pending.set(league, job)
    return job
  }

  private async fetchRates(league: string): Promise<RateTable> {
    const rates: RateTable = { exalted: 1 }
    const scout = await this.scoutRates(league).catch(() => null)
    const source: string[] = []
    for (const id of RATE_CURRENCIES) {
      const scoutRate = scout?.[id] ?? 0
      if (scoutRate > 0) {
        rates[id] = scoutRate
        source.push(`${id} poe2scout`)
        continue
      }
      source.push(`${id} trade book`)
      try {
        const outcome = await this.client.exchange(league, id)
        // Same lowball-trimmed median as item estimates — the median of the
        // few cheapest asks gets poisoned by 1-2 ex bait on thin books
        // (live chaos book 2026-06-12: bait 1,2 ex in front of 10-15 real).
        const prices = outcome.listings
          .map((l) => l.price)
          .filter((p): p is NonNullable<typeof p> => p !== null)
        const est = estimatePrice(prices, { exalted: 1 }, outcome.total)
        if (est) rates[id] = est.highExalted
      } catch (err) {
        console.warn(`[rates] ${id} rate unavailable:`, err)
      }
    }
    this.cache.set(league, { rates, fetchedAt: Date.now() })
    const fmt = (n: number | undefined): string => (n === undefined ? '?' : String(Math.round(n * 100) / 100))
    console.log(
      `[rates] ${league}: 1 div = ${fmt(rates['divine'])} ex, 1 chaos = ${fmt(rates['chaos'])} ex (${source.join(', ')})`
    )
    return rates
  }
}
