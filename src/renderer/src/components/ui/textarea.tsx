import type { JSX, TextareaHTMLAttributes } from 'react'
import { cn } from '@renderer/lib/cn'

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>): JSX.Element {
  return (
    <textarea
      className={cn(
        'min-h-20 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground transition-colors placeholder:text-muted hover:border-border-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30',
        className
      )}
      {...props}
    />
  )
}
