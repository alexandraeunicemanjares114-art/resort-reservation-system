import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'border-sky-500/25 bg-sky-500/15 text-sky-700 dark:text-sky-300',
        success: 'border-emerald-500/25 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        warning: 'border-amber-500/25 bg-amber-500/15 text-amber-700 dark:text-amber-300',
        destructive: 'border-rose-500/25 bg-rose-500/15 text-rose-700 dark:text-rose-300',
        secondary: 'border-slate-400/25 bg-slate-500/10 text-slate-700 dark:text-slate-300',
        aqua: 'border-cyan-500/30 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
