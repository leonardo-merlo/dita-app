import { describe, expect, it } from 'vitest'
import { parseOpenBlocks, toggleBlock } from './open-blocks'

describe('remembering the open feedback blocks', () => {
  it('reads the saved blocks in display order', () => {
    expect(parseOpenBlocks('["reflection","criteria"]')).toEqual(['criteria', 'reflection'])
  })

  it('starts with every block closed when nothing was saved', () => {
    expect([parseOpenBlocks(null), parseOpenBlocks('not json'), parseOpenBlocks('{"criteria":true}')]).toEqual([[], [], []])
  })

  it('ignores unknown blocks', () => {
    expect(parseOpenBlocks('["criteria","summary",3]')).toEqual(['criteria'])
  })

  it('opens a closed block and closes an open one', () => {
    expect([toggleBlock(['answer'], 'strengths'), toggleBlock(['answer', 'strengths'], 'answer')]).toEqual([['strengths', 'answer'], ['strengths']])
  })
})
