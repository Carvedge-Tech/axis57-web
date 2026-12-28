import { KEY_BY_POS, MIC_POS, halfOutline } from '@/data/layout'

// Mirror the right thumb key in layout millimetres.
const key = KEY_BY_POS.get(MIC_POS)!
export const micX = halfOutline('L', 4).x0 + halfOutline('R', 4).x1 - key.x
export function MicGrille() {
  return (
    <g transform={`translate(${micX} ${key.y})`} aria-hidden="true">
      <circle r={1.05} />
      {[6, 12].map((count, ring) => (
        <g key={count}>
          {Array.from({ length: count }, (_, i) => (
            <circle key={i} r={0.88} cx={(ring + 1) * 2.9} transform={`rotate(${(360 * i) / count})`} />
          ))}
        </g>
      ))}
    </g>
  )
}
