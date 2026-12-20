# Changelog

All notable user-facing changes to Tradewind. Newest first. The top entry of
each release is reused verbatim as that release's GitHub Release notes.

## v0.3.6

### 💠 Time-Lost jewel mods are readable
Every mod on a Time-Lost jewel starts with "Small Passive Skills in Radius also
grant" or "Notable Passive Skills in Radius also grant". The row cut off just
before the bonus, so every row looked the same. That opening now shows as a short
**Small** or **Notable** tag in front of the bonus, so a row reads
`[Small] 2% increased Damage with Daggers`. Long rows wrap onto a second line
before they get cut off, and hovering a row shows its full text. (#117)

### 🔧 Fixes
- **Prospero's Coin**: "Recover 1% of maximum Mana on Kill" now finds listings.
  The trade site has a jewel-only stat with the same text, and Tradewind was
  searching that one. A mod with a 1-point roll also no longer drops out of the
  search: its minimum used to round down to 0. (#118)

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.3.5...v0.3.6

## v0.3.5

### 💎 Lineage support gems show their real price
Since 1.0, a lineage support gem like Vorana's Siege showed the Uncut Support
Gem prices (about 1-6 ex) instead of its own. The trade site's currency list no
longer includes lineage gems, so Tradewind took them for ordinary supports you
cut yourself. Their price and chart now come from poe2scout, so Vorana's Siege
reads about 17 div. A lineage gem with no poe2scout price gets a normal trade
search instead, and never the uncut prices. (#115)

### 🔧 Fixes
- **Prospero's Coin**: "% increased Spirit" now finds listings. The trade site
  has two stats with that exact text, one for sceptres and one for everything
  else, and Tradewind was searching the sceptre one. Sceptres still search
  theirs. (#115)

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.3.4...v0.3.5

## v0.3.4

### 💬 Ctrl+D works on items linked in chat
Pressing Ctrl+D on an item linked in chat did nothing. The game refuses the
detailed copy Tradewind asks for there, and now and then an inventory item does
the same. When that happens, the same press now falls back to the game's plain
copy, so the popup opens anyway (about a quarter of a second later).
Mod tiers on those items are worked out from the rolled values. (#113)

### ⏳ No more endless "searching…"
When poe2scout, where Tradewind gets currency prices, stopped answering, a search
could sit on "searching…" for minutes. Tradewind now uses the last prices it
saved and refreshes them in the background, so a slow poe2scout never holds up a
check. A trade search that gets no answer gives up after 20 seconds with a clear
message instead of hanging. (#113)

### 💰 Prices in chaos
Prices now read in divine from 1 div, in chaos from 1 chaos, and in exalted only
below that. The divine and chaos rates come from poe2scout, which follows the
in-game Currency Exchange, instead of the trade site's currency listings. Those
were so full of joke asks that 1 chaos once read as 5000 ex. (#113)

### 🔧 Fixes
- **Prospero's Coin**: "-0.3 seconds to base Energy Shield Recharge delay" and
  "+1% to Maximum Lightning Resistance per 3 Green Support Gems Socketed" can now
  be ticked and searched. The trade site has no number for the gem count, so the
  second one searches for the mod being there. (#113)

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.3.3...v0.3.4

## v0.3.3

### 🩸 Mageblood's Legacies can be searched
A Mageblood is priced on its Legacies, but they showed as `?` rows that couldn't
be ticked. Each Legacy is now a normal row: tick the ones you care about and
search. A Legacy rolled twice is searched once, because the trade site can't ask
for two of the same Legacy. (#109)

### 🔧 Fixes
- **Prospero's Coin**: "Intimidate enemies in your Presence on kill" can now be
  ticked and searched. The game leaves out "100% chance to" when a chance is
  100%, so the line didn't match the trade site's stat. Any line like it now
  searches for 100%. (#111)

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.3.2...v0.3.3

## v0.3.2

### ⌨️ Ctrl+D rarely needs a second press
Ctrl+D sometimes did nothing and had to be pressed again: about 1 in 4 times,
often several in a row while the game was lagging (a busy map, a stash tab
loading). The game was missing the copy keystroke Tradewind sends. It's now timed
so the game catches it even on slow frames, and in testing misses dropped to
about 1 in 14. The popup also opens a little faster than before. A press made
while a check is still running is no longer ignored, and a press that finds no
item leaves your clipboard untouched. (#107)

If Ctrl+D ever misbehaves, Tradewind now keeps a small log of every press (what
happened to it, never your clipboard contents) at
`%APPDATA%\tradewind\logs\hotkey.log`. Attach it to a bug report. (#107)

### 🔧 Fixes
- **Ventor's Gamble** resistances now read correctly instead of showing as `?`
  rows, and a total Elemental Resistance row appears for searching. Negative
  resistance rolls now lower the total, as they do on the trade site. (#106)

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.3.1...v0.3.2

## v0.3.1

### ⚔️ Weapons are priced on their DPS
Price-checking a rare or magic attack weapon now searches its **Physical DPS**
and/or **Elemental DPS** instead of ticking each damage modifier on its own.
Each is searched when it makes up a real share (30% or more) of the weapon's
damage; otherwise total DPS is searched. The flat damage and % Physical Damage
modifiers still show with their tier badges, marked *in Phys DPS* / *in Ele
DPS*, but they aren't searched separately. A weapon with the same DPS from a
different mix of rolls now counts as a comparable listing. Attack speed,
critical hits, +skill levels and extra arrows or bolts stay ticked. Minor stats
like attributes, accuracy, leech and life on kill start unticked, so they don't
hide comparable weapons. Caster weapons and uniques are unchanged. (#101)

### 🗡️ Full PoE2 1.0 game data
- **New 1.0 weapons get tier badges.** Swords, axes, claws, daggers and the new
  trap bases now show modifier tiers on chat-linked items, like every other
  base. (#103)
- **Tier badges follow 1.0.** 1.0 reworked many tier ranges: maximum Life gained
  a new top tier, and cast speed tiers were compressed. Tier badges now use the
  1.0 ranges. (#103)
- **Crafting advice covers the new weapons.** Essences and Runic Alloys for melee
  weapons now list on swords, axes, claws and daggers. (#103)

### 🔧 Fixes
- When poe2scout has no divine or chaos rate (as on 1.0 launch night), prices
  now show in exalts only instead of a bogus **"0 div"**. (#104)
- Several essence and alloy modifiers showed the wrong prefix/suffix badge, such
  as Essence of Hysteria's +1 to Level of all Minion Skills on helmets. They're
  correct now. (#103)
- Older wands and staves with the retired *% increased Spell Damage* modifier no
  longer show a made-up tier. (#103)

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.3.0...v0.3.1

## v0.3.0

### 🚀 Ready for PoE2 1.0
- **Currency, unique, and Uncut Support Gem prices work again.** poe2scout moved
  its price service, which quietly broke every instant price banner and the
  currency chart view. Tradewind now reads from the new address. (#100)
- **Patch-day data arrives within the hour.** Tradewind now refreshes the trade
  site's item and modifier lists hourly instead of every 12 hours, so after a
  patch new items are recognized on your next start instead of half a day
  later, and a bad reply from a server can no longer overwrite good data. (#100)
- **Crafting data refreshed.** Essence, Liquid Emotion, and modifier-tier data is
  updated to the latest game data. Many essences had changed their guaranteed
  rolls since June, and essences for **ranged weapons** and **traps** are now
  listed. (#100)

### 🧩 Hybrid modifiers are shown, not searched
A modifier that grants two stats at once (e.g. *% increased Physical Damage +
Accuracy*, or *+1 to Spell Skills + Mana*) now appears as plain greyed text with
its tier badge, **without a checkbox**. The trade site has no way to search for
the pairing, so the checkbox was misleading. Each half is still searchable:
it adds into the matching **(total)** row, or gets its own row if nothing else
on the item shares it. (#99)

### 🔧 Fixes
- **Twice-corrupted** items are now recognized as corrupted, so a twice-corrupted
  gem is priced against other corrupted gems instead of clean ones. (#68)
- The **Alloys** craft advisor lists **Transcendent Alloy** for **Foci** and
  **Wands** again, which patch 0.5.3 re-enabled. (#96)

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.2.0...v0.3.0

## v0.2.0

### 🛠️ Search works again after the June league patch
The **Runes of Aldur** patch changed the trade site's item format, which made
every price check fail with an error the moment results came back. This release
fixes that — searches parse and display listings again, and mod **tiers** are
read straight from the new format. If your price check stopped working today,
this is the fix. (#93)

### 🔮 Unidentified uniques show what they might be
Hover an **unidentified unique** and Tradewind now lists **every unique that
drops on that base**, ranked by market price (from poe2scout) — so you get a
read on whether it's worth identifying before you spend the Scroll. Identified
uniques keep their single instant price banner. (#88)

### 💠 Gem price checks + Uncut Support Gem prices
Skill and Spirit gems get a **dedicated filter view** — it arms Gem Level,
Quality, Gem Sockets, and Corruption to the gem's own values so you find ones at
least as good. And because regular support gems aren't traded directly, hovering
a **cuttable support gem** now shows a banner of **Uncut Support Gem** prices
(levels 1–5) so you can see the realistic cost to make one. (#58)

### ⚗️ Runic Alloy craft advisor
The **Craft** tab has a new **Alloys** section for **Verisium (Runic) Alloys**.
Hover a Rare item and Tradewind shows which alloys apply and the exact modifier
each one guarantees for that item class — greying out any that the game would
refuse because the item already has a conflicting modifier, the same way it
already does for essences. (#51)

### 🎚️ Smarter filters by default
- The **item-level filter** is now capped at **82** (the level where every
  rollable mod reaches its top tier), so a high-ilvl search still matches every
  equivalent listing instead of needlessly narrowing. It defaults **on** for
  white/Normal bases (where ilvl is the thing you're buying) and stays opt-in
  for Magic/Rare. (#84)
- **Quality** and **Gem Sockets** now default **on** for exceptional items, so
  the things that define their price are checked from the start. (#14)

### ✨ Cleaner Miscellaneous section
The Miscellaneous filters were reworked with a **centered legend** and
**tri-state chips**, making it clearer at a glance which toggles are required,
excluded, or ignored. (#57)

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.1.17...v0.2.0

## v0.1.17

### 💎 Instant price banner for uniques
Hovering a **unique** now shows an **aggregate market price** (from poe2scout) the
moment the popup opens — a quick ballpark in Exalted, Divine, and Chaos, styled
as a sliver of the item's own tooltip. The live trade search no longer runs
automatically for uniques; it **arms the Search button** instead (like rares),
so you get the price at a glance and only hit the trade site when you want the
per-roll listings. (#80)

### 💧 Liquid Emotion advisor for jewel crafting
The **Craft** tab has a new **Liquids** section for **Liquid Emotions** — the
jewel-crafting counterpart to essences. Hover a Rare jewel and Tradewind shows
which liquids apply and the exact modifier each one would add, keyed to the
jewel's base (Time-Lost vs basic, and the right attribute for Ruby / Sapphire /
Emerald / Diamond). Wildcard and **Potent** liquids that can land one of several
mods are tagged "rolls one of". (#48)

### 🚫 Craft advice flags conflicting modifiers
On the **Craft** tab, an essence or liquid whose guaranteed modifier would clash
with one already on the item is now shown **greyed out with the reason** — e.g.
*blocked by "+38% to Cold Resistance"* — instead of being listed as if it would
work. The game refuses these crafts because two modifiers can't share a group,
and Tradewind now matches that for Perfect/corrupted essences on Rares, Greater
essences upgrading a Magic item, and Liquid Emotions on Rare jewels. It even
tells prefix and suffix versions of the same stat apart (a suffix Rarity mod
blocks Greater Essence of Opulence, a prefix one doesn't). (#72, #78)

### 🔄 Startup updates explain themselves
When Tradewind installs an update at startup it used to just vanish and reappear
on a new version — a mystery restart. Now the **splash screen narrates it**
(*Updating to vX.Y.Z… → Downloading N% → Restarting…*), so you can see what's
happening before you're in-game. (#65)

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.1.16...v0.1.17

## v0.1.16

### 🔍 Find craftable bases by their open modifier slots
A new filter lets you search by **how many prefix and suffix slots are empty** —
e.g. "1 open prefix and 2 open suffixes" — so you can hunt down the right
craftable base instead of eyeballing every listing. Offered on rares and magic
items. (#22)

### 🧪 Essence advice now knows the crafted-mod cap
On the **Craft** tab, a Perfect or corrupted Essence augments a Rare with a
guaranteed modifier in its single **crafted** slot — so the game blocks it when
that slot is already full. Tradewind now spots this and shows a plain reason
instead of listing essences you can't use. It also accounts for **Astrid's
Creativity**, which raises the cap to two crafted mods. (#24)

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.1.15...v0.1.16

## v0.1.15

### 🪙 The buyout-price currency now sticks
The buyout-price filter used to reset to **Exalted Orb Equivalent** on every
price check. Now Tradewind **remembers the last currency you picked** (Divine,
Chaos, …) and defaults to it on the next item — and across restarts. (#20)

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.1.14...v0.1.15

## v0.1.14

### 🪙 Currency & exchange items get a price and a chart
Price-checking anything the in-game **Currency Exchange** trades — currency,
fragments, runes, essences, lineage support gems, and more — now shows an
**aggregate market price** in Exalted, Divine, and Chaos, plus a **price &
volume chart** of its recent history, instead of an empty listing search. (#56)

### 🏷️ Mod-origin tags on your stats
Each stat row now shows a small colored tag after its prefix/suffix badge, so
you can tell a mod's origin at a glance:

- **F** fractured · **C** crafted · **D** desecrated · **E** enhanced
  (anoint/enchant) · **CE** corruption-enhanced — each colored to match its
  in-game origin.
- A chat-linked item shows an enhancement as **E** (the game doesn't reveal
  corruption in a chat link); an inventory copy tells **CE** apart. (#54)

### 🧬 Fractured mods read correctly
Fractured mods now display as the **prefix or suffix they actually are**, with
proper tier badges — instead of being lumped in with the pseudo totals. (#53)

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.1.13...v0.1.14

## v0.1.13

### 🏷️ Tier badges on chat-linked items
Price-checking an item linked in **chat** now looks just like checking one from
your **inventory** — same prefix/suffix grouping and `P#`/`S#` **tier badges**,
plus the `=`/`%`/`T` quick buttons (including **Match Tier**).

A chat-linked copy leaves out the tier/affix info the game includes for an
inventory copy, so Tradewind now reconstructs it from the rolled values:

- Prefixes and suffixes are **grouped and tier-badged**, including
  **crafted**, **desecrated**, and **essence** mods.
- **Match Tier** works on these too, with proper decimals for stats like
  Critical Hit Chance and Attacks per Second.
- When a roll is genuinely undecidable (a value that could be either a prefix
  or a suffix), Tradewind leaves it **unbadged rather than guess wrong** — but
  it resolves automatically once the item's other mods fill one side.

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.1.12...v0.1.13

## v0.1.12

### 🌐 Updates won't spike your ping mid-match
Tradewind no longer downloads updates silently in the background — a download
mid-game could cause a ping spike at the worst possible moment.

- New updates are now downloaded **only with your say-so**: when you click
  **Update** on the in-app toast, or quietly at startup (before you're in a
  match). Once a download finishes, the app restarts to install right away —
  no extra "restart now?" prompt, since you already opted in.
- The **Update** toast now shows live progress while downloading and an
  installing state, so you can see exactly what's happening.

### 🎨 Themed tray menu & update dialogs
The last bits of plain Windows chrome now match the in-game overlay's look:

- The **tray menu** (click the tray icon) is now a themed popup styled like the
  overlay, instead of the default grey Windows menu — and it opens on either a
  left or right click.
- The **Check for updates…** dialogs are themed to match too, walking through
  Checking… → Available → Downloading → relaunch in one window.
- The app **version** now appears on the startup splash and in the tray menu.

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.1.11...v0.1.12

## v0.1.11

### 📐 Resize the popup — and it remembers
The price-check popup is now a proper resizable window:

- **Drag the bottom-right corner** to set its size. Your choice is **saved** and restored on every price check and after a restart — no more resizing each time.
- It now opens **toward the top-middle** of the screen, closer to where the game shows its own item tooltip.
- The window **keeps its size when you switch tabs** — flipping between **Price** and **Craft/Essences** no longer makes it jump around.

### 📊 More stats, resizable results
- The stats list now **fills the available space**, so you see far more mods at a glance instead of a cramped few with empty space below.
- Once results load, **drag the grip above the listings** to make the results list taller or shorter; the stats list takes the rest. That height is **remembered** too.

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.1.10...v0.1.11

## v0.1.10

### 🛠️ Stability
- Fixed a rare **"A JavaScript error occurred in the main process"** crash
  dialog that could appear during the auto-update **restart-to-install**. A
  mouse-move handler could fire a moment after the overlay was torn down; it
  now bows out cleanly so the update installs without interruption (#37).

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.1.9...v0.1.10

## v0.1.9

### 📌 Pin & click-away to close
The price-check popup now behaves like Path of Exile 2's own item tooltip:

- **Click anywhere outside the popup to close it** — and that click still reaches the game.
- A new **pin button** sits in the top-right of the header. Click it to pin the popup (its icon becomes an **✕**). While pinned:
  - clicking away no longer closes it, and
  - price-checking another item **updates the same window in place** and stays pinned — great for comparing items back-to-back.
- A pinned popup closes only via its **✕** or **Esc**. Each new check starts unpinned again.

### ⚔️ Weapon & defence filters
- The **DPS** and **defence** rows' `=` button now **cycles** between a smart "90% of your roll" minimum and your exact roll — one click to loosen or tighten, just like the modifier rows.
- Physical/attack weapons now expose **Attacks per Second** and **Critical Hit Chance** as searchable filters (with their real fractional values).

---
**Full changelog:** https://github.com/5w1tchy/tradewind-poe2/compare/v0.1.8...v0.1.9
