import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createErrorLog, describeError, MAX_LOG_BYTES } from './error-log'

const now = (): Date => new Date('2026-11-18T12:00:00.000Z')

function logPath(): string {
  return join(mkdtempSync(join(tmpdir(), 'dita-log-')), 'logs', 'main.log')
}

describe('error log', () => {
  it('writes the source, time and message of an error', () => {
    const file = logPath()
    createErrorLog(file, now).write('startup', 'boom')
    expect(readFileSync(file, 'utf8')).toBe('[2026-11-18T12:00:00.000Z] startup: boom\n')
  })

  it('includes the stack of an Error', () => {
    expect(describeError(new Error('broken'))).toContain('Error: broken')
  })

  it('includes the cause of a wrapped error', () => {
    const wrapped = new Error('Could not summarize', { cause: new Error('413 Request too large') })
    expect(describeError(wrapped)).toContain('Caused by: Error: 413 Request too large')
  })

  it('moves a full log aside before writing', () => {
    const file = logPath()
    createErrorLog(file, now).write('first', 'x')
    writeFileSync(file, 'a'.repeat(MAX_LOG_BYTES + 1))
    createErrorLog(file, now).write('second', 'y')
    expect(existsSync(`${file}.old`)).toBe(true)
  })

  it('does not throw when the file cannot be written', () => {
    expect(() => createErrorLog('\0invalid', now).write('x', 'y')).not.toThrow()
  })
})
