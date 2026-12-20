import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { parseItem } from '../parser/parse'
import { parseStatLine } from '../parser/statLine'
import type { ParsedItem, ParsedMod, ParsedStatLine } from '../parser/types'
import { StatsDb } from './statsDb'
import type { StatsPayload } from './types'

const root = join(__dirname, '../../..')
const fixturesDir = join(root, 'fixtures/items')

let db: StatsDb

beforeAll(() => {
  const payload = JSON.parse(
    readFileSync(join(root, 'data/trade-api-cache/stats.json'), 'utf8')
  ) as StatsPayload
  db = new StatsDb(payload)
})

function preferFor(mod: ParsedMod): string[] {
  if (mod.generation === 'implicit') return ['implicit', 'explicit']
  if (mod.desecrated) return ['desecrated', 'explicit']
  if (mod.crafted) return ['crafted', 'explicit']
  if (mod.generation === 'enhancement') return ['enchant', 'sanctum', 'explicit', 'skill']
  return ['explicit']
}

interface LineCase {
  context: string
  prefer: string[]
  line: ParsedStatLine
}

function matchableLines(item: ParsedItem): LineCase[] {
  const cases: LineCase[] = []
  for (const mod of [...item.implicits, ...item.explicits, ...item.enhancements]) {
    for (const line of mod.lines) {
      cases.push({ context: mod.generation, prefer: preferFor(mod), line })
    }
  }
  for (const line of item.runeMods) {
    cases.push({ context: 'rune', prefer: ['rune', 'enchant', 'explicit'], line })
  }
  for (const line of item.enchantMods) {
    cases.push({ context: 'enchant', prefer: ['enchant', 'explicit'], line })
  }
  return cases
}

/**
 * Pre-1.0 fixture wordings that 1.0 reworded. The game prints every item in
 * the current wording, so these captures are stale, not misses — recapture the
 * item into fixtures/inbox.txt to drop an entry.
 */
const REWORDED_IN_1_0 = [
  /% increased Charges$/ // a charm's "#% increased maximum Charges" (same stat id)
]

describe('matcher coverage over all fixtures', () => {
  it('matches the vast majority of mod lines to trade stat ids', () => {
    const unmatched: string[] = []
    let total = 0

    for (const file of readdirSync(fixturesDir).filter((f) => f.endsWith('.txt'))) {
      const item = parseItem(readFileSync(join(fixturesDir, file), 'utf8'))
      for (const { context, prefer, line } of matchableLines(item)) {
        if (REWORDED_IN_1_0.some((re) => re.test(line.raw))) continue
        total++
        const candidates = db.match(line, { preferCategories: prefer })
        if (candidates.length === 0) {
          unmatched.push(`${file} | ${context} | ${line.raw}`)
        }
      }
    }

    if (unmatched.length > 0) {
      console.log(`\nUNMATCHED ${unmatched.length}/${total}:\n` + unmatched.join('\n'))
    }
    expect(total).toBeGreaterThan(80)
    expect(unmatched).toEqual([])
  })
})

describe('targeted matches', () => {
  const match = (raw: string, prefer?: string[]) =>
    db.match(parseStatLine(raw), { preferCategories: prefer })

  it('a word-range option roll matches its bare trade stat (Mageblood Legacy)', () => {
    // The advanced copy glues the option range to the rolled Legacy; trade2
    // lists each Legacy as its own value-less option id.
    const candidates = match('Legacy of Gold(Amethyst-Topaz) — Unscalable Value')
    expect(candidates[0].id).toBe('explicit.stat_264262054|5')
    expect(parseStatLine('Legacy of Gold(Amethyst-Topaz) — Unscalable Value')).toMatchObject({
      template: 'Legacy of Gold',
      values: [],
      unscalable: true
    })
  })

  it.each(['Legacy of Silver(...) — Unscalable Value', 'Legacy of Silver(…) — Unscalable Value'])(
    'a 1.0 elided option range matches its bare trade stat: %s',
    (line) => {
      // Since 1.0 the game copies the option range as "(...)" instead of words.
      expect(match(line)[0].id).toBe('explicit.stat_264262054|11')
      expect(parseStatLine(line)).toMatchObject({ template: 'Legacy of Silver', values: [], unscalable: true })
    }
  )

  it('a chance stat printed bare at 100% matches its "#% chance to" stat', () => {
    // The game drops "100% chance to": "Inflict Bleeding on Hit" is trade2's
    // "#% chance to inflict Bleeding on Hit" at 100.
    expect(match('Inflict Bleeding on Hit')[0]).toMatchObject({
      id: 'explicit.stat_1519615863',
      implied: 100
    })
    // A line that matches as printed never gets an implied value.
    expect(match('15% chance to inflict Bleeding on Hit')[0].implied).toBeUndefined()
  })

  it('"#% increased Spirit" is local on a sceptre, global everywhere else', () => {
    // trade2 lists two explicit "#% increased Spirit" stats and labels neither
    // "(Local)": 3984865854 is local_spirit_+% (only sceptres roll it — it's
    // the one enchant lists, as the corruption mod is local), 1416406066 is
    // the character's spirit_+%. Prospero's Coin rolls the global one; picking
    // the first listed found no coins.
    const line = parseStatLine('13% increased Spirit')
    expect(db.match(line)[0].id).toBe('explicit.stat_1416406066')
    expect(db.match(line, { preferLocal: true })[0].id).toBe('explicit.stat_3984865854')
  })

  it('"#% increased Critical Hit Chance" is local on a weapon, global everywhere else', () => {
    // The same unlabeled pair: 2375316951 is the weapon's local crit suffix
    // (the only one `crafted` lists — the essence mod is Martial Weapons only),
    // 587431675 the global one on helmets, amulets and jewels. A dagger's crit
    // row searched the global stat and found no listings.
    const line = parseStatLine('61% increased Critical Hit Chance')
    expect(db.match(line)[0].id).toBe('explicit.stat_587431675')
    expect(db.match(line, { preferLocal: true })[0].id).toBe('explicit.stat_2375316951')
    const fractured = db.match(line, { preferCategories: ['fractured', 'explicit'], preferLocal: true })
    expect(fractured[0].id).toBe('fractured.stat_2375316951')
  })

  it('a stat trade2 lists once per item kind ranks the item\'s own kind first', () => {
    // "Recover #% of maximum Mana on Kill" and its "(Jewel)" twin: the jewel
    // one is listed first, so unranked it won on Prospero's Coin and found none.
    const mana = parseStatLine('Recover 1% of maximum Mana on Kill')
    expect(db.match(mana)[0].id).toBe('explicit.stat_1030153674')
    expect(db.match(mana, { itemKind: 'Jewellery' })[0].id).toBe('explicit.stat_1030153674')
    expect(db.match(mana, { itemKind: 'Jewel' })[0].id).toBe('explicit.stat_1604736568')
    // No unscoped twin: a charm and a flask each take their own.
    const duration = parseStatLine('20% increased Duration')
    expect(db.match(duration, { itemKind: 'Charm' })[0].id).toBe('explicit.stat_2541588185')
    expect(db.match(duration, { itemKind: 'Flask' })[0].id).toBe('explicit.stat_1256719186')
  })

  it("Prospero's Coin: Intimidate on kill at 100% (stat added in 1.0)", () => {
    const coinDb = new StatsDb({
      result: [
        {
          id: 'explicit',
          entries: [
            {
              id: 'explicit.stat_3645995347',
              text: '#% chance to Intimidate enemies in your Presence on kill',
              type: 'explicit'
            }
          ]
        }
      ]
    })
    expect(coinDb.match(parseStatLine('Intimidate enemies in your Presence on kill'))[0]).toMatchObject({
      id: 'explicit.stat_3645995347',
      implied: 100
    })
  })

  it("Prospero's Coin: a minus kept as trade text matches a negative roll, negated", () => {
    // trade2 lists "-# second to base Energy Shield Recharge delay" (# is the
    // magnitude); the game prints "-0.3 seconds", plural.
    const coinDb = new StatsDb({
      result: [
        {
          id: 'explicit',
          entries: [
            {
              id: 'explicit.stat_4231559485',
              text: '-# second to base Energy Shield Recharge delay',
              type: 'explicit'
            }
          ]
        }
      ]
    })
    expect(coinDb.match(parseStatLine('-0.3 seconds to base Energy Shield Recharge delay'))[0]).toMatchObject({
      id: 'explicit.stat_4231559485',
      negated: true
    })
    // A positive roll has no minus to restore, so it can't take this path.
    expect(coinDb.match(parseStatLine('0.3 seconds to base Energy Shield Recharge delay'))).toEqual([])
  })

  it("Prospero's Coin: a \"per 3 … Gems\" line matches trade's count-less \"per … Gem\", existence-only", () => {
    // The game stat is maximum_lightning_resistance_+1_per_X_corresponding_support
    // (X = 3 on the coin); trade2 words it as X=1, with no number.
    const coinDb = new StatsDb({
      result: [
        {
          id: 'explicit',
          entries: [
            {
              id: 'explicit.stat_4155166839',
              text: '+1% to Maximum Lightning Resistance per Green Support Gem Socketed',
              type: 'explicit'
            }
          ]
        }
      ]
    })
    const line = '+1% to Maximum Lightning Resistance per 3 Green Support Gems Socketed'
    expect(coinDb.match(parseStatLine(line))[0]).toMatchObject({
      id: 'explicit.stat_4155166839',
      existenceOnly: true
    })
    // A line that matches as printed never takes this path.
    expect(
      coinDb.match(parseStatLine('+1% to Maximum Lightning Resistance per Green Support Gem Socketed'))[0]
        .existenceOnly
    ).toBeUndefined()
  })

  it('maximum life maps to the known stat hash', () => {
    const candidates = match('+102(100-119) to maximum Life')
    expect(candidates[0].id).toBe('explicit.stat_3299347043')
    expect(candidates[0].negated).toBe(false)
  })

  it('desecrated context prefers the desecrated twin of the same stat', () => {
    const candidates = match('+74 to maximum Life', ['desecrated', 'explicit'])
    expect(candidates[0].id).toBe('desecrated.stat_3299347043')
    expect(candidates.some((c) => c.id === 'explicit.stat_3299347043')).toBe(true)
  })

  it('resistance with a zero-crossing range matches (Ventor\'s Gamble)', () => {
    const candidates = match('+10(-40-+40)% to Fire Resistance', ['explicit'])
    expect(candidates[0]?.text).toMatch(/Fire Resistance/)
    expect(candidates[0].category).toBe('explicit')
  })

  it('resistance line with + sign matches signless trade text', () => {
    const candidates = match('+45(41-45)% to Lightning Resistance')
    expect(candidates.length).toBeGreaterThan(0)
    expect(candidates[0].category).toBe('explicit')
  })

  it('hybrid second line (accuracy) matches independently', () => {
    const candidates = match('+117(98-123) to Accuracy Rating')
    expect(candidates.length).toBeGreaterThan(0)
  })

  it('no-number line matches exactly', () => {
    const candidates = match('Loads an additional bolt', ['implicit', 'explicit'])
    expect(candidates.length).toBeGreaterThan(0)
  })

  it('pluralized display text matches singular trade text', () => {
    const candidates = match('Has 3(1-3) Charm Slots', ['implicit', 'explicit'])
    expect(candidates[0].id).toBe('implicit.stat_1416292992')
  })

  it('fewer/additional antonym pair matches with negation', () => {
    const candidates = match('Require 4(4-2) fewer enemies to be Surrounded')
    expect(candidates[0].id).toBe('explicit.stat_2267564181')
    expect(candidates[0].negated).toBe(true)
  })

  it('parenthetical-qualified trade stats match via alias', () => {
    const candidates = match('10 uses remaining')
    expect(candidates.some((c) => c.id === 'pseudo.pseudo_number_of_uses_remaining')).toBe(true)
  })
})
