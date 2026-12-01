import { describe, expect, it } from 'vitest'
import { MIDDLE_MOUSE_BUTTON, TriggerInterpreter, type TriggerConfig, type TriggerEvent } from './trigger-interpreter'

const CTRL = 1
const CTRL_RIGHT = 2
const WIN = 3
const ALT = 4
const SPACE = 5
const ESC = 6

const config: TriggerConfig = {
  middleMouseToggle: true,
  holdCombo: [[CTRL, CTRL_RIGHT], [WIN]],
  toggleCombo: [[CTRL, CTRL_RIGHT], [ALT], [SPACE]],
  cancelKey: ESC
}

function createInterpreter(overrides: Partial<TriggerConfig> = {}): { interpreter: TriggerInterpreter; events: TriggerEvent[] } {
  const events: TriggerEvent[] = []
  const interpreter = new TriggerInterpreter({ ...config, ...overrides }, (event) => events.push(event))
  return { interpreter, events }
}

describe('hold to talk', () => {
  it('starts on the hold combo and stops when a key is released', () => {
    const { interpreter, events } = createInterpreter()
    interpreter.keyDown(CTRL)
    interpreter.keyDown(WIN)
    interpreter.keyUp(WIN)
    expect(events).toEqual(['start', 'stop'])
  })

  it('accepts the right-side modifier as an alternative', () => {
    const { interpreter, events } = createInterpreter()
    interpreter.keyDown(CTRL_RIGHT)
    interpreter.keyDown(WIN)
    expect(events).toEqual(['start'])
  })
})

describe('toggle hotkey', () => {
  it('toggles once per press even with key repeat', () => {
    const { interpreter, events } = createInterpreter()
    interpreter.keyDown(CTRL)
    interpreter.keyDown(ALT)
    interpreter.keyDown(SPACE)
    interpreter.keyDown(SPACE)
    interpreter.keyUp(SPACE)
    interpreter.keyDown(SPACE)
    expect(events).toEqual(['start', 'stop'])
  })

  it('does not stop a toggle session when the hold combo is released', () => {
    const { interpreter, events } = createInterpreter()
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    interpreter.keyDown(CTRL)
    interpreter.keyDown(WIN)
    interpreter.keyUp(WIN)
    expect(events).toEqual(['start'])
  })
})

describe('middle mouse button', () => {
  it('toggles recording', () => {
    const { interpreter, events } = createInterpreter()
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    expect(events).toEqual(['start', 'stop'])
  })

  it('is ignored when disabled', () => {
    const { interpreter, events } = createInterpreter({ middleMouseToggle: false })
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    expect(events).toEqual([])
  })
})

describe('session reset', () => {
  it('lets the next trigger start a new session', () => {
    const { interpreter, events } = createInterpreter()
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    interpreter.reset()
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    expect(events).toEqual(['start', 'start'])
  })
})

describe('key repeat after reset', () => {
  it('does not restart recording until the hold key is released and pressed again', () => {
    const { interpreter, events } = createInterpreter()
    interpreter.keyDown(CTRL)
    interpreter.keyDown(WIN)
    interpreter.reset()
    interpreter.keyDown(WIN)
    expect(events).toEqual(['start'])
    interpreter.keyUp(WIN)
    interpreter.keyDown(WIN)
    expect(events).toEqual(['start', 'start'])
  })
})

describe('configuration change', () => {
  it('clears pressed keys and the active session', () => {
    const { interpreter, events } = createInterpreter()
    interpreter.keyDown(CTRL)
    interpreter.setConfig(config)
    interpreter.keyDown(WIN)
    expect(events).toEqual([])
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    interpreter.setConfig(config)
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    expect(events).toEqual(['start', 'start'])
  })
})

describe('clearing pressed keys', () => {
  it('stops a hold session whose key release was lost', () => {
    const { interpreter, events } = createInterpreter()
    interpreter.keyDown(CTRL)
    interpreter.keyDown(WIN)
    interpreter.clearPressed()
    expect(events).toEqual(['start', 'stop'])
  })
})

describe('cancel key', () => {
  it('emits cancel when Esc is pressed during a toggle session', () => {
    const { interpreter, events } = createInterpreter()
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    interpreter.keyDown(ESC)
    expect(events).toEqual(['start', 'cancel'])
  })

  it('emits cancel when Esc is pressed while holding the hold combo', () => {
    const { interpreter, events } = createInterpreter()
    interpreter.keyDown(CTRL)
    interpreter.keyDown(WIN)
    interpreter.keyDown(ESC)
    expect(events).toEqual(['start', 'cancel'])
  })

  it('ignores Esc when no session is active', () => {
    const { interpreter, events } = createInterpreter()
    interpreter.keyDown(ESC)
    expect(events).toEqual([])
  })

  it('ignores Esc when no cancel key is configured', () => {
    const { interpreter, events } = createInterpreter({ cancelKey: null })
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    interpreter.keyDown(ESC)
    expect(events).toEqual(['start'])
  })

  it('does not stop or restart the hold session when the combo is released after a cancel', () => {
    const { interpreter, events } = createInterpreter()
    interpreter.keyDown(CTRL)
    interpreter.keyDown(WIN)
    interpreter.keyDown(ESC)
    interpreter.reset()
    interpreter.keyUp(ESC)
    interpreter.keyUp(WIN)
    interpreter.keyDown(WIN)
    expect(events).toEqual(['start', 'cancel', 'start'])
  })
})
