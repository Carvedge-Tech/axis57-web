import type { ReactNode } from 'react'

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
      <div className="min-w-0 flex-1 basis-60">
        <h1 className="font-heading text-[22px] font-semibold tracking-[-0.025em] md:text-2xl">{title}</h1>
        {description && (
          <p className="text-muted-foreground mt-1 max-w-3xl text-[13px] leading-relaxed">{description}</p>
        )}
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-1 sm:gap-2">{actions}</div>}
    </div>
  )
}
