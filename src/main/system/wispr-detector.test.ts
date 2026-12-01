import { describe, expect, it } from 'vitest'
import { hasProcess, isWisprFlowRunning } from './wispr-detector'

const CSV = '"System Idle Process","0","Services","0","8 K"\r\n"Wispr Flow.exe","1234","Console","1","120.000 K"\r\n'

describe('wispr detector', () => {
  it('finds a running image name in the tasklist output', () => {
    expect(hasProcess(CSV, 'Wispr Flow.exe')).toBe(true)
  })

  it('does not match a process that is not running', () => {
    expect(hasProcess(CSV, 'Dita.exe')).toBe(false)
  })

  it('reports Wispr Flow as not running when the process list is empty', async () => {
    expect(await isWisprFlowRunning(async () => '')).toBe(false)
  })
})
