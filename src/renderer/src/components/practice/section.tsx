import type { JSX, ReactNode } from 'react'
import { Card, SectionLabel } from '@renderer/components/ui/card'

export function Section({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <section className="flex flex-col gap-2">
      <SectionLabel>{title}</SectionLabel>
      <Card className="overflow-hidden">{children}</Card>
    </section>
  )
}
