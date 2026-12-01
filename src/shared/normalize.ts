const SEPARATORS = /[\s.,;:-]+/g

export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}+/gu, '').replace(/[‘’]/g, "'").toLowerCase()
}

export function normalizeKey(text: string): string {
  return foldText(text).replace(SEPARATORS, ' ').trim()
}
