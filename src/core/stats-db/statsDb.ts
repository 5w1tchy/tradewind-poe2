import type { ParsedStatLine } from '../parser/types'
import { replaceNumericTokens, stripUnscalable, stripWordRange } from '../parser/statLine'
import { STAT_KINDS, type StatCandidate, type StatKind, type StatsPayload } from './types'

/** Most lines have 1-3 numbers; cap literal-restore variant explosion. */
const MAX_VARIANT_TOKENS = 6

/**
 * Shared normalization for both trade stat texts and clipboard templates:
 * numbers -> '#', strip '+' before '#' (trade texts carry no sign), trim.
 */
export function normalizeStatText(text: string): string {
  return replaceNumericTokens(text, () => '#')
    .replace(/\+#/g, '#')
    .trim()
}

// Word pairs the game renders as opposites of a single signed stat; matching
// across a pair means the query value must be negated.
const ANTONYM_PAIRS: [string, string][] = [
  ['increased', 'reduced'],
  ['more', 'less'],
  ['fewer', 'additional'],
  ['faster', 'slower']
]

function antonymKeys(text: string): string[] {
  const out: string[] = []
  for (const [a, b] of ANTONYM_PAIRS) {
    if (new RegExp(`\\b${a}\\b`).test(text)) out.push(text.replace(new RegExp(`\\b${a}\\b`, 'g'), b))
    else if (new RegExp(`\\b${b}\\b`).test(text)) out.push(text.replace(new RegExp(`\\b${b}\\b`, 'g'), a))
  }
  return out
}

// "Has # Charm Slots" (display, pluralized) vs "Has # Charm Slot" (trade text).
// One variant per candidate word, singularized ("Gems" too, so 3+ letters).
function singularVariants(key: string): string[] {
  const words = key.split(' ')
  const out: string[] = []
  words.forEach((word, i) => {
    if (/^[A-Za-z]{3,}s$/.test(word) && !word.endsWith('ss')) {
      const copy = [...words]
      copy[i] = word.slice(0, -1)
      out.push(copy.join(' '))
    }
  })
  return out
}

/**
 * All match keys for a clipboard line, in priority order:
 *  1. everything templated ("Pierces # targets")
 *  2. variants with subsets of numbers restored as literals
 *     ("Pierces 5 targets" — for stats where a number is fixed text)
 */
function candidateKeys(rawLine: string): string[] {
  const text = stripWordRange(stripUnscalable(rawLine).text)

  const tokens: string[] = []
  replaceNumericTokens(text, ({ text: t }) => {
    tokens.push(t)
    return '#'
  })

  const main = normalizeStatText(text)
  const keys = [main]
  const n = tokens.length
  if (n > 0 && n <= MAX_VARIANT_TOKENS) {
    for (let mask = 1; mask < 1 << n; mask++) {
      const variant = replaceNumericTokens(text, ({ text: t }, i) =>
        mask & (1 << i) ? t : '#'
      )
      keys.push(
        variant
          .replace(/\+#/g, '#')
          .trim()
      )
    }
  }
  keys.push(...singularVariants(main))
  return [...new Set(keys)]
}

/**
 * Keys for a trade stat that keeps a minus as fixed text: Prospero's Coin's
 * "-0.3 seconds to base Energy Shield Recharge delay" is trade2's "-# second to
 * base Energy Shield Recharge delay", where # is the magnitude. The parser
 * reads "-0.3" as one signed value, so put the minus back as text; a hit is
 * flagged `negated` so the query searches 0.3. Empty when no number is negative.
 */
function literalMinusKeys(rawLine: string): string[] {
  const text = stripWordRange(stripUnscalable(rawLine).text)
  let signed = false
  const key = replaceNumericTokens(text, ({ text: t }) => {
    if (!t.startsWith('-')) return '#'
    signed = true
    return '-#'
  })
    .replace(/\+#/g, '#')
    .trim()
  return signed ? [key, ...singularVariants(key)] : []
}

/**
 * Local stats whose trade text carries no "(Local)" label, by stat number (the
 * same under explicit/enchant/rune/…). Unlabeled, the first listed twin won
 * everywhere:
 *  - "#% increased Spirit": 3984865854 is local_spirit_+% (sceptres only — and
 *    the one enchant lists, as the corruption mod is local), 1416406066 the
 *    character's spirit_+%. Prospero's Coin's Spirit found nothing.
 *  - "#% increased Critical Hit Chance": 2375316951 is a weapon's local crit
 *    suffix (the only one `crafted` lists — the essence mod is Martial Weapons
 *    only), 587431675 the global one on helmets, amulets and jewels. A weapon's
 *    crit row searched the global stat and found nothing.
 */
const UNLABELED_LOCAL_STATS = new Set(['3984865854', '2375316951'])

/** The item kind a trade text's trailing qualifier names: "(Jewel)" -> Jewel. */
function kindOf(text: string): StatKind | null {
  const qualifier = text.match(/ \(([A-Za-z ]+)\)$/)?.[1]
  return STAT_KINDS.find((k) => k === qualifier) ?? null
}

export interface MatchOptions {
  /** Stat categories to rank first, in order (e.g. ['rune', 'explicit']). */
  preferCategories?: string[]
  /**
   * Rank "(Local)" stat variants first. GGG indexes a weapon's accuracy or
   * attack speed under the local id, so the same clipboard text needs the
   * local stat on weapons/armour and the global one everywhere else.
   */
  preferLocal?: boolean
  /**
   * The item's kind, for stats trade2 lists once per kind. A candidate scoped to
   * this kind ranks first, an unscoped one next, one scoped to another kind
   * last: Prospero's Coin's "Recover 1% of maximum Mana on Kill" is the plain
   * stat, but its "(Jewel)" twin is listed first and found no coins.
   */
  itemKind?: StatKind | null
}

export class StatsDb {
  private readonly byText = new Map<string, StatCandidate[]>()

  constructor(payload: StatsPayload) {
    for (const group of payload.result) {
      for (const entry of group.entries) {
        const candidate: StatCandidate = {
          id: entry.id,
          category: group.id,
          text: entry.text,
          local:
            / \(Local\)$/.test(entry.text) ||
            UNLABELED_LOCAL_STATS.has(entry.id.split('.stat_')[1] ?? ''),
          kind: kindOf(entry.text),
          negated: false
        }
        this.index(normalizeStatText(entry.text), candidate)
        // Trailing parenthetical qualifiers — "(Local)", "(Global)",
        // "(Tablets)" — don't appear in clipboard text; index an alias
        // without them. Colliding aliases simply join the candidate list.
        const unqualified = entry.text.replace(/ \([A-Za-z ]+\)$/, '')
        if (unqualified !== entry.text) {
          this.index(normalizeStatText(unqualified), candidate)
        }
        // Multi-line stats are also indexed per line so a single clipboard
        // line can still find them.
        if (entry.text.includes('\n')) {
          for (const line of entry.text.split('\n')) {
            this.index(normalizeStatText(line), candidate)
          }
        }
      }
    }
  }

  private index(key: string, candidate: StatCandidate): void {
    if (!key) return
    const existing = this.byText.get(key)
    if (existing) existing.push(candidate)
    else this.byText.set(key, [candidate])
  }

  /**
   * Find trade stat candidates for a parsed mod line. Tries exact template
   * match first, then literal-restore variants, then an increased<->reduced
   * swap, then a minus kept as literal text (candidates from either of those
   * are flagged `negated`).
   */
  match(line: ParsedStatLine, options: MatchOptions = {}): StatCandidate[] {
    const prefer = options.preferCategories ?? ['explicit']

    let found: StatCandidate[] | null = null
    for (const key of candidateKeys(line.raw)) {
      const hit = this.byText.get(key)
      if (hit) {
        found = hit
        break
      }
      for (const swapped of antonymKeys(key)) {
        const swappedHit = this.byText.get(swapped)
        if (swappedHit) {
          found = swappedHit.map((c) => ({ ...c, negated: true }))
          break
        }
      }
      if (found) break
    }
    if (!found) {
      for (const key of literalMinusKeys(line.raw)) {
        const hit = this.byText.get(key)
        if (hit) {
          found = hit.map((c) => ({ ...c, negated: true }))
          break
        }
      }
    }
    found ??= this.elidedPerCount(line.raw)
    found ??= this.impliedChance(line.raw)
    if (!found) return []

    const wantLocal = options.preferLocal ?? false
    const itemKind = options.itemKind ?? null
    const rank = (c: StatCandidate): number => {
      const i = prefer.indexOf(c.category)
      const categoryRank = i === -1 ? prefer.length : i
      const kindRank = c.kind === null ? 1 : c.kind === itemKind ? 0 : 2
      return categoryRank * 6 + kindRank * 2 + (c.local === wantLocal ? 0 : 1)
    }
    return [...found].sort((a, b) => rank(a) - rank(b))
  }

  /**
   * trade2 can list a "per X" stat under its X=1 wording, with no number at all:
   * Prospero's Coin's "+1% to Maximum Lightning Resistance per 3 Green Support
   * Gems Socketed" is trade2's "… per Green Support Gem Socketed". So drop the
   * count after "per" and singularize. Trade has nothing to filter the count
   * on, so a hit is `existenceOnly`: the row searches for the stat, no value.
   */
  private elidedPerCount(rawLine: string): StatCandidate[] | null {
    for (const key of candidateKeys(rawLine)) {
      if (!/\bper # [A-Za-z]/.test(key)) continue
      const elided = key.replace(/\bper # (?=[A-Za-z])/g, 'per ')
      for (const k of [elided, ...singularVariants(elided)]) {
        const hit = this.byText.get(k)
        if (hit) return hit.map((c) => ({ ...c, existenceOnly: true }))
      }
    }
    return null
  }

  /**
   * At 100% the game prints a chance stat as the bare effect: Prospero's Coin's
   * "Intimidate enemies in your Presence on kill" is trade2's "#% chance to
   * Intimidate enemies in your Presence on kill" at 100. Only keys with no '#'
   * left qualify, so the implied 100 is the stat's one value. Tried last: a line
   * that matches as printed never takes this path.
   */
  private impliedChance(rawLine: string): StatCandidate[] | null {
    for (const key of candidateKeys(rawLine)) {
      if (key.includes('#')) continue
      const lowered = key.charAt(0).toLowerCase() + key.slice(1)
      for (const chance of new Set([`#% chance to ${key}`, `#% chance to ${lowered}`])) {
        const hit = this.byText.get(chance)
        if (hit) return hit.map((c) => ({ ...c, implied: 100 }))
      }
    }
    return null
  }
}
