import { describe, expect, it } from 'vitest'
import { encodeWav } from './wav'

function ascii(view: DataView, offset: number, length: number): string {
  return String.fromCharCode(...Array.from({ length }, (_, i) => view.getUint8(offset + i)))
}

describe('WAV encoding', () => {
  it('writes a RIFF/WAVE header', () => {
    const view = new DataView(encodeWav(new Float32Array(4), 16_000))
    expect(ascii(view, 0, 4)).toBe('RIFF')
    expect(ascii(view, 8, 4)).toBe('WAVE')
  })

  it('declares 16 kHz mono 16-bit PCM', () => {
    const view = new DataView(encodeWav(new Float32Array(4), 16_000))
    expect([view.getUint32(24, true), view.getUint16(22, true), view.getUint16(34, true)]).toEqual([16_000, 1, 16])
  })

  it('declares byte rate and block align for mono 16-bit', () => {
    const view = new DataView(encodeWav(new Float32Array(4), 16_000))
    expect([view.getUint32(28, true), view.getUint16(32, true)]).toEqual([32_000, 2])
  })

  it('declares the RIFF and data chunk sizes', () => {
    const view = new DataView(encodeWav(new Float32Array(10), 16_000))
    expect([view.getUint32(4, true), ascii(view, 36, 4), view.getUint32(40, true)]).toEqual([56, 'data', 20])
  })

  it('sizes the buffer as header plus two bytes per sample', () => {
    expect(encodeWav(new Float32Array(10), 16_000).byteLength).toBe(44 + 20)
  })

  it('clamps samples to the 16-bit range', () => {
    const view = new DataView(encodeWav(new Float32Array([2, -2]), 16_000))
    expect(view.getInt16(44, true)).toBe(32_767)
    expect(view.getInt16(46, true)).toBe(-32_768)
  })
})
