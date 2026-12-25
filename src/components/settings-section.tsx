import { motion } from 'framer-motion'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { EASE } from '@/lib/motion'

export function SettingsSection({
  icon,
  title,
  description,
  children,
  index = 0,
}: {
  icon?: ReactNode
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  index?: number
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: EASE, delay: index * 0.04 }}
      className="grid grid-cols-1 gap-4 xl:grid-cols-[220px_minmax(0,1fr)] xl:gap-8"
    >
      <div className="pt-1">
        <h2 className="font-heading flex items-center gap-2 text-[15px] font-semibold">
          {icon && <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>}
          {title}
        </h2>
        {description && <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{description}</p>}
      </div>
      <div className="bg-card ring-foreground/10 divide-border/70 divide-y rounded-2xl ring-1">
        {children}
      </div>
    </motion.section>
  )
}

export function SettingRow({
  title,
  description,
  children,
  className,
  testId,
}: {
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  className?: string
  testId?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8',
        className,
      )}
      data-testid={testId}
    >
      <div className="min-w-0">
        <div className="text-sm font-medium">{title}</div>
        {description && (
          <div className="text-muted-foreground mt-0.5 text-[13px] leading-relaxed">{description}</div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-3">{children}</div>
    </div>
  )
}
