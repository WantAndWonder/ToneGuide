import { PaintTools, PaintOverlay, Sampler, type PaintMode } from './Paint'
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Columns2, Minus, Plus, Scan, Check, Paintbrush, X } from 'lucide-react'
import { clamp, colors, toneLabel, type Settings } from '../lib/settings'
import { Divider } from './Divider'
import type { Frame, Size } from '../lib/messages'
import type { CSSProperties } from 'react'

export type Patch = (patch: Partial<Settings>) => void
export type Controls = { s: Settings; patch: Patch }
type Props = Controls & {
  paint: PaintMode | null
  setPaint: (p: PaintMode | null) => void
  frame: Frame | null
  size: Size
  onScale: (n: number) => void
  busy: boolean
}
type Point = { x: number; y: number }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const center = { x: 0, y: 0 },
  home = { ...center, z: 1 }
export function Stage({ s, patch, frame, size, onScale, busy, paint, setPaint }: Props) {
  const host = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    original = useRef<HTMLCanvasElement>(null)
  const [bounds, setBounds] = useState({ width: 0, height: 0 })
  const [view, setView] = useState(home)
  const [pendingSplit, setPendingSplit] = useState<number | null>(null)
  const divider = pendingSplit ?? s.divider
  const pointers = useRef(new Map<number, Point>()),
    start = useRef(center),
    moved = useRef(false),
    tap = useRef({ at: 0, ...center })
  const { width: w, height: h } = size
  const fit = Math.max(0.001, Math.min((bounds.width - 28) / w, (bounds.height - 20) / h))
  const scale = fit * view.z
  const width = w * scale,
    height = h * scale
  const constrain = (pt: typeof view) => {
    const dx = Math.max(0, (w * fit * pt.z - bounds.width) / 2 + 14),
      dy = Math.max(0, (h * fit * pt.z - bounds.height) / 2 + 10)
    return { x: clamp(pt.x, -dx, dx), y: clamp(pt.y, -dy, dy), z: pt.z }
  }
  const { x, y } = constrain(view)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setBounds({ width: entry.contentRect.width, height: entry.contentRect.height }),
    )
    observer.observe(host.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    setView(home)
  }, [w, h])
  useLayoutEffect(() => {
    if (bounds.width && bounds.height) onScale(scale)
  }, [scale, bounds, onScale])
  useLayoutEffect(() => {
    if (!frame) return
    const paint = (el: HTMLCanvasElement, b: ImageBitmap) => {
      el.width = b.width
      el.height = b.height
      el.getContext('2d')!.drawImage(b, 0, 0)
    }
    paint(canvas.current!, frame.image)
    paint(original.current!, frame.original)
  }, [frame])
  function local(e: { clientX: number; clientY: number }) {
    const r = host.current!.getBoundingClientRect()
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }
  }
  function zoom(factor: number, from = center, to = from) {
    setView((prev) => {
      const cur = constrain(prev),
        z = clamp(prev.z * factor, 1, 16)
      return constrain({
        x: to.x + ((cur.x - from.x) * z) / cur.z,
        y: to.y + ((cur.y - from.y) * z) / cur.z,
        z,
      })
    })
  }
  useEffect(() => {
    const node = host.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.055 : 0.0025)), local(e))
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  })
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = local(e)
    pointers.current.set(e.pointerId, p)
    start.current = p
    moved.current = pointers.current.size > 1
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const map = pointers.current,
      prev = map.get(e.pointerId)
    if (!prev) return
    const p = local(e)
    map.set(e.pointerId, p)
    if (distance(start.current, p) > 4) moved.current = true
    if (!moved.current) return
    const other = [...map.entries()].find(([id]) => id !== e.pointerId)?.[1]
    if (other)
      zoom(
        distance(other, p) / Math.max(1, distance(other, prev)),
        middle(other, prev),
        middle(other, p),
      )
    else zoom(1, prev, p)
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.delete(e.pointerId) || moved.current || !frame) return
    const p = local(e),
      now = performance.now()
    if (now - tap.current.at < 330 && distance(p, tap.current) < 30) {
      zoom(view.z > 1.05 ? 1 / view.z : 2.5, p)
      tap.current.at = 0
      return
    }
    tap.current = { at: now, ...p }
    pick(p)
  }
  function pick(p: Point) {
    if (!frame) return
    const ix = Math.floor((p.x - x + width / 2) / scale),
      iy = Math.floor((p.y - y + height / 2) / scale)
    if (!busy && ix >= 0 && ix < w && iy >= 0 && iy < h && s.tab === 'Vectorize') {
      const selected = frame.mask[iy * w + ix]
      if (paint) {
        const [r, g, b] = original.current!.getContext('2d')!.getImageData(ix, iy, 1, 1).data
        setPaint({
          ...paint,
          sample: { x: ix, y: iy, rgb: [r, g, b], tone: toneLabel(s.tones[selected]) },
        })
      }
      patch({ selected })
    }
  }
  const photo = paint?.view === 'Photo'
  const split = s.split && s.tab !== 'Original'
  const palette = colors(s)
  const narrow = bounds.width <= 580
  const compact =
    bounds.width < (palette.length + 1) * (narrow ? 46 : 84) + (narrow ? 6 : 22) ||
    s.tones.some((t) => toneLabel(t).length > (narrow ? 5 : 12))
  const focus = s.guide && s.view === 'Focus'
  return (
    <section className={'stage flex flex-col min-w-0 min-h-0' + (paint ? ' painting' : '')}>
      <div className="canvas-bar flex justify-between items-center">
        <div className="mode-switch flex items-center gap-2">
          {!paint && (
            <button
              className="soft split-button"
              title="Split view"
              aria-label="Split view"
              disabled={s.tab === 'Original'}
              aria-pressed={split}
              onClick={() => patch({ split: !s.split, divider: 50 })}
            >
              <Columns2 />
              <span>Split view</span>
            </button>
          )}
          <button
            className="soft paint-button"
            aria-label={paint ? 'Exit paint' : 'Paint'}
            title={paint ? 'Exit paint' : 'Paint'}
            aria-pressed={!!paint}
            onClick={() =>
              setPaint(
                paint
                  ? null
                  : {
                      view: s.tab === 'Original' ? 'Photo' : focus ? 'Focus' : 'Guide',
                      mirror: false,
                      grid: 0,
                    },
              )
            }
          >
            {paint ? <X /> : <Paintbrush />}
            <span>{paint ? 'Exit paint' : 'Paint'}</span>
          </button>
        </div>
        {paint && <PaintTools paint={paint} change={setPaint} />}
        <div className="flex items-center zoom">
          <button aria-label="Zoom out" onClick={() => zoom(0.8)} disabled={view.z === 1}>
            <Minus />
          </button>
          <span className="zoom-value">{Math.round(view.z * 100)}%</span>
          <button aria-label="Zoom in" onClick={() => zoom(1.25)} disabled={view.z === 16}>
            <Plus />
          </button>
          <button title="Reset view" aria-label="Reset view" onClick={() => setView(home)}>
            <Scan />
          </button>
        </div>
      </div>
      <div
        ref={host}
        className="viewport relative flex-1 overflow-clip"
        tabIndex={0}
        role="group"
        aria-label={
          paint
            ? 'Image. Plus and minus zoom, arrows pan, zero resets. Enter samples the centre.'
            : 'Image. Plus and minus zoom, arrows pan, zero resets.'
        }
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return
          const steps: Record<string, Point> = {
            ArrowRight: { x: -50, y: 0 },
            ArrowLeft: { x: 50, y: 0 },
            ArrowUp: { x: 0, y: 50 },
            ArrowDown: { x: 0, y: -50 },
          }
          if (e.key in steps) zoom(1, center, steps[e.key])
          else if (e.key === '+' || e.key === '=') zoom(1.25)
          else if (e.key === '-') zoom(0.8)
          else if (e.key === '0') setView(home)
          else if (e.key === 'Enter' && paint) pick(center)
          else return
          e.preventDefault()
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
      >
        <div
          className="artboard absolute"
          style={{
            width: w * fit,
            height: h * fit,
            transformOrigin: '0 0',
            transform:
              'translate3d(' +
              ((bounds.width - width) / 2 + x) +
              'px,' +
              ((bounds.height - height) / 2 + y) +
              'px,0) scale(' +
              view.z +
              ')',
          }}
        >
          <canvas ref={canvas} aria-label={s.tab + ' preview'} />
          <canvas
            ref={original}
            style={{
              visibility: split || photo ? 'visible' : 'hidden',
              clipPath: photo ? 'none' : 'inset(0 ' + (100 - divider) + '% 0 0)',
            }}
            aria-hidden
          />
          {paint && <PaintOverlay {...{ paint, w, h, scale }} />}
        </div>
        {split && (
          <div
            className="split-control absolute"
            style={{
              left: (bounds.width - width) / 2 + x,
              width,
              top: Math.max(0, (bounds.height - height) / 2 + y),
              height: Math.min(bounds.height, height),
            }}
          >
            <Divider
              value={divider}
              preview={setPendingSplit}
              change={(next) => {
                setPendingSplit(null)
                patch({ divider: next })
              }}
            />
          </div>
        )}
        {busy && (
          <div className="rendering" role="status">
            Processing…
          </div>
        )}
      </div>
      {paint && <Sampler sample={paint.sample} />}
      {s.tab === 'Vectorize' && (
        <div
          className={'chips flex items-center' + (compact ? ' compact' : '')}
          aria-label="Tone selection"
        >
          <button
            className="chip all"
            aria-pressed={!focus}
            onClick={() => {
              if (paint) setPaint({ ...paint, view: 'Guide' })
              patch({
                guide: true,
                view: 'Numbers',
                tones: s.tones.map((t) => ({ ...t, visible: true })),
              })
            }}
          >
            All
          </button>
          {compact ? (
            <>
              <i
                className="active-swatch"
                aria-hidden
                style={{ background: 'rgb(' + palette[s.selected] + ')' }}
              />
              <select
                aria-label="Select tone"
                value={s.selected}
                onChange={(e) => patch({ selected: +e.target.value })}
              >
                {s.tones.map((tone, i) => (
                  <option key={i} value={i}>
                    {i + 1} · {toneLabel(tone)}
                  </option>
                ))}
              </select>
            </>
          ) : (
            palette.map((c, i) => (
              <button
                className="chip"
                key={i}
                aria-pressed={s.selected === i}
                aria-label={'Select tone ' + (i + 1) + ' ' + toneLabel(s.tones[i])}
                style={{ '--chip': 'rgb(' + c + ')' } as CSSProperties}
                onClick={() => patch({ selected: i })}
              >
                <i>{s.selected === i && <Check size={14} />}</i>
                <span title={toneLabel(s.tones[i])}>{toneLabel(s.tones[i])}</span>
              </button>
            ))
          )}
        </div>
      )}
    </section>
  )
}
