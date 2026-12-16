import { uIOhook, UiohookKey } from 'uiohook-napi'
import koffi from 'koffi'
import type { ParsedHotkey } from './hotkey'

const user32 = koffi.load('user32.dll')
const keybd_event = user32.func(
  'void keybd_event(uint8_t bVk, uint8_t bScan, uint32_t dwFlags, uintptr_t dwExtraInfo)'
)
const MapVirtualKeyW = user32.func('uint MapVirtualKeyW(uint uCode, uint uMapType)')
const GetAsyncKeyState = user32.func('int16 GetAsyncKeyState(int vKey)')

const VK_CONTROL = 0x11
const VK_MENU = 0x12
const VK_C = 0x43
const KEYEVENTF_KEYUP = 0x0002
const MAPVK_VK_TO_VSC = 0

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
// Real scan code: PoE2 reconciles key state by scan code, and a bScan=0 release
// can be dropped — leaving Alt "stuck down" and the advanced tooltip pinned.
const scanCode = (vk: number): number => MapVirtualKeyW(vk, MAPVK_VK_TO_VSC)
const isDown = (vk: number): boolean => (GetAsyncKeyState(vk) & 0x8000) !== 0
const keyDown = (vk: number): void => keybd_event(vk, scanCode(vk), 0, 0)
const keyUp = (vk: number): void => keybd_event(vk, scanCode(vk), KEYEVENTF_KEYUP, 0)

// A frame-sized gap so the game registers each key transition separately;
// fired back-to-back, the Alt up/down coalesce and the release is missed.
const KEY_STEP_MS = 25
// The game samples key state once a frame, so Alt must already be down in an
// earlier frame than C. With a 25ms gap, a slow frame (busy map, stash tab
// loading) took in Alt and C together and the game refused the copy: 1 in 4
// copies missed, in runs, while a human Ctrl+Alt+C on the same item worked.
// A 100ms gap cut that to 1 in 20 (press log, 2026-12-14). C is held as long
// for the same reason: a press and release inside one frame cancel out. Neither
// delays the popup — grabItemText reads the copy while the keys are still held.
const MOD_LEAD_MS = 100
const C_HOLD_MS = 100

// When the physical Ctrl last went down (uiohook, autorepeat ignored), for the
// press log's ctrlLeadMs. null while Ctrl is up.
let ctrlDownAt: number | null = null

/**
 * Synthesize a copy into the focused window: Ctrl+Alt+C (PoE2's "advanced
 * copy" — includes mod tiers and roll ranges) or, with `advanced` false, a
 * plain Ctrl+C (the basic copy: bare mod lines, which the parser and the
 * mod-pool tier reconstruction already handle — it's what a chat link gives).
 *
 * The hotkey is Ctrl+D, so Ctrl is already physically held. We must NOT
 * press/release a modifier the user is holding: a synthetic Ctrl up landing
 * while the real key is down churns the modifier state and the Alt release gets
 * lost, leaving the game stuck showing the advanced tooltip. So we supply only
 * the modifiers that aren't already down, and release only those.
 */
export interface CopyDiag {
  /** Modifiers we had to synthesize (not physically held when the hotkey fired). */
  supplied: Array<'ctrl' | 'alt'>
  /** Modifier state the moment C went down: both must be true for the game to
   *  see Ctrl+Alt+C. A held Ctrl released mid-sequence shows as ctrlAtC false. */
  ctrlAtC: boolean
  altAtC: boolean
  /** Ctrl state when C came back up: false means the user let go of Ctrl
   *  while C was still held, so a lagging game may have read Alt+C. */
  ctrlAtCUp: boolean
  /**
   * ms Ctrl had been down when the hotkey fired (null: unknown). Quick taps
   * still miss more often (press log: 4 of 9 under 30ms of D, vs 3 of 90);
   * a Ctrl pressed just before D landing in Alt's frame is the open suspect.
   */
  ctrlLeadMs: number | null
  /** Whole key sequence, ms. */
  ms: number
}

export async function sendCopy(advanced: boolean): Promise<CopyDiag> {
  const started = Date.now()
  const ctrlLeadMs = ctrlDownAt === null ? null : started - ctrlDownAt
  const supply = (advanced ? [VK_CONTROL, VK_MENU] : [VK_CONTROL]).filter((vk) => !isDown(vk))
  for (const vk of supply) {
    keyDown(vk)
    await sleep(MOD_LEAD_MS)
  }
  // A quick tap can let go of Ctrl during the lead. The real key is up by now,
  // so pressing it ourselves can't churn a held modifier (see above).
  if (!supply.includes(VK_CONTROL) && !isDown(VK_CONTROL)) {
    keyDown(VK_CONTROL)
    supply.unshift(VK_CONTROL)
    await sleep(KEY_STEP_MS)
  }
  const supplied = supply.map((vk) => (vk === VK_CONTROL ? 'ctrl' : 'alt') as 'ctrl' | 'alt')
  const ctrlAtC = isDown(VK_CONTROL)
  const altAtC = isDown(VK_MENU)
  keyDown(VK_C)
  await sleep(C_HOLD_MS)
  const ctrlAtCUp = isDown(VK_CONTROL)
  keyUp(VK_C)
  await sleep(KEY_STEP_MS)
  for (const vk of supply.reverse()) {
    keyUp(vk)
    await sleep(KEY_STEP_MS)
  }
  return { supplied, ctrlAtC, altAtC, ctrlAtCUp, ctrlLeadMs, ms: Date.now() - started }
}

export interface InputHandlers {
  onPriceCheck(): void
  onHideout(): void
  onEscape(): void
  /** Fires on every cursor move; drives popup hit-testing in the main process. */
  onMouseMove(): void
  /** Fires on every mouse press; drives click-outside-to-close in the main process. */
  onMouseDown(): void
  /**
   * Raw witness of the price-check key, whichever tier owns it: 'down' when the
   * full combo goes down (autorepeat included), 'up' when its key is released.
   * uiohook sits ahead of the native hook in the chain, so this sees presses the
   * native hook swallows without firing — the press log's ground truth.
   */
  onPriceCheckKey?(edge: 'down' | 'up'): void
}

export class InputManager {
  // uiohook can only observe keys, never swallow them — hotkeys claimed via
  // globalShortcut are consumed before the game sees them, and must then be
  // ignored here or they'd fire twice (low-level hooks still see them).
  private observed = { priceCheck: true, hideout: true }

  setObserved(keys: { priceCheck: boolean; hideout: boolean }): void {
    this.observed = keys
  }

  start(
    handlers: InputHandlers,
    hotkeys: { priceCheck: ParsedHotkey; hideout: ParsedHotkey }
  ): void {
    uIOhook.on('mousemove', () => handlers.onMouseMove())
    uIOhook.on('mousedown', () => handlers.onMouseDown())

    const matches = (e: { ctrlKey: boolean; altKey: boolean; shiftKey: boolean; keycode: number },
      h: ParsedHotkey): boolean =>
      e.ctrlKey === h.ctrl && e.altKey === h.alt && e.shiftKey === h.shift && e.keycode === h.keycode

    uIOhook.on('keyup', (e) => {
      if (e.keycode === UiohookKey.Ctrl || e.keycode === UiohookKey.CtrlRight) ctrlDownAt = null
      if (e.keycode === hotkeys.priceCheck.keycode) handlers.onPriceCheckKey?.('up')
    })

    uIOhook.on('keydown', (e) => {
      const isCtrl = e.keycode === UiohookKey.Ctrl || e.keycode === UiohookKey.CtrlRight
      if (isCtrl && ctrlDownAt === null) ctrlDownAt = Date.now()
      if (matches(e, hotkeys.priceCheck)) handlers.onPriceCheckKey?.('down')
      if (this.observed.priceCheck && matches(e, hotkeys.priceCheck)) {
        handlers.onPriceCheck()
      } else if (this.observed.hideout && matches(e, hotkeys.hideout)) {
        handlers.onHideout()
      } else if (e.keycode === UiohookKey.Escape) {
        // Never claimed via globalShortcut — swallowing Escape would break
        // the game's own menus. Observe only.
        handlers.onEscape()
      }
    })

    uIOhook.start()
  }

  stop(): void {
    uIOhook.stop()
  }
}
