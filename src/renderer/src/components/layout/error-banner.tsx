import type { JSX } from 'react'

export function ErrorBanner({ message }: { message: string }): JSX.Element {
  return <p className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm text-danger">{message}</p>
}
