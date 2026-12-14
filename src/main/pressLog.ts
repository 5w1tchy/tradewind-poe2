import { app } from 'electron'
import { appendFileSync, existsSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Hotkey press log: one JSON line per price-check press and what became of it,
 * plus a raw witness of the hotkey's key events. A price check that fails ends
 * silently by design (most misses are accidental presses), so without this a
 * "sometimes Ctrl+D needs two presses" report has nothing to go on.
 *
 * Local only, capped (one rotated generation), and it never records clipboard
 * contents beyond the item class: the user's own clipboard is restored after
 * each grab and is none of our business.
 */
const MAX_BYTES = 512 * 1024

let file: string | null = null

export function pressLogPath(): string {
  if (!file) {
    const dir = app.getPath('logs')
    mkdirSync(dir, { recursive: true })
    file = join(dir, 'hotkey.log')
  }
  return file
}

/** Local wall-clock time with milliseconds, e.g. "2026-12-13 14:05:09.231". */
function stamp(d: Date): string {
  const p = (n: number, w = 2): string => String(n).padStart(w, '0')
  return (
    `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ` +
    `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`
  )
}

export function logPress(entry: Record<string, unknown>): void {
  try {
    const path = pressLogPath()
    if (existsSync(path) && statSync(path).size > MAX_BYTES) renameSync(path, `${path}.1`)
    const now = new Date()
    // `t` (epoch ms) lets the summary script line key events up with the press
    // they started; a record may pass its own `t` (the press start) to override.
    appendFileSync(path, `${JSON.stringify({ at: stamp(now), t: now.getTime(), ...entry })}\n`)
  } catch {
    // Diagnostics must never break a price check.
  }
}
