import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'

export class AudioFiles {
  constructor(private readonly directory: string) {
    mkdirSync(directory, { recursive: true })
  }

  save(id: number, wav: Buffer): string {
    if (!Number.isInteger(id) || id < 0) throw new Error(`Invalid dictation id: ${id}`)
    const path = join(this.directory, `${id}.wav`)
    writeFileSync(path, wav)
    return path
  }

  read(path: string): Buffer | null {
    return this.isInside(path) && existsSync(path) ? readFileSync(path) : null
  }

  remove(path: string): void {
    if (this.isInside(path)) rmSync(path, { force: true })
  }

  private isInside(path: string): boolean {
    return resolve(path).startsWith(resolve(this.directory) + sep)
  }
}
