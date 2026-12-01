import type { HTMLAttributes, JSX, ReactNode } from 'react'
import { cn } from '@renderer/lib/cn'

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>): JSX.Element {
  return <div className={cn('rounded-2xl border border-border bg-surface', className)} {...props} />
}

export function SectionLabel({ children }: { children: ReactNode }): JSX.Element {
  return <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">{children}</h2>
}

export function EmptyState({ children }: { children: ReactNode }): JSX.Element {
  return <p className="rounded-2xl border border-dashed border-border-strong px-5 py-8 text-center text-sm text-muted">{children}</p>
}
