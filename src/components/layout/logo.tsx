import { cn } from '@/lib/utils'

/**
 * The Carvedge mark (axis57 branding/carvedge_mark.svg): an open frame in the
 * text colour and a blade in the layer 2 blue.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="105.46 30.05 123.17 111.97" className={cn('size-7', className)} aria-hidden="true">
      <path
        d="M105.460,40.435 L190.510,30.051 L190.510,74.839 L183.210,81.173 L183.210,38.542 L112.620,47.161 L112.620,133.733 L142.800,130.048 L142.800,137.458 L105.460,142.017 Z"
        className="fill-foreground"
      />
      <path
        d="M228.630,50.760 L155.436,114.271 Q153.170,116.237 153.170,119.237 L153.170,137.849 Z"
        className="fill-sys"
      />
    </svg>
  )
}
