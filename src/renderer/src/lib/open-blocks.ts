export type FeedbackBlock = 'criteria' | 'strengths' | 'direction' | 'answer' | 'reflection'

export const FEEDBACK_BLOCKS: readonly FeedbackBlock[] = ['criteria', 'strengths', 'direction', 'answer', 'reflection']

const STORAGE_KEY = 'dita.practice.openFeedbackBlocks'

function isFeedbackBlock(value: unknown): value is FeedbackBlock {
  return typeof value === 'string' && (FEEDBACK_BLOCKS as readonly string[]).includes(value)
}

export function parseOpenBlocks(raw: string | null): FeedbackBlock[] {
  if (raw === null) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const known = (parsed as unknown[]).filter(isFeedbackBlock)
    return FEEDBACK_BLOCKS.filter((block) => known.includes(block))
  } catch {
    return []
  }
}

export function toggleBlock(open: readonly FeedbackBlock[], block: FeedbackBlock): FeedbackBlock[] {
  return open.includes(block) ? open.filter((item) => item !== block) : FEEDBACK_BLOCKS.filter((item) => item === block || open.includes(item))
}

export function readOpenBlocks(): FeedbackBlock[] {
  try {
    return parseOpenBlocks(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return []
  }
}

export function writeOpenBlocks(open: readonly FeedbackBlock[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(open))
  } catch {
    return
  }
}
