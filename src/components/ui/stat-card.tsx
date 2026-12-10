import type { LucideIcon } from 'lucide-react'
import { Card, CardContent } from './card'
import { cn } from '@/lib/utils'

interface StatCardProps {
  title: string
  value: string | number
  subtitle?: string
  icon: LucideIcon
  tone?: 'ocean' | 'aqua' | 'tropical' | 'sand' | 'rose'
  className?: string
}

const toneStyles: Record<NonNullable<StatCardProps['tone']>, string> = {
  ocean: 'from-ocean-600/20 to-sky-400/15 text-ocean-700 dark:text-sky-300',
  aqua: 'from-cyan-500/20 to-teal-400/15 text-cyan-700 dark:text-cyan-300',
  tropical: 'from-emerald-500/20 to-green-400/15 text-emerald-700 dark:text-emerald-300',
  sand: 'from-amber-500/20 to-orange-300/15 text-amber-700 dark:text-amber-300',
  rose: 'from-rose-500/20 to-pink-400/15 text-rose-700 dark:text-rose-300',
}

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'ocean',
  className,
}: StatCardProps) {
  return (
    <Card className={cn('hover:-translate-y-0.5 hover:shadow-glass-hover', className)}>
      <CardContent className="flex items-start justify-between gap-4 p-5">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {title}
          </p>
          <p className="truncate text-2xl font-bold tracking-tight">{value}</p>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <div
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br border border-white/40 dark:border-white/10',
            toneStyles[tone]
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  )
}
