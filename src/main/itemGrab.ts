import { clipboard } from 'electron'
import koffi from 'koffi'
import { sendCopyAdvanced, type CopyDiag } from './input'

const user32 = koffi.load('user32.dll')
// Bumps on every clipboard write. Reading it does not open the clipboard, so
// polling it can never hold the clipboard while the game tries to write to it
// (polling readText() does, and clearing it first wakes every clipboard
// listener — Windows clipboard history included — right before the copy).
const GetClipboardSequenceNumber = user32.func('uint32 GetClipboardSequenceNumber()')

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

// How long to keep watching once the keys are back up. The game's copy lands
// while C is still held (press log: every copy was on the clipboard before the
// key sequence ended), so this is a generous ceiling — and it is also how long
// a miss holds the hotkey busy.
const COPY_TIMEOUT_MS = 250

export interface GrabResult {
  /** The advanced item text, or null if none appeared before the timeout. */
  text: string | null
  /**
   * The key sequence, still releasing keys when the item lands. Await it before
   * the next grab (grabItemText does) — it settles with the press diagnostics.
   */
  copy: Promise<CopyDiag>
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

/**
 * Trigger the game's advanced item copy and wait for it to land on the
 * clipboard, then put back what was there before. `text` is null if no item
 * text appeared within the timeout (no item under the cursor, or the game
 * didn't copy) — in which case the clipboard was never touched.
 */
export async function grabItemText(): Promise<GrabResult> {
  await keysInFlight
  grabbing = true
  try {
    const previous = clipboard.readText()
    let seq = GetClipboardSequenceNumber()

    // Watch for the copy while the keys go down and up: the game copies on C
    // down, so waiting for the release would only add the hold to every check.
    const started = Date.now()
    const copy = sendCopyAdvanced()
    let keysDoneAt: number | null = null
    const settled = (): void => {
      keysDoneAt = Date.now()
    }
    keysInFlight = copy.then(settled, settled)

    let item: string | null = null
    let foreign = false
    for (;;) {
      const now = GetClipboardSequenceNumber()
      if (now !== seq) {
        seq = now
        const text = clipboard.readText()
        if (text.startsWith('Item Class:')) {
          item = text
          break
        }
        foreign = true
      }
      if (keysDoneAt !== null && Date.now() >= keysDoneAt + COPY_TIMEOUT_MS) break
      await sleep(10)
    }
    const copyMs = Date.now() - started

    if (item && previous) clipboard.writeText(previous)
    return {
      text: item,
      copy,
      copyMs,
      clipboardAtEnd: item ? 'item' : foreign ? 'other' : 'unchanged'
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
