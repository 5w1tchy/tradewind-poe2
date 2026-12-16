/**
 * Summarize the hotkey press log (src/main/pressLog.ts) — what happened to
 * every price-check keypress, and which ones did nothing.
 *
 *   node scripts/hotkey-log-summary.mjs [path-to-hotkey.log]
 *
 * Default path: %APPDATA%/tradewind/logs/hotkey.log. Exits 1 when the log shows
 * the "had to press it again" symptom: a keypress that produced no popup,
 * followed by another press within RETRY_MS.
 *
 * Each physical key-down (autorepeat collapsed) is paired with the price check
 * it started. A key-down with no price check means the hook never handed the
 * press to the app; one whose price check didn't end in "sent" was dropped at
 * the named stage.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const RETRY_MS = 3000
// A price check starts within a few ms of its key-down; allow event-loop slack.
const PAIR_WINDOW_MS = 400

const path =
  process.argv[2] ?? join(process.env.APPDATA ?? '', 'tradewind', 'logs', 'hotkey.log')
if (!existsSync(path)) {
  console.error(`No press log at ${path}`)
  process.exit(2)
}

const events = readFileSync(path, 'utf8')
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => {
    try {
      return JSON.parse(line)
    } catch {
      return null
    }
  })
  .filter((e) => e && typeof e.t === 'number')
  .sort((a, b) => a.t - b.t)

// Physical presses: a 'down' edge after an 'up' (or first); later downs while
// held are autorepeat. The hotkeys-claimed state at that moment rides along.
const presses = []
let held = false
let claimed = false
for (const e of events) {
  if (e.ev === 'start') held = false
  if (e.ev === 'hotkeys') claimed = e.claimed
  if (e.ev !== 'key') continue
  if (e.edge === 'up') {
    held = false
    const last = presses[presses.length - 1]
    if (last && last.upAt === undefined) last.upAt = e.t
  } else if (!held) {
    held = true
    presses.push({ at: e.at, t: e.t, claimed })
  }
}

// Pair each press with the first price check that started near it. A check run
// from the queue (a press that landed mid-check) has no key-down of its own.
const checks = events.filter((e) => e.ev === 'press' && !e.fromQueue)
const queuedRuns = events.filter((e) => e.ev === 'press' && e.fromQueue)
const used = new Set()
for (const p of presses) {
  const c = checks.find(
    (c) => !used.has(c) && c.t >= p.t - 50 && c.t <= p.t + PAIR_WINDOW_MS
  )
  if (c) used.add(c)
  p.check = c ?? null
}

const verdict = (p) => {
  if (p.check) {
    const c = p.check
    if (c.outcome === 'sent') {
      // via 'plain': Ctrl+Alt+C got nothing and the Ctrl+C fallback copied it.
      const via = c.via === 'plain' ? ', plain copy' : ''
      return { ok: true, why: `popup (${c.itemClass ?? '?'}, ${c.totalMs}ms${via})` }
    }
    if (c.outcome === 'no-copy') {
      const k = c.copy ?? {}
      const mods = `ctrl@C=${k.ctrlAtC} alt@C=${k.altAtC}${k.ctrlAtCUp !== undefined ? ` ctrl@Cup=${k.ctrlAtCUp}` : ''}` +
        `${k.ctrlLeadMs != null ? ` ctrl-lead=${k.ctrlLeadMs}ms` : ''} supplied=[${(k.supplied ?? []).join(',')}]`
      return { ok: false, why: `no item text after ${c.copyMs ?? c.waitedMs}ms (clipboard ${c.clipboard}; ${mods})` }
    }
    if (c.outcome === 'busy') {
      const run = queuedRuns.find((q) => q.t > c.t && q.t - c.t <= 1000)
      if (run?.outcome === 'sent') return { ok: true, why: `queued, then popup (${run.itemClass ?? '?'})` }
      if (run) return { ok: false, why: `queued, then ${run.outcome === 'no-copy' ? 'no item text either' : run.outcome}` }
      return { ok: false, why: `dropped: previous check still running (${c.busyForMs}ms in)` }
    }
    return { ok: false, why: `dropped: ${c.outcome}` }
  }
  return {
    ok: false,
    why: p.claimed
      ? 'hook saw the key but no price check ran'
      : 'hotkey not armed (app thought the game was not focused)'
  }
}

let failed = 0
let retried = 0
const causes = new Map()
const out = []
for (const e of events.filter((e) => e.ev === 'clip')) {
  const when = e.sinceGrabMs == null ? 'before any check' : `${e.sinceGrabMs}ms after the last one ended`
  out.push({ t: e.t, line: ` clip  ${e.at}  item text reached the clipboard outside a check, ${when}` })
}
presses.forEach((p, i) => {
  const v = verdict(p)
  const next = presses[i + 1]
  const retry = !v.ok && next && next.t - p.t <= RETRY_MS
  const hold = p.upAt !== undefined ? `${p.upAt - p.t}ms` : '?'
  const mark = v.ok ? '  ok ' : retry ? 'RETRY' : ' miss'
  const c = p.check
  const ctx = c && c.fg !== undefined
    ? `  [focus=${c.fg}${c.cursor ? `, cursor ${c.cursor[0]},${c.cursor[1]}` : ''}${c.popupOpen ? `, popup open, cursor ${c.cursorOnPopup ? 'ON' : 'off'} popup` : ''}` +
      `${c.offPopupMs != null ? `, left popup ${c.offPopupMs}ms ago` : ''}${c.stillMs != null ? `, mouse still ${c.stillMs}ms` : ''}]`
    : ''
  out.push({ t: p.t, line: `${mark}  ${p.at}  held ${hold.padStart(6)}  ${v.why}${ctx}` })
  if (!v.ok) {
    failed++
    if (retry) retried++
    const cause = v.why.replace(/\d+ms/g, 'Nms').replace(/\(.*\)/, '').trim()
    causes.set(cause, (causes.get(cause) ?? 0) + 1)
  }
})

// Price checks no key-down accounts for (e.g. the uiohook witness missed one).
const orphans = checks.filter((c) => !used.has(c))
for (const o of out.sort((a, b) => a.t - b.t)) console.log(o.line)

console.log('')
console.log(`${presses.length} keypresses, ${presses.length - failed} opened a popup, ${failed} did not (${retried} retried within ${RETRY_MS / 1000}s)`)
const plainSaves = presses.filter((p) => p.check?.outcome === 'sent' && p.check.via === 'plain').length
if (plainSaves) console.log(`  ${plainSaves} popup(s) came from the plain Ctrl+C fallback after Ctrl+Alt+C copied nothing`)
for (const [cause, n] of [...causes].sort((a, b) => b[1] - a[1])) console.log(`  ${n}× ${cause}`)
if (orphans.length) console.log(`  (${orphans.length} price check(s) with no matching key-down in the log)`)

process.exit(retried > 0 ? 1 : 0)
