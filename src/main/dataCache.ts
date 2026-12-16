import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const USER_AGENT = 'tradewind/0.0.1 (contact: nishnianidze.n@yahoo.com)'

/**
 * Default: don't re-validate against GGG more often than this. Kept short so a
 * patch/league launch reaches users on their next app start instead of up to
 * half a day later — revalidation is a conditional GET (304, no body), so a
 * short window costs next to nothing.
 */
const DEFAULT_FRESH_MS = 60 * 60 * 1000

/**
 * Cap on one fetch, body included. Node's fetch has no overall timeout: an
 * open connection that never answers waits 5 min for headers. poe2scout did
 * exactly that on 2026-12-16 (connected, then silence), and every search
 * waiting on it sat on "searching…". On timeout we fall back to the stale cache.
 */
const DEFAULT_TIMEOUT_MS = 20_000

interface CacheMeta {
  etag: string | null
  /** Last-Modified of the cached body — GGG's data endpoints send this, not an ETag. */
  lastModified?: string | null
  fetchedAt: number
}

export interface CachedFetchOptions {
  /** The no-network window — price snapshots want it shorter than the default. */
  freshMs?: number
  /** Cap on the request, body included. */
  timeoutMs?: number
  /**
   * Past `freshMs`, answer from the disk cache at once and revalidate in the
   * background, instead of waiting on the network. For a soft dependency that
   * sits on a hot path: a slow or hung server then costs nothing but staleness.
   * Only a first-ever fetch (no disk cache) waits.
   */
  staleWhileRevalidate?: boolean
}

/** Parse a cached body, or null when the file is missing/corrupt. */
function readCached<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch {
    return null
  }
}

/** Background revalidations in flight, by cache name — at most one each. */
const revalidating = new Map<string, Promise<void>>()

/**
 * Fetch a GGG data endpoint with disk cache + conditional revalidation.
 * Resolution order:
 *  1. disk cache younger than `freshMs` — no network at all
 *  2. with `staleWhileRevalidate`, any disk cache — the network runs behind it
 *  3. conditional GET (If-None-Match / If-Modified-Since) — 304 keeps cache,
 *     200 refreshes it
 *  4. network failed — stale cache if present, else the bundled snapshot
 *
 * This is what makes new GGG mods work day-one without an app update.
 *
 * A 200 whose body isn't JSON (an HTML maintenance/error page, a moved API
 * serving its website) is treated as a failure and never written over a good
 * cache.
 */
export async function cachedFetchJson<T>(
  name: string,
  url: string,
  options: CachedFetchOptions = {}
): Promise<T> {
  const {
    freshMs = DEFAULT_FRESH_MS,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    staleWhileRevalidate = false
  } = options
  const dir = join(app.getPath('userData'), 'cache')
  mkdirSync(dir, { recursive: true })
  const dataFile = join(dir, `${name}.json`)
  const metaFile = join(dir, `${name}.meta.json`)

  let meta: CacheMeta | null = null
  if (existsSync(dataFile) && existsSync(metaFile)) {
    meta = readCached<CacheMeta>(metaFile)
  }

  if (meta && Date.now() - meta.fetchedAt < freshMs) {
    const cached = readCached<T>(dataFile)
    if (cached !== null) return cached
    meta = null // corrupt body: fall through to an unconditional refetch
  }

  const refresh = (): Promise<T> =>
    fetchAndStore<T>(name, url, dataFile, metaFile, meta, timeoutMs)

  if (staleWhileRevalidate && meta) {
    const cached = readCached<T>(dataFile)
    if (cached !== null) {
      if (!revalidating.has(name)) {
        const job = refresh().then(
          () => undefined,
          (err) => console.warn(`[data] ${name}: background refresh failed, keeping cache:`, err)
        )
        revalidating.set(name, job.finally(() => revalidating.delete(name)))
      }
      return cached
    }
  }

  try {
    return await refresh()
  } catch (err) {
    const stale = existsSync(dataFile) ? readCached<T>(dataFile) : null
    if (stale !== null) {
      console.warn(`[data] ${name}: network failed, using stale cache:`, err)
      return stale
    }
    const bundled = join(app.getAppPath(), 'data/trade-api-cache', `${name}.json`)
    if (existsSync(bundled)) {
      console.warn(`[data] ${name}: network failed, using bundled snapshot:`, err)
      return JSON.parse(readFileSync(bundled, 'utf8')) as T
    }
    throw err
  }
}

/** One conditional GET; writes the body + meta to disk on a fresh 200. */
async function fetchAndStore<T>(
  name: string,
  url: string,
  dataFile: string,
  metaFile: string,
  meta: CacheMeta | null,
  timeoutMs: number
): Promise<T> {
  const headers: Record<string, string> = { 'User-Agent': USER_AGENT }
  if (meta?.etag) headers['If-None-Match'] = meta.etag
  if (meta?.lastModified) headers['If-Modified-Since'] = meta.lastModified

  // The signal also bounds the body read below.
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) })

  if (res.status === 304 && meta) {
    const cached = readCached<T>(dataFile)
    if (cached !== null) {
      writeFileSync(metaFile, JSON.stringify({ ...meta, fetchedAt: Date.now() }))
      return cached
    }
    throw new Error(`${url} -> 304 but the cached body is unreadable`)
  }
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`)

  const text = await res.text()
  // Parse before touching the disk so a non-JSON 200 can't poison the cache.
  const parsed = JSON.parse(text) as T
  writeFileSync(dataFile, text)
  writeFileSync(
    metaFile,
    JSON.stringify({
      etag: res.headers.get('etag'),
      lastModified: res.headers.get('last-modified'),
      fetchedAt: Date.now()
    } satisfies CacheMeta)
  )
  console.log(`[data] refreshed ${name} from ${url}`)
  return parsed
}
