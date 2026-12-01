import type { InputHTMLAttributes, JSX } from 'react'
import { cn } from '@renderer/lib/cn'

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>): JSX.Element {
  return (
    <input
      className={cn(
        'h-9 rounded-xl border border-border bg-surface px-3 text-sm text-foreground transition-colors placeholder:text-muted hover:border-border-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30',
        className
      )}
      {...props}
    />
  )
}
