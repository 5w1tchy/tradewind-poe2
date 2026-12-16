import type {
  CurrencyPoint,
  CurrencyQuote,
  ExchangeRates,
  UncutQuote,
  UniqueQuote
} from '../core/exchange'
import { cachedFetchJson, USER_AGENT } from './dataCache'

const REALM = 'poe2'
// poe2scout moved its API off the site's /api path onto its own subdomain
// (late 2026); the old https://poe2scout.com/api/... now serves the SPA's HTML
// shell with a 200. Response shapes are unchanged.
export const SCOUT_API_BASE = `https://api.poe2scout.com/${REALM}`
const API_BASE = SCOUT_API_BASE
// poe2scout is a soft dependency, so it gets a short leash: on 2026-12-16 it
// accepted connections and then never answered, and every search waited on it.
// Past this a request fails and the caller falls back (stale cache, the trade
// book, or no anchor).
const SCOUT_TIMEOUT_MS = 8_000
// poe2scout recomputes its snapshot ~every 6h; revalidate this often (an
// If-Modified-Since 304 keeps it cheap) so prices don't drift far, but don't
// refetch every check.
const SNAPSHOT_FRESH_MS = 30 * 60 * 1000
// Reparsing the 450KB snapshot on every currency check is wasteful — hold the
// built index in memory this long before rebuilding it from the disk cache.
const INDEX_TTL_MS = 5 * 60 * 1000
const HISTORY_TTL_MS = 15 * 60 * 1000

/** Flat /Items row — everything tradeable on the exchange, one aggregate price. */
interface RawItem {
  ItemId: number
  CategoryApiId: string
  Text: string
  Name?: string | null
  Type?: string | null
  ApiId?: string | null
  CurrentPrice: number
  IconUrl?: string | null
}

interface RawPriceLog {
  Price: number
  Time: string
  Quantity: number
}

interface RawCurrencyDetail {
  ApiId: string
  PriceLogs: Array<RawPriceLog | null>
}

interface SnapshotIndex {
  byApiId: Map<string, RawItem>
  /** Uniques keyed by `name|type` (they carry no ApiId) — see uniqueKey. */
  byNameType: Map<string, RawItem>
  /** Uniques bucketed by base `type` — for an *unidentified* unique we know only
   *  the base, so we list every unique that drops on it (#88). See typeKey. */
  byType: Map<string, RawItem[]>
  /** Exalted price by display name (a unique's Name, else the Text) — the
   *  sanity anchor a live estimate is refereed against. */
  anchors: Map<string, number>
  /** Priced lineage support gems: normalized Text → ApiId. See lineageGemId. */
  lineageIds: Map<string, string>
  rates: ExchangeRates
}

/** Per-league disk-cache file name, kept filesystem-safe. */
function snapshotName(league: string): string {
  return `poe2scout-items-${league.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
}

/** Normalize a name/type fragment — case/space-insensitive so a parsed value
 *  matches the snapshot regardless of incidental casing. */
function norm(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Join key for a unique row — case/space-insensitive so a parsed Name+Type
 *  matches the snapshot regardless of incidental casing. */
function uniqueKey(name: string, type: string): string {
  return `${norm(name)}|${norm(type)}`
}

/** Bucket key for a unique's base type — for the by-base candidate list (#88). */
function typeKey(type: string): string {
  return norm(type)
}

/**
 * Currency-exchange prices from poe2scout's periodic snapshot. The flat /Items
 * endpoint returns one aggregate exalted price for every exchange item in a
 * single request (cached to disk with ETag revalidation); per-item price/volume
 * history is fetched lazily for the chart. Strictly optional — every miss or
 * failure degrades to "no quote", leaving the live exchange path as the
 * fallback. The live trade order book is never the source here.
 */
export class ExchangeSnapshotProvider {
  private index = new Map<string, { value: SnapshotIndex; at: number }>()
  private indexPending = new Map<string, Promise<SnapshotIndex>>()
  private history = new Map<string, { value: CurrencyPoint[]; at: number }>()
  private historyPending = new Map<string, Promise<CurrencyPoint[]>>()

  /** The snapshot's own exalted-per-unit divine/chaos rates (0 = missing). */
  async rates(league: string): Promise<ExchangeRates | null> {
    try {
      return (await this.loadIndex(league)).rates
    } catch (err) {
      console.warn('[exchange] snapshot unavailable for rates:', err)
      return null
    }
  }

  /**
   * Aggregate prices by display name, the optional sanity anchor for a live
   * estimate. Strictly optional: empty when the snapshot is unavailable, and
   * the live order book stays the primary source.
   */
  async anchors(league: string): Promise<Map<string, number>> {
    try {
      return (await this.loadIndex(league)).anchors
    } catch (err) {
      console.warn('[exchange] snapshot unavailable for anchors:', err)
      return new Map()
    }
  }

  /**
   * Aggregate quote for an exchange item, keyed by its trade id (which matches
   * GGG's static exchange id and poe2scout's ApiId). null when the snapshot is
   * unavailable or doesn't carry the item.
   */
  async quote(league: string, apiId: string): Promise<CurrencyQuote | null> {
    let snap: SnapshotIndex
    try {
      snap = await this.loadIndex(league)
    } catch (err) {
      console.warn('[exchange] snapshot unavailable:', err)
      return null
    }
    const row = snap.byApiId.get(apiId)
    if (!row || typeof row.CurrentPrice !== 'number' || row.CurrentPrice <= 0) return null
    return {
      apiId,
      text: row.Text,
      category: row.CategoryApiId,
      iconUrl: row.IconUrl ?? null,
      priceExalted: row.CurrentPrice,
      rates: snap.rates
    }
  }

  /**
   * A lineage support gem's exchange id, from this snapshot. GGG's 1.0 static
   * data ships its Lineage Support Gems group empty, so these gems get no id
   * there and would be priced as a cuttable support (the 1-5 ex Uncut ladder on
   * a gem worth divines). poe2scout still lists them under the same ids. Only a
   * gem with a price gets one: the id sends the item to the chart view, and an
   * unpriced one would fall back to the live exchange, which doesn't know it.
   */
  async lineageGemId(league: string, name: string): Promise<string | null> {
    try {
      return (await this.loadIndex(league)).lineageIds.get(norm(name)) ?? null
    } catch (err) {
      console.warn('[exchange] snapshot unavailable for lineage ids:', err)
      return null
    }
  }

  /**
   * Aggregate quote for a Unique item, joined on Name+Type (uniques carry no
   * ApiId). The same snapshot that prices currency also lists every unique, so
   * this is free at check time. null when the snapshot is unavailable or doesn't
   * carry the unique — the renderer simply shows no banner and the live search
   * stays the source of truth (#80).
   */
  async uniqueQuote(league: string, name: string, type: string): Promise<UniqueQuote | null> {
    let snap: SnapshotIndex
    try {
      snap = await this.loadIndex(league)
    } catch (err) {
      console.warn('[exchange] snapshot unavailable:', err)
      return null
    }
    const row = snap.byNameType.get(uniqueKey(name, type))
    if (!row || typeof row.CurrentPrice !== 'number' || row.CurrentPrice <= 0) return null
    return {
      name: row.Name ?? name,
      type: row.Type ?? type,
      priceExalted: row.CurrentPrice,
      iconUrl: row.IconUrl ?? null,
      itemId: row.ItemId,
      rates: snap.rates
    }
  }

  /**
   * Every Unique that drops on a given base `type`, each with its poe2scout
   * aggregate price, sorted price-descending (#88). An *unidentified* unique
   * copies with no name — only its base — so a single quote can't be joined; the
   * realistic shortlist is "which unique on this base is it?", usually a handful.
   * Same soft-dependency posture as uniqueQuote: [] when the snapshot is
   * unavailable or carries no unique on the base, so nothing renders and the live
   * search stays the source of truth.
   */
  async uniqueCandidates(league: string, type: string): Promise<UniqueQuote[]> {
    let snap: SnapshotIndex
    try {
      snap = await this.loadIndex(league)
    } catch (err) {
      console.warn('[exchange] snapshot unavailable:', err)
      return []
    }
    const rows = snap.byType.get(typeKey(type)) ?? []
    return rows
      .filter((row) => typeof row.CurrentPrice === 'number' && row.CurrentPrice > 0)
      .map((row) => ({
        name: row.Name ?? '',
        type: row.Type ?? type,
        priceExalted: row.CurrentPrice,
        iconUrl: row.IconUrl ?? null,
        itemId: row.ItemId,
        rates: snap.rates
      }))
      .sort((a, b) => b.priceExalted - a.priceExalted)
  }

  /**
   * Aggregate prices for the given Uncut Support Gem levels, joined on the
   * `uncut-support-gem-{level}` ApiId in the same snapshot that prices currency
   * (#58). Shown above a cuttable support gem as its "cut it yourself" floor.
   * Levels missing from the snapshot (no listings) are dropped; the result is
   * ascending by level. [] when the snapshot is unavailable — the renderer then
   * shows no banner and the live search stays the source of truth.
   */
  async uncutSupportQuotes(league: string, levels: number[]): Promise<UncutQuote[]> {
    let snap: SnapshotIndex
    try {
      snap = await this.loadIndex(league)
    } catch (err) {
      console.warn('[exchange] snapshot unavailable:', err)
      return []
    }
    const out: UncutQuote[] = []
    for (const level of [...levels].sort((a, b) => a - b)) {
      const apiId = `uncut-support-gem-${level}`
      const row = snap.byApiId.get(apiId)
      if (!row || typeof row.CurrentPrice !== 'number' || row.CurrentPrice <= 0) continue
      out.push({
        level,
        apiId,
        priceExalted: row.CurrentPrice,
        iconUrl: row.IconUrl ?? null,
        rates: snap.rates
      })
    }
    return out
  }

  /** Recent price/volume history (ascending time) for the chart; [] on failure. */
  async getHistory(league: string, apiId: string): Promise<CurrencyPoint[]> {
    const key = `${league}:${apiId}`
    const cached = this.history.get(key)
    if (cached && Date.now() - cached.at < HISTORY_TTL_MS) return cached.value
    const inFlight = this.historyPending.get(key)
    if (inFlight) return inFlight
    const job = this.fetchHistory(league, apiId)
      .then((value) => {
        this.history.set(key, { value, at: Date.now() })
        return value
      })
      .catch((err) => {
        console.warn(`[exchange] history failed for ${apiId}:`, err)
        return cached?.value ?? []
      })
      .finally(() => this.historyPending.delete(key))
    this.historyPending.set(key, job)
    return job
  }

  private async fetchHistory(league: string, apiId: string): Promise<CurrencyPoint[]> {
    const url = `${API_BASE}/Leagues/${encodeURIComponent(league)}/Currencies/${encodeURIComponent(apiId)}`
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(SCOUT_TIMEOUT_MS)
    })
    if (!res.ok) throw new Error(`scout history HTTP ${res.status}`)
    const detail = (await res.json()) as RawCurrencyDetail
    // PriceLogs arrive newest-first with null gaps (the in-progress bucket);
    // drop the gaps and reverse to ascending time for the chart.
    return (detail.PriceLogs ?? [])
      .filter((p): p is RawPriceLog => p != null && typeof p.Price === 'number')
      .map((p) => ({ time: p.Time, priceExalted: p.Price, quantity: p.Quantity ?? 0 }))
      .reverse()
  }

  private loadIndex(league: string): Promise<SnapshotIndex> {
    const entry = this.index.get(league)
    if (entry && Date.now() - entry.at < INDEX_TTL_MS) return Promise.resolve(entry.value)
    const inFlight = this.indexPending.get(league)
    if (inFlight) return inFlight
    const job = this.buildIndex(league)
      .then((value) => {
        this.index.set(league, { value, at: Date.now() })
        return value
      })
      .finally(() => this.indexPending.delete(league))
    this.indexPending.set(league, job)
    // A live fetch failure with a stale in-memory index still serves the stale one.
    return entry ? job.catch(() => entry.value) : job
  }

  private async buildIndex(league: string): Promise<SnapshotIndex> {
    const url = `${API_BASE}/Leagues/${encodeURIComponent(league)}/Items`
    // Stale-while-revalidate: a search waits on this (rates, anchors), so a slow
    // poe2scout must cost staleness, not seconds. Only a first-ever fetch waits.
    const items = await cachedFetchJson<RawItem[]>(snapshotName(league), url, {
      freshMs: SNAPSHOT_FRESH_MS,
      timeoutMs: SCOUT_TIMEOUT_MS,
      staleWhileRevalidate: true
    })
    const byApiId = new Map<string, RawItem>()
    const byNameType = new Map<string, RawItem>()
    const byType = new Map<string, RawItem[]>()
    const anchors = new Map<string, number>()
    const lineageIds = new Map<string, string>()
    for (const item of items) {
      if (typeof item.CurrentPrice === 'number' && item.CurrentPrice > 0) {
        // Uniques carry the clean name in Name; currency/stackables in Text.
        const key = item.Name || item.Text
        if (key && !anchors.has(key)) anchors.set(key, item.CurrentPrice)
        if (item.Text && !anchors.has(item.Text)) anchors.set(item.Text, item.CurrentPrice)
        if (item.CategoryApiId === 'lineagesupportgems' && item.ApiId && item.Text) {
          lineageIds.set(norm(item.Text), item.ApiId)
        }
      }
      if (item.ApiId && !byApiId.has(item.ApiId)) byApiId.set(item.ApiId, item)
      // Uniques have no ApiId but carry Name+Type — index them for #80's banner.
      if (item.Name && item.Type) {
        const key = uniqueKey(item.Name, item.Type)
        if (byNameType.has(key)) continue
        byNameType.set(key, item)
        // …and bucket by base type for the unidentified-unique candidate list (#88).
        const bucket = byType.get(typeKey(item.Type))
        if (bucket) bucket.push(item)
        else byType.set(typeKey(item.Type), [item])
      }
    }
    const priceOf = (id: string): number => byApiId.get(id)?.CurrentPrice ?? 0
    const rates: ExchangeRates = { divine: priceOf('divine'), chaos: priceOf('chaos') }
    console.log(
      `[exchange] snapshot ready for ${league} (${byApiId.size} exchange, ${byNameType.size} uniques, ${lineageIds.size} lineage gems)`
    )
    return { byApiId, byNameType, byType, anchors, lineageIds, rates }
  }
}
