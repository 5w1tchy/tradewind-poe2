import { clipboard } from 'electron'
import { sendCopyAdvanced, type CopyDiag } from './input'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

const COPY_TIMEOUT_MS = 600

export interface GrabResult {
  /** The advanced item text, or null if none appeared before the timeout. */
  text: string | null
  copy: CopyDiag
  /** ms from the end of the key sequence to the item text appearing (or the timeout). */
  waitedMs: number
  /** What the clipboard held when we stopped polling — kind only, never content. */
  clipboardAtEnd: 'item' | 'empty' | 'other'
}

/**
 * Trigger the game's advanced item copy and poll the clipboard for the result.
 * Restores whatever was on the clipboard before. `text` is null if no item text
 * appeared within the timeout (no item under cursor, or the copy didn't land).
 */
export async function grabItemText(): Promise<GrabResult> {
  const previous = clipboard.readText()
  clipboard.clear()

  const copy = await sendCopyAdvanced()

  let item: string | null = null
  let last = ''
  const polledFrom = Date.now()
  const deadline = polledFrom + COPY_TIMEOUT_MS
  while (Date.now() < deadline) {
    await sleep(20)
    last = clipboard.readText()
    if (last.startsWith('Item Class:')) {
      item = last
      break
    }
  }
  const waitedMs = Date.now() - polledFrom

  if (previous) clipboard.writeText(previous)
  return {
    text: item,
    copy,
    waitedMs,
    clipboardAtEnd: item ? 'item' : last ? 'other' : 'empty'
  }
}
