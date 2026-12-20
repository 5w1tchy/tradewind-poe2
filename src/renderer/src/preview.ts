/**
 * Browser-only preview harness: mounts the overlay UI with a mocked
 * window.tradewind and a canned item, so the design can be inspected and
 * screenshotted without PoE2 or the Electron shell running.
 *
 *   npx vite --config vite.preview.config.ts
 *   open http://localhost:5173/preview.html
 */
import type { CurrencyPoint, CurrencyQuote, UncutQuote, UniqueQuote } from '../../core/exchange'
import type { PreparedQuery, PreparedStatFilter } from '../../core/query/types'
import type { ListingItem, ListingMod, SearchOutcome } from '../../core/trade/types'
import type { ItemMod } from '../../core/craft/conflict'
import type { ItemPayload, TradewindApi } from '../../shared/ipc'

/** Build a tagged affix from "+329 to maximum Life P1" shorthand. */
function mod(text: string, tag: string, source = 'explicit'): ListingMod {
  return {
    text,
    affix: tag[0] === 'P' ? 'P' : tag[0] === 'S' ? 'S' : null,
    tier: Number(tag.slice(1)) || null,
    source
  }
}

/** Canned listing item detail so the hover tooltip can be inspected in preview. */
function ring(
  name: string,
  affixMods: ListingMod[],
  opts: { implicit?: string; corrupted?: boolean; runes?: string[] } = {}
): ListingItem {
  return {
    rarity: 'rare',
    name,
    baseType: 'Sapphire Ring',
    ilvl: 81,
    corrupted: opts.corrupted,
    implicitMods: opts.implicit ? [opts.implicit] : undefined,
    runeMods: opts.runes,
    affixMods
  }
}

const SAMPLE_QUERY: PreparedQuery = {
  itemClass: 'Rings',
  rarity: 'Rare',
  status: 'securable',
  displayName: 'Storm Whorl',
  name: null,
  type: 'Sapphire Ring',
  exchangeId: null,
  categoryFilter: { value: 'accessory.ring', label: 'Ring', enabled: false },
  rarityOption: 'rare',
  baseTypeFilter: { value: 'Sapphire Ring', enabled: true },
  ilvl: { value: 81, min: null, max: null, enabled: false },
  quality: null,
  gemLevel: null,
  gemSockets: null,
  uncutSupportLevels: null,
  mapTier: null,
  flags: [
    { key: 'corrupted', label: 'Corrupted', state: 'any' },
    { key: 'mirrored', label: 'Mirrored', state: 'any' },
    { key: 'sanctified', label: 'Sanctified', state: 'any' },
    { key: 'crafted', label: 'Crafted', state: 'any' },
    { key: 'fractured_item', label: 'Fractured', state: 'any' },
    { key: 'desecrated', label: 'Desecrated', state: 'any' },
    { key: 'identified', label: 'Identified', state: 'any' }
  ],
  buyout: { min: null, max: null, option: null },
  equipment: [],
  stats: [
    {
      statId: 'explicit.stat_1',
      label: '+329 to maximum Life',
      source: 'explicit',
      affix: 'prefix',
      origin: 'fractured',
      tier: 1,
      value: 329,
      // 'custom': a hand-typed min sits off the cycle (shows the • dot).
      tierMin: 300,
      smartMin: 296,
      quickMode: 'custom',
      min: 300,
      max: null,
      enabled: true
    },
    {
      statId: 'explicit.stat_2',
      label: '+38% to Cold Resistance',
      source: 'explicit',
      affix: 'suffix',
      tier: 2,
      value: 38,
      tierMin: 36,
      smartMin: 34,
      quickMode: 'smart',
      min: 34,
      max: null,
      enabled: true
    },
    {
      statId: 'explicit.stat_3',
      label: '+24% to Lightning Resistance',
      source: 'explicit',
      affix: 'suffix',
      tier: 4,
      value: 24,
      tierMin: 21,
      smartMin: 21,
      quickMode: 'smart',
      min: null,
      max: null,
      enabled: false
    },
    {
      statId: 'explicit.stat_4',
      label: '21% increased Cast Speed',
      source: 'explicit',
      affix: 'prefix',
      origin: 'crafted',
      tier: 3,
      value: 21,
      // 'tier': matched to the tier floor (shows the T glyph).
      tierMin: 18,
      smartMin: 18,
      quickMode: 'tier',
      min: 18,
      max: null,
      enabled: true
    },
    {
      statId: 'explicit.spell_damage',
      label: '16% increased Spell Damage',
      source: 'explicit',
      affix: 'prefix',
      tier: 7,
      group: 99,
      display: true,
      value: 16,
      tierMin: 14,
      smartMin: 14,
      quickMode: 'smart',
      min: 14,
      max: null,
      enabled: false
    },
    {
      statId: 'explicit.maximum_mana',
      label: '+17 to maximum Mana',
      source: 'explicit',
      affix: 'prefix',
      tier: 7,
      group: 99,
      display: true,
      value: 17,
      tierMin: 15,
      smartMin: 15,
      quickMode: 'smart',
      min: 15,
      max: null,
      enabled: false
    },
    {
      statId: 'explicit.spell_damage',
      label: '41% increased Spell Damage',
      source: 'explicit',
      affix: 'suffix',
      tier: 7,
      value: 41,
      tierMin: 36,
      smartMin: 36,
      quickMode: 'smart',
      min: 36,
      max: null,
      enabled: false
    },
    {
      statId: 'explicit.spell_damage',
      label: '57% increased Spell Damage (total)',
      source: 'explicit',
      affix: null,
      tier: null,
      summed: true,
      value: 57,
      // A summed total has no single tier floor — cycle skips "Match Tier".
      tierMin: null,
      smartMin: 51,
      quickMode: 'smart',
      min: 51,
      max: null,
      enabled: true
    },
    {
      statId: 'explicit.maximum_mana',
      label: '+17 to maximum Mana',
      source: 'explicit',
      affix: null,
      tier: null,
      value: 17,
      tierMin: 15,
      smartMin: 15,
      quickMode: 'smart',
      min: 15,
      max: null,
      enabled: true
    },
    {
      statId: 'rune.stat_5',
      label: '+12% to Fire Resistance (rune)',
      source: 'rune',
      affix: null,
      tier: null,
      value: 12,
      tierMin: null,
      smartMin: 10,
      quickMode: 'smart',
      min: null,
      max: null,
      enabled: false
    },
    {
      statId: 'pseudo.total_resistance',
      label: '+74% total Elemental Resistance',
      source: 'pseudo',
      affix: null,
      tier: null,
      value: 74,
      tierMin: null,
      smartMin: 60,
      quickMode: 'smart',
      min: 60,
      max: null,
      enabled: true
    }
  ],
  modCounts: [
    { statId: 'pseudo.pseudo_number_of_empty_prefix_mods', label: 'Open Prefix Modifiers', min: 1, max: null, enabled: true },
    { statId: 'pseudo.pseudo_number_of_empty_suffix_mods', label: 'Open Suffix Modifiers', min: null, max: null, enabled: false },
    { statId: 'pseudo.pseudo_number_of_empty_affix_mods', label: 'Open Modifiers (total)', min: null, max: null, enabled: false }
  ],
  unmatched: ['Allocates Inner Conviction (enchant)']
}

const SAMPLE_OUTCOME: SearchOutcome = {
  searchId: 'preview',
  total: 38,
  inexact: false,
  webUrl: 'https://www.pathofexile.com/trade2/search/poe2/preview',
  listings: [
    { id: '1', price: { amount: 95, currency: 'exalted', type: '~b/o' }, accountName: 'Velkharia', indexed: iso(22), itemName: 'Storm Whorl Sapphire Ring', online: true, item: ring('Storm Whorl', [mod('+312 to maximum Life', 'P1'), mod('+38% to Cold Resistance', 'S2'), mod('21% increased Cast Speed', 'S3'), mod('+25 to Intelligence', 'P4'), mod('40% increased Projectile Speed', 'P1', 'desecrated')], { implicit: '+19% to Cold Resistance', runes: ['+12% to Fire Resistance'] }) },
    { id: '2', price: { amount: 110, currency: 'exalted', type: '~b/o' }, accountName: 'drosslicht', indexed: iso(67), itemName: 'Gale Coil Sapphire Ring', online: true, item: ring('Gale Coil', [mod('+329 to maximum Life', 'P1'), mod('+45% to Cold Resistance', 'S1'), mod('+31% to Lightning Resistance', 'S2'), mod('+2 to Level of all Projectile Skills', 'P1', 'fractured')], { implicit: '+24% to Cold Resistance' }) },
    { id: '3', price: { amount: 40, currency: 'exalted', type: '~b/o' }, accountName: 'baitmaster_9', indexed: iso(4300), itemName: 'Doom Loop Sapphire Ring', online: true, lowball: true, item: ring('Doom Loop', [mod('+88 to maximum Life', 'P5'), mod('+12% to Cold Resistance', 'S4')], { implicit: '+20% to Cold Resistance' }) },
    { id: '4', price: { amount: 120, currency: 'exalted', type: '~price' }, accountName: 'Ezomyte_Trader', indexed: iso(190), itemName: 'Storm Band Sapphire Ring', online: true, item: ring('Storm Band', [mod('+305 to maximum Life', 'P1'), mod('+41% to Cold Resistance', 'S1'), mod('24% increased Cast Speed', 'S2'), mod('+14% to all Elemental Resistances', 'P2'), mod('29% increased Critical Damage Bonus', 'S2', 'crafted')], { implicit: '+22% to Cold Resistance', corrupted: true }) },
    { id: '5', price: { amount: 1, currency: 'divine', type: '~b/o' }, accountName: 'KaruiWanderer', indexed: iso(310), itemName: 'Tempest Whorl Sapphire Ring', online: true, item: ring('Tempest Whorl', [mod('+341 to maximum Life', 'P1'), mod('+48% to Cold Resistance', 'S1'), mod('28% increased Cast Speed', 'S1'), mod('+33 to Intelligence', 'P2'), mod('+11% to Chaos Resistance', 'S3')], { implicit: '+25% to Cold Resistance', runes: ['Can roll Caster modifiers', 'Bonded: 18% increased Spell Damage'] }) },
    { id: '6', price: { amount: 150, currency: 'exalted', type: '~b/o' }, accountName: 'Sanctum_Lord', indexed: iso(2100), itemName: 'Sky Grip Sapphire Ring', online: true, item: ring('Sky Grip', [mod('+298 to maximum Life', 'P2'), mod('+39% to Cold Resistance', 'S2')], { implicit: '+21% to Cold Resistance' }) },
    { id: '7', price: { amount: 3, currency: 'annul', type: '~b/o' }, accountName: 'mirror_when', indexed: iso(880), itemName: 'Vortex Loop Sapphire Ring', online: true, unpriceable: true },
    { id: '8', price: { amount: 170, currency: 'exalted', type: '~b/o' }, accountName: 'OghamReaver', indexed: iso(5900), itemName: 'Storm Knot Sapphire Ring', online: true, item: ring('Storm Knot', [mod('+335 to maximum Life', 'P1'), mod('+44% to Cold Resistance', 'S1'), mod('22% increased Cast Speed', 'S3')], { implicit: '+23% to Cold Resistance' }) }
  ],
  estimate: {
    lowExalted: 95,
    highExalted: 135,
    confidence: 'high',
    sampleSize: 9,
    total: 38,
    excludedCurrency: 1,
    excludedLowball: 2,
    cutoffExalted: 55,
    divineRate: 320,
    chaosRate: 12,
    anchorExalted: 118
  }
}

function iso(minutesAgo: number): string {
  return new Date(Date.now() - minutesAgo * 60_000).toISOString()
}

// ?norate blanks the divine/chaos rates, as poe2scout does when it has no rate
// for a currency (launch night: "1 div = ? ex"). Every price view must then
// skip those units — never show "0 div". Combine with ?view=currency,
// ?rarity=Unique (&unid) or ?class=Support%20Gems.
const NO_RATE = new URLSearchParams(location.search).has('norate')
const rates = (divine: number, chaos: number): { divine: number; chaos: number } =>
  NO_RATE ? { divine: 0, chaos: 0 } : { divine, chaos }

// Canned currency-exchange item (Rakiata's Flow) for ?view=currency.
const SAMPLE_CURRENCY: CurrencyQuote = {
  apiId: 'rakiatas-flow',
  text: "Rakiata's Flow",
  category: 'lineagesupportgems',
  iconUrl: null,
  priceExalted: 22570,
  rates: rates(201.44, 19.56)
}

const SAMPLE_HISTORY: CurrencyPoint[] = [
  [18831, 892],
  [19250, 587],
  [18544, 466],
  [18670, 772],
  [20322, 863],
  [22570, 493]
].map(([priceExalted, quantity], i) => ({
  time: new Date(Date.now() - (5 - i) * 6 * 3_600_000).toISOString(),
  priceExalted,
  quantity
}))

// Canned unique aggregate (Bluetongue Shortsword) for ?rarity=Unique — a noisy,
// thinly-traded leveling unique, the exact case the banner must read as a rough
// ballpark rather than authoritative (#80).
const SAMPLE_UNIQUE: UniqueQuote = {
  name: 'Bluetongue',
  type: 'Shortsword',
  priceExalted: 96850,
  // Bluetongue's real GGG-CDN art (the same row the #80 research verified).
  iconUrl:
    'https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvV2VhcG9ucy9PbmVIYW5kV2VhcG9ucy9PbmVIYW5kU3dvcmRzL1VuaXF1ZXMvQmx1ZXRvbmd1ZSIsInciOjIsImgiOjMsInNjYWxlIjoxLCJyZWFsbSI6InBvZTIifV0/3fdac0787b/Bluetongue.png',
  itemId: 1234,
  rates: rates(320, 19.56)
}

// Canned candidate list for ?rarity=Unique&unid — the uniques that drop on one
// base (a Fierce Greathelm), the exact spread the #88 ledger must rank: a couple
// of chase prices down to cheap leveling uniques.
const SAMPLE_CANDIDATES: UniqueQuote[] = [
  { name: "Voll's Vision", type: 'Fierce Greathelm', priceExalted: 42100, iconUrl: null, itemId: 9001, rates: rates(320, 19.56) },
  { name: 'Crown of the Pale King', type: 'Fierce Greathelm', priceExalted: 8650, iconUrl: null, itemId: 9002, rates: rates(320, 19.56) },
  { name: 'Wreath of Phrecia', type: 'Fierce Greathelm', priceExalted: 640, iconUrl: null, itemId: 9003, rates: rates(320, 19.56) },
  { name: 'Heatshiver', type: 'Fierce Greathelm', priceExalted: 95, iconUrl: null, itemId: 9004, rates: rates(320, 19.56) },
  { name: 'The Pariah', type: 'Fierce Greathelm', priceExalted: 12, iconUrl: null, itemId: 9005, rates: rates(320, 19.56) },
  { name: "Geofri's Crest", type: 'Fierce Greathelm', priceExalted: 2, iconUrl: null, itemId: 9006, rates: rates(320, 19.56) }
]

// Canned Uncut Support Gem ladder for ?class=Support%20Gems — real-shaped prices
// across all five levels. rates mirror SAMPLE_UNIQUE so the denominations read
// sanely.
const SAMPLE_UNCUT: UncutQuote[] = [1, 2, 3, 4, 5].map((level) => ({
  level,
  apiId: `uncut-support-gem-${level}`,
  priceExalted: { 1: 0.97, 2: 1.36, 3: 10.42, 4: 6.72, 5: 1.82 }[level] ?? 1,
  iconUrl: null,
  rates: rates(320, 19.56)
}))

const CURRENCY_QUERY: PreparedQuery = {
  ...SAMPLE_QUERY,
  itemClass: 'Lineage Support Gems',
  rarity: 'Currency',
  displayName: "Rakiata's Flow",
  name: null,
  type: null,
  exchangeId: 'rakiatas-flow',
  categoryFilter: null,
  baseTypeFilter: null,
  rarityOption: null,
  ilvl: null,
  stats: [],
  modCounts: [],
  unmatched: []
}

let deliverItem: ((payload: ItemPayload) => void) | null = null
let pending: ItemPayload | null = null

const mock: TradewindApi = {
  onItem(cb) {
    deliverItem = cb
    // React registers onItem in an effect that runs after main.tsx's dynamic
    // import resolves below, so the sample item may already be queued.
    if (pending) {
      cb(pending)
      pending = null
    }
  },
  onHide() {},
  async search() {
    await new Promise((r) => setTimeout(r, 250))
    return JSON.parse(JSON.stringify(SAMPLE_OUTCOME)) as SearchOutcome
  },
  async getCurrencyQuote() {
    return SAMPLE_CURRENCY
  },
  async getCurrencyHistory() {
    await new Promise((r) => setTimeout(r, 200))
    return SAMPLE_HISTORY
  },
  async getUniqueQuote() {
    await new Promise((r) => setTimeout(r, 150))
    return SAMPLE_UNIQUE
  },
  async getUniqueCandidates() {
    await new Promise((r) => setTimeout(r, 150))
    return SAMPLE_CANDIDATES
  },
  async getUncutSupportQuotes(_league, levels) {
    await new Promise((r) => setTimeout(r, 150))
    return SAMPLE_UNCUT.filter((q) => levels.includes(q.level))
  },
  async setLeague() {},
  setBuyoutCurrency() {},
  setPopupRect() {},
  setTooltipRect() {},
  setPinned() {},
  setPopupSize() {},
  setResultsHeight() {},
  requestFocus() {},
  releaseFocus() {},
  openUrl(url) {
    console.log('openUrl:', url)
  },
  onUpdateStatus() {},
  downloadUpdate() {},
  restartToUpdate() {},
  setToastRect() {}
}

window.tradewind = mock

// Stand in for the game behind the overlay so contrast is judged honestly.
document.body.style.background =
  'radial-gradient(80% 90% at 60% 30%, #3a3128 0%, #17130e 60%, #0a0806 100%)'

// ?class=Boots&rarity=Magic overrides the sample item for quick UI checks;
// ?class=Jewels&base=Emerald exercises the Craft tab's Liquids section (#48).
const params = new URLSearchParams(location.search)
SAMPLE_QUERY.itemClass = params.get('class') ?? SAMPLE_QUERY.itemClass
SAMPLE_QUERY.rarity = params.get('rarity') ?? SAMPLE_QUERY.rarity
const baseParam = params.get('base')
if (baseParam) SAMPLE_QUERY.baseTypeFilter = { value: baseParam, enabled: true }
// ?rarity=Unique exercises the instant aggregate banner (#80): a unique pins
// name+type, so seed them to match SAMPLE_UNIQUE and arm Search (no auto-run).
// Add ?unid to exercise the #88 unidentified-unique candidate ledger instead: an
// unidentified unique carries no name — only its base — so clear the name and
// the by-base candidate list renders in place of the single quote.
if (SAMPLE_QUERY.rarity === 'Unique') {
  const unidentified = params.has('unid')
  SAMPLE_QUERY.name = unidentified ? null : SAMPLE_UNIQUE.name
  SAMPLE_QUERY.type = unidentified ? SAMPLE_CANDIDATES[0].type : SAMPLE_UNIQUE.type
  SAMPLE_QUERY.rarityOption = 'unique'
}
// ?class=Support%20Gems exercises the cuttable-support Uncut banner (#58): the
// uncut ladder shows on top and the finished-gem search is armed, not auto-run.
if (SAMPLE_QUERY.itemClass === 'Support Gems') {
  SAMPLE_QUERY.rarity = 'Gem'
  SAMPLE_QUERY.uncutSupportLevels = [1, 2, 3, 4, 5]
}

// ?exceptional=quality|sockets previews the issue-#14 defaults: an Exceptional
// item arms either the Quality filter (quality over the 20% cap) or the Sockets
// filter (an extra augment socket) — exactly one. Combine with ?rarity=Unique to
// confirm uniques are gated the same way.
const exceptional = params.get('exceptional')
if (exceptional === 'quality') {
  SAMPLE_QUERY.quality = { value: 24, min: 24, max: null, enabled: true }
} else if (exceptional === 'sockets') {
  SAMPLE_QUERY.equipment = [
    {
      key: 'rune_sockets',
      label: 'Sockets',
      value: 3,
      smartMin: 3,
      tierMin: null,
      quickMode: 'roll',
      min: 3,
      max: null,
      enabled: true
    }
  ]
}

// ?weapon swaps in a rare phys crossbow (the 07-crossbows fixture's prepared
// shape) to check the DPS-first weapon view: local damage mods display-only with
// an "in Phys DPS" note, Phys DPS armed, attack speed/+skills still ticked,
// minor stats (accuracy, life on kill) searchable but unticked.
if (params.has('weapon')) {
  const row = (
    label: string,
    affix: 'prefix' | 'suffix' | null,
    tier: number | null,
    value: number,
    extra: Partial<PreparedStatFilter> = {}
  ): PreparedStatFilter => {
    const min = Math.floor(value * 0.9)
    return {
      statId: 'explicit.' + label,
      label,
      source: 'explicit',
      affix,
      tier,
      value,
      tierMin: null,
      smartMin: min,
      quickMode: 'smart',
      min,
      max: null,
      enabled: true,
      ...extra
    }
  }
  const folded = { display: true, enabled: false, foldedInto: 'pdps' as const }
  const equip = (
    key: 'pdps' | 'dps' | 'aps' | 'crit',
    label: string,
    value: number,
    enabled = false
  ) => {
    // Mirrors prepare.ts: DPS floors to a whole number, aps/crit keep 2 decimals.
    const prec = key === 'aps' || key === 'crit' ? 100 : 1
    const min = Math.floor(value * 0.9 * prec) / prec
    return { key, label, value, smartMin: min, tierMin: null, quickMode: 'smart' as const, min, max: null, enabled }
  }
  Object.assign(SAMPLE_QUERY, {
    itemClass: 'Crossbows',
    displayName: 'Onslaught Core',
    type: 'Flexed Crossbow',
    categoryFilter: { value: 'weapon.crossbow', label: 'Crossbows', enabled: false },
    baseTypeFilter: { value: 'Flexed Crossbow', enabled: true },
    equipment: [
      equip('pdps', 'Phys DPS', 957, true),
      equip('dps', 'DPS', 957),
      equip('aps', 'Attacks/sec', 1.82),
      equip('crit', 'Crit Chance %', 5)
    ],
    stats: [
      row('Adds 42(29-44) to 74(50-75) Physical Damage', 'prefix', 2, 58, { group: 1, ...folded }),
      row('50(45-54)% increased Physical Damage', 'prefix', 4, 50, { group: 2, ...folded }),
      row('+117(98-123) to Accuracy Rating', 'prefix', 4, 117, { group: 2, display: true, enabled: false }),
      row('149(135-154)% increased Physical Damage', 'prefix', 3, 149, { group: 3, ...folded }),
      row('14(14-16)% increased Attack Speed', 'suffix', 2, 14, { group: 4 }),
      row('Gain 49(41-53) Life per enemy killed', 'suffix', 3, 49, { group: 5, enabled: false }),
      row('+3 to Level of all Attack Skills', 'suffix', null, 3, { group: 6, origin: 'crafted' }),
      row('+117 to Accuracy Rating', null, null, 117, { enabled: false })
    ],
    unmatched: []
  })
}

// ?jewel swaps in a rare Time-Lost jewel: its "Small/Notable Passive Skills in
// Radius also grant …" lines render as a scope chip + the bonus, and the
// "— Unscalable Value" marker is dropped from the radius hybrid.
if (params.has('jewel')) {
  const row = (
    label: string,
    affix: 'prefix' | 'suffix' | null,
    value: number | null,
    extra: Partial<PreparedStatFilter> = {}
  ): PreparedStatFilter => {
    const min = value === null ? null : Math.floor(value >= 0 ? value * 0.9 : value * 1.1)
    return {
      statId: 'explicit.' + label,
      label,
      source: 'explicit',
      affix,
      tier: affix ? 1 : null,
      value,
      tierMin: null,
      smartMin: min,
      quickMode: 'smart',
      min,
      max: null,
      enabled: true,
      ...extra
    }
  }
  const hybrid = { group: 1, display: true, enabled: false }
  Object.assign(SAMPLE_QUERY, {
    itemClass: 'Jewels',
    displayName: 'Carrion Glisten',
    categoryFilter: { value: 'jewel', label: 'Jewels', enabled: false },
    baseTypeFilter: { value: 'Time-Lost Sapphire', enabled: true },
    equipment: [],
    stats: [
      row('Upgrades Radius to Large — Unscalable Value', 'prefix', null, hybrid),
      row('25% reduced Effect of Small Passive Skills in Radius — Unscalable Value', 'prefix', -25, hybrid),
      row('Small Passive Skills in Radius also grant 3(2-3)% increased maximum Energy Shield', 'prefix', 3, { group: 2 }),
      row('Notable Passive Skills in Radius also grant Minions have 1(1-2)% increased Attack and Cast Speed', 'suffix', 1, { group: 3 }),
      row('Notable Passive Skills in Radius also grant Recover 1% of maximum Mana on Kill', 'suffix', 1, { group: 4 }),
      row('Upgrades Radius to Large — Unscalable Value', null, null),
      row('25% reduced Effect of Small Passive Skills in Radius — Unscalable Value', null, -25)
    ],
    unmatched: []
  })
}

const isCurrency = params.get('view') === 'currency'

// ?used=2&cap=2 exercises the essence crafted-mod cap (issue #24) on the Craft
// tab; defaults to a full single slot (blocked) so the new state is visible.
const craftedSlots = {
  used: Number(params.get('used') ?? 1),
  cap: Number(params.get('cap') ?? 1)
}

// Existing item mods + groups for the essence group-conflict gate (#72): the
// "% increased maximum Mana" mod shares MaximumManaIncreasePercent with Perfect
// Essence of the Mind, so it shows blocked. Try ?used=0 to clear the #24 cap
// block and see the gate on the listed essences.
const SAMPLE_ITEM_MODS: ItemMod[] = [
  { label: '8% increased maximum Mana', groups: ['MaximumManaIncreasePercent'] },
  { label: '+38% to Cold Resistance', groups: ['ColdResistance'] },
  { label: '16% increased Spell Damage', groups: ['SpellDamage'] },
  // A *suffix* rarity mod — blocks the suffix-rarity Greater Essence of Opulence
  // (visible via ?rarity=Magic) but not its prefix-rarity twin (issue #72).
  { label: '14% increased Rarity of Items found', groups: ['ItemFoundRarityIncrease'] },
  // A jewel mod-group — blocks the matching Liquid Emotion outcome on the Liquids
  // sub-tab (visible via ?class=Jewels&base=Emerald&used=0) (issue #78).
  { label: '15% increased Evasion Rating', groups: ['EvasionRatingPercent'] },
  // A flat max-Mana mod (group IncreasedMana) — blocks Celestial Alloy's wand mod
  // on the Alloys sub-tab (visible via ?class=Wands&used=0) (issue #51).
  { label: '+80 to maximum Mana', groups: ['IncreasedMana'] }
]

import('./main').then(() => {
  const item: ItemPayload = {
    x: 340,
    y: 120,
    text: 'Item Class: Rings\nRarity: Rare\nStorm Whorl\nSapphire Ring\n…',
    prepared: isCurrency ? CURRENCY_QUERY : SAMPLE_QUERY,
    craftedSlots: isCurrency ? null : craftedSlots,
    itemMods: isCurrency ? null : SAMPLE_ITEM_MODS,
    currency: isCurrency ? SAMPLE_CURRENCY : null,
    leagues: ['Rise of the Abyssal', 'HC Rise of the Abyssal', 'Standard'],
    league: 'Rise of the Abyssal',
    popupSize: { w: 520, h: 560 },
    resultsHeight: 200,
    currencyIcons: {
      exalted:
        'https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lBZGRNb2RUb1JhcmUiLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/ad7c366789/CurrencyAddModToRare.png',
      divine:
        'https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lNb2RWYWx1ZXMiLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/2986e220b3/CurrencyModValues.png',
      chaos:
        'https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lSZXJvbGxSYXJlIiwic2NhbGUiOjEsInJlYWxtIjoicG9lMiJ9XQ/c0ca392a78/CurrencyRerollRare.png'
    }
  }
  if (deliverItem) deliverItem(item)
  else pending = item
})
