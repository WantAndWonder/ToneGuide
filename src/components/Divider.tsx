import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { clamp } from '../lib/settings'

type Props = {
  value: number
  change: (n: number) => void
  preview?: (n: number) => void
  demo?: boolean
}
export function Divider({ value, change, preview, demo }: Props) {
  const scheduled = useRef(0),
    current = useRef(value)
  useEffect(() => () => cancelAnimationFrame(scheduled.current), [])
  function move(el: HTMLElement, x: number) {
    const bounds = el.getBoundingClientRect()
    current.current = clamp((100 * (x - bounds.left)) / bounds.width, demo ? 4 : 0, demo ? 96 : 100)
    if (!scheduled.current)
      scheduled.current = requestAnimationFrame(() => {
        scheduled.current = 0
        const update = preview ?? change
        update(current.current)
      })
  }
  return (
    <div
      className="divider-track"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e.currentTarget, e.clientX)
        e.stopPropagation()
      }}
      onLostPointerCapture={() => {
        cancelAnimationFrame(scheduled.current)
        scheduled.current = 0
        change(current.current)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e.currentTarget, e.clientX)
      }}
    >
      <div
        className="divider"
        tabIndex={0}
        role="slider"
        aria-label="Before and after"
        aria-valuetext={Math.round(value) + '% original'}
        aria-valuenow={Math.round(value)}
        aria-valuemin={demo ? 4 : 0}
        aria-valuemax={demo ? 96 : 100}
        style={{ left: value + '%' }}
        onKeyDown={(e) => {
          const jumps: Record<string, number> = {
            Home: 0,
            End: 100,
            ArrowLeft: value - 2,
            ArrowDown: value - 2,
            ArrowRight: value + 2,
            ArrowUp: value + 2,
          }
          if (e.key in jumps) {
            e.preventDefault()
            e.stopPropagation()
            change(clamp(jumps[e.key], demo ? 4 : 0, demo ? 96 : 100))
          }
        }}
      >
        <span>
          <ChevronLeft size={17} />
          <ChevronRight size={17} />
        </span>
      </div>
    </div>
  )
}
