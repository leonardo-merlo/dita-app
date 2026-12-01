import { uIOhook, type UiohookKeyboardEvent, type UiohookMouseEvent } from 'uiohook-napi'
import type { PressedKeys } from '../transforms/pressed-keys'
import type { TriggerInterpreter } from './trigger-interpreter'

export function startTriggerListener(interpreter: TriggerInterpreter, pressedKeys: PressedKeys): () => void {
  const onKeyDown = (event: UiohookKeyboardEvent): void => {
    pressedKeys.keyDown(event.keycode)
    interpreter.keyDown(event.keycode)
  }
  const onKeyUp = (event: UiohookKeyboardEvent): void => {
    pressedKeys.keyUp(event.keycode)
    interpreter.keyUp(event.keycode)
  }
  const onMouseDown = (event: UiohookMouseEvent): void => interpreter.mouseDown(Number(event.button))

  uIOhook.on('keydown', onKeyDown)
  uIOhook.on('keyup', onKeyUp)
  uIOhook.on('mousedown', onMouseDown)
  uIOhook.start()

  return () => {
    uIOhook.off('keydown', onKeyDown)
    uIOhook.off('keyup', onKeyUp)
    uIOhook.off('mousedown', onMouseDown)
    uIOhook.stop()
  }
}
