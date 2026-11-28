import { useEffect, useRef } from 'react'
import type { LevelMeter } from '@/audio/mic'
import { meterPos } from '@/audio/mic'

const SEGMENTS = 32

/**
 * Waveform and level bar, drawn every animation frame straight to the DOM
 * (no React re-render per frame).
 */
export function LevelView({ meter, active }: { meter: () => LevelMeter | null; active: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let raf = 0
    let peak = -90
    let peakAt = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const m = meter()
      const c = canvas.current
      const g = c?.getContext('2d')
      if (c && g) {
        const dpr = window.devicePixelRatio || 1
        const w = c.clientWidth * dpr
        const h = c.clientHeight * dpr
        if (c.width !== w || c.height !== h) {
          c.width = w
          c.height = h
        }
        g.clearRect(0, 0, w, h)
        g.strokeStyle = getComputedStyle(c).color
        g.lineWidth = 2 * dpr
        g.lineJoin = 'round'
        g.beginPath()
        const data = m?.waveform()
        const n = data?.length ?? 2
        for (let i = 0; i < n; i++) {
          const v = data ? data[i] : 0
          const x = (i / (n - 1)) * w
          // boost: speech sits around -20 dBFS
          const y = Math.max(1, Math.min(h - 1, h / 2 - v * h * 1.1))
          if (i === 0) g.moveTo(x, y)
          else g.lineTo(x, y)
        }
        g.stroke()
      }
      const db = m ? m.level() : -90
      const now = performance.now()
      if (db > peak || now - peakAt > 1200) {
        peak = db
        peakAt = now
      }
      const lit = Math.round(meterPos(db) * SEGMENTS)
      const peakSeg = Math.round(meterPos(peak) * SEGMENTS) - 1
      bar.current?.querySelectorAll<HTMLElement>('[data-seg]').forEach((el, i) => {
        el.dataset.on = i < lit ? '1' : i === peakSeg && m ? 'p' : ''
      })
      if (readout.current) readout.current.textContent = m && db > -89 ? `${db.toFixed(0)} dB` : '–'
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [meter])

  const tone = (i: number) =>
    i >= SEGMENTS - 3
      ? 'data-[on=1]:bg-destructive data-[on=p]:bg-destructive/60'
      : i >= SEGMENTS - 8
        ? 'data-[on=1]:bg-warn data-[on=p]:bg-warn/60'
        : 'data-[on=1]:bg-fn data-[on=p]:bg-fn/60'

  return (
    <div className="space-y-4" data-testid="level-view" data-active={active || undefined}>
      <div className="bg-muted/50 relative h-36 overflow-hidden rounded-xl">
        <div className="absolute inset-x-0 top-1/2 h-px bg-current opacity-10" />
        <canvas
          ref={canvas}
          className={active ? 'text-fn size-full' : 'text-muted-foreground/40 size-full'}
        />
      </div>
      <div className="flex items-center gap-3">
        <div ref={bar} className="flex h-3 flex-1 gap-[3px]" aria-hidden="true">
          {Array.from({ length: SEGMENTS }, (_, i) => (
            <span
              key={i}
              data-seg=""
              className={`bg-muted flex-1 rounded-[2px] transition-colors duration-75 ${tone(i)}`}
            />
          ))}
        </div>
        <span ref={readout} className="text-muted-foreground w-14 text-right text-xs tabular-nums">
          –
        </span>
      </div>
    </div>
  )
}
