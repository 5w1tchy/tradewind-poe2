/**
 * Currency-exchange pricing types. Unlike rolled gear, currency-exchange items
 * (everything the in-game Currency Exchange / Ange trades — currency,
 * fragments, runes, essences, lineage gems, …) carry a single aggregate price
 * per item, sourced from poe2scout's periodic snapshot rather than a live order
 * book. One number plus a short price/volume history is the whole story.
 */

/** Exalted-per-unit for the two non-base display denominations. */
export interface ExchangeRates {
  /** Exalted per divine. */
  divine: number
  /** Exalted per chaos. */
  chaos: number
}

/** One historical price+volume sample for a currency-exchange item. */
export interface CurrencyPoint {
  /** ISO timestamp of the snapshot. */
  time: string
  /** Aggregate price at that time, in exalted. */
  priceExalted: number
  /** Units listed/traded in the window — a liquidity/confidence signal. */
  quantity: number
}

/**
 * A priced currency-exchange item, resolved from the poe2scout snapshot and
 * attached to the item payload. The chart history is fetched separately (see
 * getCurrencyHistory) so the popup can show the price the instant it opens.
 */
export interface CurrencyQuote {
  /** poe2scout/GGG trade id ("rakiatas-flow"); the join + history key. */
  apiId: string
  /** Display name ("Rakiata's Flow"). */
  text: string
  /** poe2scout category bucket ("lineagesupportgems", "currency", …). */
  category: string
  /** Item art URL (GGG CDN), or null. */
  iconUrl: string | null
  /** Current aggregate price, in exalted. */
  priceExalted: number
  /** Conversion rates to derive divine/chaos, in exalted per unit. */
  rates: ExchangeRates
}

/**
 * Aggregate price for a Unique item, resolved from the same poe2scout snapshot
 * as currency (the flat /Items endpoint also carries every unique) and shown as
 * an instant ballpark banner above the live search. Unlike currency, a unique
 * still prices live per-roll — this is a rough anchor, not the order book — so
 * the join is by Name+Type (uniques carry no ApiId) and there's no chart here.
 */
export interface UniqueQuote {
  /** Unique item name ("Bluetongue") — half the join key. */
  name: string
  /** Base type ("Shortsword") — the other half. */
  type: string
  /** Current aggregate price, in exalted. */
  priceExalted: number
  /** Item art URL (GGG CDN), or null. */
  iconUrl: string | null
  /** poe2scout numeric item id, for the optional history follow-up (#80). */
  itemId: number
  /** Conversion rates to derive divine/chaos, in exalted per unit. */
  rates: ExchangeRates
}

/**
 * Aggregate price of one Uncut Support Gem level, from the same poe2scout
 * snapshot as currency (the `uncutgems` category, ApiId `uncut-support-gem-{N}`).
 * Shown above a *cuttable* support gem's view (issue #58): the realistic way to
 * obtain one is to buy an uncut and engrave it, so the uncut floor is the
 * relevant reference. A list of these (one per available level) renders as a
 * compact banner; the cheapest is highlighted since any uncut ≥ the required
 * tier can cut the gem.
 */
export interface UncutQuote {
  /** Uncut Support Gem level (1–5). */
  level: number
  /** poe2scout ApiId ("uncut-support-gem-3"). */
  apiId: string
  /** Current aggregate price, in exalted. */
  priceExalted: number
  /** Item art URL (GGG CDN), or null. */
  iconUrl: string | null
  /** Conversion rates to derive divine/chaos, in exalted per unit. */
  rates: ExchangeRates
}

/**
 * A price expressed in all three display denominations. Exalted is the base
 * and always known; divine/chaos are null when the snapshot has no rate for
 * them, so a renderer must skip that unit rather than show "0".
 */
export interface Denominations {
  exalted: number
  divine: number | null
  chaos: number | null
}

export type PriceUnit = keyof Denominations

/** One displayable amount in one unit (see leadPrice / knownPrices). */
export interface PricePart {
  unit: PriceUnit
  amount: number
}

/** Market depth bucket derived from the history's quantities. */
export type Liquidity = 'deep' | 'moderate' | 'thin'
