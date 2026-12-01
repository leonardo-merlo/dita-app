/** Each inner array lists interchangeable keycodes for one key of the combo (e.g. left or right Ctrl). */
export type KeyCombo = number[][]

export interface TriggerConfig {
  middleMouseToggle: boolean
  holdCombo: KeyCombo | null
  toggleCombo: KeyCombo | null
  cancelKey: number | null
}

export type TriggerEvent = 'start' | 'stop' | 'cancel'

export const MIDDLE_MOUSE_BUTTON = 3

function isComboDown(combo: KeyCombo, pressed: Set<number>): boolean {
  return combo.every((alternatives) => alternatives.some((keycode) => pressed.has(keycode)))
}

export class TriggerInterpreter {
  private readonly pressed = new Set<number>()
  private active: 'hold' | 'toggle' | null = null
  private toggleComboHeld = false
  private holdSuppressed = false

  constructor(
    private config: TriggerConfig,
    private readonly emit: (event: TriggerEvent) => void
  ) {}

  setConfig(config: TriggerConfig): void {
    this.config = config
    this.pressed.clear()
    this.active = null
    this.toggleComboHeld = false
    this.holdSuppressed = false
  }

  /** Forgets all pressed keys, e.g. after focus loss, so a lost key release cannot leave a key stuck down. */
  clearPressed(): void {
    this.pressed.clear()
    this.toggleComboHeld = false
    this.holdSuppressed = false
    if (this.active === 'hold') {
      this.active = null
      this.emit('stop')
    }
  }

  /** Called when a session ends on its own (max length, error) so the next trigger starts fresh. */
  reset(): void {
    this.active = null
    const { holdCombo } = this.config
    this.holdSuppressed = holdCombo !== null && isComboDown(holdCombo, this.pressed)
  }

  keyDown(keycode: number): void {
    this.pressed.add(keycode)
    const { holdCombo, toggleCombo, cancelKey } = this.config
    if (cancelKey !== null && keycode === cancelKey && this.active !== null) {
      this.emit('cancel')
      return
    }
    if (toggleCombo && !this.toggleComboHeld && isComboDown(toggleCombo, this.pressed)) {
      this.toggleComboHeld = true
      this.toggle()
      return
    }
    if (holdCombo && this.active === null && !this.holdSuppressed && isComboDown(holdCombo, this.pressed)) {
      this.active = 'hold'
      this.emit('start')
    }
  }

  keyUp(keycode: number): void {
    this.pressed.delete(keycode)
    const { holdCombo, toggleCombo } = this.config
    if (toggleCombo && !isComboDown(toggleCombo, this.pressed)) this.toggleComboHeld = false
    if (this.holdSuppressed && holdCombo && !isComboDown(holdCombo, this.pressed)) this.holdSuppressed = false
    if (this.active === 'hold' && holdCombo && !isComboDown(holdCombo, this.pressed)) {
      this.active = null
      this.emit('stop')
    }
  }

  mouseDown(button: number): void {
    if (this.config.middleMouseToggle && button === MIDDLE_MOUSE_BUTTON) this.toggle()
  }

  private toggle(): void {
    if (this.active === null) {
      this.active = 'toggle'
      this.emit('start')
    } else if (this.active === 'toggle') {
      this.active = null
      this.emit('stop')
    }
  }
}
