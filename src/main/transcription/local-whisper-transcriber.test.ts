import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LocalWhisperTranscriber, buildWhisperArgs, localTimeoutMs, parseWhisperOutput } from './local-whisper-transcriber'

const paths = { binaryPath: 'C:/w/whisper-cli.exe', modelPath: 'C:/w/ggml-small.bin' }

describe('whisper.cpp arguments', () => {
  it('passes model, file and language without timestamps or logs', () => {
    expect(buildWhisperArgs(paths, 'C:/tmp/a.wav', 'pt')).toEqual([
      '-m', 'C:/w/ggml-small.bin', '-f', 'C:/tmp/a.wav', '-l', 'pt', '-nt', '-np'
    ])
  })

  it('adds the vocabulary prompt when given', () => {
    expect(buildWhisperArgs(paths, 'C:/tmp/a.wav', 'pt', 'Supabase, Claude').slice(-2)).toEqual(['--prompt', 'Supabase, Claude'])
  })

  it('leaves out the prompt flag without a prompt', () => {
    expect(buildWhisperArgs(paths, 'C:/tmp/a.wav', 'pt')).not.toContain('--prompt')
  })
})

describe('whisper.cpp output', () => {
  it('joins non-empty lines into one sentence', () => {
    expect(parseWhisperOutput('\n  olá mundo\r\n de novo \n')).toBe('olá mundo de novo')
  })
})

describe('local transcription', () => {
  it('runs the binary and tags the result as local', async () => {
    const calls: string[][] = []
    const transcriber = new LocalWhisperTranscriber({
      getPaths: () => paths,
      tempDir: mkdtempSync(join(tmpdir(), 'transcriptor-local-')),
      runProcess: async (_command, args) => {
        calls.push(args)
        return ' olá \n'
      }
    })
    await expect(transcriber.transcribe(Buffer.from('x'), { language: 'pt', durationMs: 1000 })).resolves.toEqual({
      text: 'olá',
      engine: 'local'
    })
    expect(calls).toHaveLength(1)
  })

  it('passes the vocabulary prompt to the binary', async () => {
    const calls: string[][] = []
    const transcriber = new LocalWhisperTranscriber({
      getPaths: () => paths,
      tempDir: mkdtempSync(join(tmpdir(), 'transcriptor-local-')),
      runProcess: async (_command, args) => {
        calls.push(args)
        return 'ok'
      }
    })
    await transcriber.transcribe(Buffer.from('x'), { language: 'pt', durationMs: 3000, prompt: 'Supabase' })
    expect(calls[0].slice(-2)).toEqual(['--prompt', 'Supabase'])
  })

  it('throws when whisper.cpp is not installed', async () => {
    const transcriber = new LocalWhisperTranscriber({ getPaths: () => null, tempDir: tmpdir() })
    await expect(transcriber.transcribe(Buffer.from('x'), { language: 'pt', durationMs: 1000 })).rejects.toThrow(
      'not installed'
    )
  })
})

describe('whisper.cpp timeout', () => {
  it('waits at least 60 seconds for short audio', () => {
    expect(localTimeoutMs(5_000)).toBe(60_000)
  })

  it('scales to three times the audio length', () => {
    expect(localTimeoutMs(60_000)).toBe(180_000)
  })

  it('never exceeds 15 minutes', () => {
    expect(localTimeoutMs(3_600_000)).toBe(900_000)
  })
})
