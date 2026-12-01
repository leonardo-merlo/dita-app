function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase()
}

export function matchesQuery(query: string, ...fields: string[]): boolean {
  const term = fold(query.trim())
  return term === '' || fields.some((field) => fold(field).includes(term))
}
