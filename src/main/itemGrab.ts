import { clipboard } from 'electron'
import koffi from 'koffi'
import { sendCopy, type CopyDiag } from './input'

const user32 = koffi.load('user32.dll')
// Bumps on every clipboard write. Reading it does not open the clipboard, so
// polling it can never hold the clipboard while the game tries to write to it
// (polling readText() does, and clearing it first wakes every clipboard
// listener — Windows clipboard history included — right before the copy).
const GetClipboardSequenceNumber = user32.func('uint32 GetClipboardSequenceNumber()')

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

// How long to keep watching once a copy's keys are back up. The game copies on
// C down or not at all: across 134 logged copies the item landed 108–142ms
// after the first key (C goes down at ~100ms, comes up at ~200ms), and none
// ever arrived after a check gave up. So 100ms past the release is already
// generous — and every ms of it is added to a miss before the fallback runs.
const COPY_GRACE_MS = 100

export interface CopyDiags {
  /** The Ctrl+Alt+C attempt. */
  advanced: CopyDiag
  /** The plain Ctrl+C fallback, sent only when the advanced copy got nothing. */
  plain: CopyDiag | null
}

export interface GrabResult {
  /** The item text, or null if neither copy produced any. */
  text: string | null
  /** Which copy produced `text`: the advanced chord, or the plain fallback. */
  via: 'advanced' | 'plain' | null
  /**
   * The key sequences, still releasing keys when the item lands. Await it
   * before the next grab (grabItemText does) — it settles with the diagnostics.
   */
  copy: Promise<CopyDiags>
  /** ms from the first synthesized key to the item text appearing (or giving up). */
  copyMs: number
  /**
   * What happened to the clipboard — kind only, never content: the game's item
   * copy, untouched (nothing was written), or something else was written.
   */
  clipboardAtEnd: 'item' | 'unchanged' | 'other'
}

let grabbing = false
let knownSeq = 0
let lastGrabEnd = 0
// Two key sequences must never interleave: a grab returns as soon as the item
// lands, while its keys are still being released.
let keysInFlight: Promise<unknown> = Promise.resolve()

interface KeySequence {
  diag: Promise<CopyDiag>
  /** Settles once every key is back up. */
  done: Promise<void>
  /** When the keys were all up, or null while they're still going. */
  doneAt(): number | null
}

function startCopy(advanced: boolean): KeySequence {
  let doneAt: number | null = null
  const diag = sendCopy(advanced)
  const settled = (): void => {
    doneAt = Date.now()
  }
  const done = diag.then(settled, settled)
  keysInFlight = done
  return { diag, done, doneAt: () => doneAt }
}

interface ClipboardWatch {
  seq: number
  /** Something other than item text was written during the grab. */
  foreign: boolean
}

/** Watch the clipboard while `keys` go down and up; the item text, or null. */
async function waitForItem(watch: ClipboardWatch, keys: KeySequence): Promise<string | null> {
  for (;;) {
    const now = GetClipboardSequenceNumber()
    if (now !== watch.seq) {
      watch.seq = now
      const text = clipboard.readText()
      if (text.startsWith('Item Class:')) return text
      watch.foreign = true
    }
    const doneAt = keys.doneAt()
    if (doneAt !== null && Date.now() >= doneAt + COPY_GRACE_MS) return null
    await sleep(10)
  }
}

/**
 * Copy the hovered item and wait for it to land on the clipboard, then put
 * back what was there before. Tries the advanced copy (Ctrl+Alt+C) first; if
 * the game copies nothing, the same press falls back to a plain Ctrl+C, which
 * gives the basic text. Some hovers refused the advanced copy on every press
 * (press log, 2026-12-14: chat links, a Bloodvial — 12 presses, no copy) while
 * the player's own copy of the same item worked; the plain chord is a second
 * route there, and another chance after a slow frame swallowed the first. The
 * press log's `via` records which one worked. `text` is null if neither
 * produced item text (nothing under the cursor) — in which case the clipboard
 * was never touched.
 */
export async function grabItemText(): Promise<GrabResult> {
  await keysInFlight
  grabbing = true
  try {
    const previous = clipboard.readText()
    const watch: ClipboardWatch = { seq: GetClipboardSequenceNumber(), foreign: false }

    // Watch for the copy while the keys go down and up: the game copies on C
    // down, so waiting for the release would only add the hold to every check.
    const started = Date.now()
    const advanced = startCopy(true)
    let plain: KeySequence | null = null
    let via: GrabResult['via'] = null
    let item = await waitForItem(watch, advanced)
    if (item) {
      via = 'advanced'
    } else {
      plain = startCopy(false)
      item = await waitForItem(watch, plain)
      if (item) via = 'plain'
    }
    const copyMs = Date.now() - started

    if (item && previous) clipboard.writeText(previous)
    const plainDiag = plain?.diag ?? Promise.resolve(null)
    return {
      text: item,
      via,
      copy: Promise.all([advanced.diag, plainDiag]).then(([a, p]) => ({ advanced: a, plain: p })),
      copyMs,
      clipboardAtEnd: item ? 'item' : watch.foreign ? 'other' : 'unchanged'
    }
  } finally {
    knownSeq = GetClipboardSequenceNumber()
    lastGrabEnd = Date.now()
    grabbing = false
  }
}

/**
 * Report item text that reaches the clipboard outside a grab: the player's own
 * Ctrl+Alt+C, or the game's copy arriving after the grab gave up. Tells "the
 * game didn't copy" apart from "the game copied, just not when we asked".
 */
export function watchStrayItemCopies(onItemCopy: (sinceGrabMs: number | null) => void): void {
  knownSeq = GetClipboardSequenceNumber()
  setInterval(() => {
    if (grabbing) return
    const seq = GetClipboardSequenceNumber()
    if (seq === knownSeq) return
    knownSeq = seq
    if (clipboard.readText().startsWith('Item Class:')) {
      onItemCopy(lastGrabEnd ? Date.now() - lastGrabEnd : null)
    }
  }, 100)
}
