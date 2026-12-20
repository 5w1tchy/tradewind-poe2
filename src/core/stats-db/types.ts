/** Raw shape of GET /api/trade2/data/stats */
export interface StatsPayload {
  result: StatGroup[]
}

export interface StatGroup {
  /** Category: explicit, implicit, pseudo, rune, enchant, desecrated, fractured, crafted, sanctum, skill */
  id: string
  label?: string
  entries: TradeStatEntry[]
}

export interface TradeStatEntry {
  /** Trade filter id, e.g. "explicit.stat_3299347043" */
  id: string
  /** Display text with '#' placeholders, e.g. "# to maximum Life" */
  text: string
  type: string
}

/**
 * Item kinds trade2 names in a trailing qualifier when it lists one stat text
 * once per kind: "Recover #% of maximum Mana on Kill" beside its "(Jewel)" twin,
 * "#% increased Duration (Charm)" beside "(Flask)".
 */
export const STAT_KINDS = ['Jewel', 'Charm', 'Flask', 'Tablets', 'Weapons', 'Armour', 'Jewellery'] as const
export type StatKind = (typeof STAT_KINDS)[number]

/** A possible trade stat for a parsed mod line, ordered by context preference. */
export interface StatCandidate {
  id: string
  /** Stat group the candidate came from (explicit, rune, desecrated, ...) */
  category: string
  text: string
  /** Trade text carried a "(Local)" qualifier — the weapon/armour-scoped stat. */
  local: boolean
  /** The item kind a trailing qualifier scopes the trade text to ("(Jewel)",
   *  "(Charm)", …), or null for an unscoped stat. */
  kind: StatKind | null
  /**
   * Matched via an increased<->reduced swap or a literal "-#" in the trade
   * text — roll values must be negated in queries.
   */
  negated: boolean
  /** The line prints no number for this stat because it sits at this value: a
   *  100% chance stat copies as the bare effect ("Inflict Bleeding on Hit"). */
  implied?: number
  /**
   * Matched by dropping a "per X" count the trade text doesn't carry: every
   * number on the line is fixed text to trade, so the row filters on the stat
   * being present, with no value.
   */
  existenceOnly?: true
}
