import type { JSX, ReactNode } from 'react'
import { Card, SectionLabel } from '@renderer/components/ui/card'

export function Section({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <section className="flex flex-col gap-2">
      <SectionLabel>{title}</SectionLabel>
      <Card className="px-5">{children}</Card>
    </section>
  )
}

export function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-border py-4 last:border-b-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="text-sm font-medium">{label}</div>
        {hint && <div className="text-xs text-muted">{hint}</div>}
      </div>
      <div className="flex min-w-0 max-w-[60%] shrink-0 justify-end">{children}</div>
    </div>
  )
}
