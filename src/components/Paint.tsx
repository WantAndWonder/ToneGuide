import { useEffect, useState } from 'react'
import { FlipHorizontal2, Grid3X3, Pipette, Sun } from 'lucide-react'
import { hexColor } from '../lib/settings'
import { luminance } from '../lib/pixels'

const views = ['Photo', 'Guide', 'Focus'] as const
type Sample = { x: number; y: number; rgb: number[]; tone: string }
export type PaintMode = {
  view: (typeof views)[number]
  mirror: boolean
  grid: number
  sample?: Sample
}
function Awake() {
  const [enabled, setEnabled] = useState(false)
  const [problem, setProblem] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let disposed = false,
      lock: WakeLockSentinel | undefined,
      pending = false
    const fail = () => {
      if (!disposed) {
        setEnabled(false)
        setProblem(true)
      }
    }
    const acquire = async () => {
      if (document.hidden || disposed || pending || (lock && !lock.released)) return
      pending = true
      try {
        const sentinel = await navigator.wakeLock.request('screen')
        if (disposed || document.hidden) {
          await sentinel.release()
          return
        }
        lock = sentinel
        lock.addEventListener('release', () => {
          if (!document.hidden && sentinel === lock) fail()
        })
      } catch {
        fail()
      } finally {
        pending = false
      }
    }
    void acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', acquire)
      void lock?.release()
    }
  }, [enabled])
  return (
    <>
      <button
        className="soft"
        title="Keep awake"
        aria-label="Keep awake"
        aria-pressed={enabled}
        onClick={() => {
          setProblem(false)
          setEnabled(!enabled)
        }}
      >
        <Sun />
        <span>Keep awake</span>
      </button>
      {problem && (
        <div className="notice" role="status">
          This device could not keep the screen awake.
          <button onClick={() => setProblem(false)}>OK</button>
        </div>
      )}
    </>
  )
}
export function PaintTools({
  paint,
  change,
}: {
  paint: PaintMode
  change: (p: PaintMode) => void
}) {
  return (
    <div className="paint-tools flex items-center">
      <div className="segmented">
        {views.map((view) => (
          <button
            key={view}
            aria-pressed={view === paint.view}
            onClick={() => change({ ...paint, view })}
          >
            {view}
          </button>
        ))}
      </div>
      <label className="soft paint-grid" title="Transfer grid">
        <Grid3X3 size={18} />
        <select
          aria-label="Transfer grid"
          value={paint.grid}
          onChange={(e) => change({ ...paint, grid: +e.target.value })}
        >
          <option value={0}>Grid off</option>
          {[3, 4, 5, 6, 8, 10, 12].map((n) => (
            <option key={n} value={n}>
              Grid {n}
            </option>
          ))}
        </select>
      </label>
      <button
        className="soft"
        aria-label="Mirror"
        title="Mirror"
        aria-pressed={paint.mirror}
        onClick={() => change({ ...paint, mirror: !paint.mirror, sample: undefined })}
      >
        <FlipHorizontal2 />
        <span>Mirror</span>
      </button>
      {'wakeLock' in navigator && <Awake />}
    </div>
  )
}
export function PaintOverlay({
  paint,
  w,
  h,
  scale,
}: {
  paint: PaintMode
  w: number
  h: number
  scale: number
}) {
  const { grid, sample } = paint
  const step = Math.max(w, h) / grid
  let path = ''
  for (let i = 1; i < grid; i++) {
    const k = i * step
    if (k < w) path += 'M' + k + ' 0V' + h
    if (k < h) path += 'M0 ' + k + 'H' + w
  }
  return (
    <svg
      className="absolute inset-0"
      aria-hidden
      width="100%"
      height="100%"
      viewBox={`0 0 ${w} ${h}`}
      fill="none"
    >
      {grid > 0 && (
        <g opacity={0.72}>
          <path stroke="black" strokeWidth={2.4 / scale} d={path} />
          <path stroke="white" strokeWidth={1 / scale} d={path} />
        </g>
      )}
      {sample && (
        <g transform={`translate(${sample.x + 0.5} ${sample.y + 0.5})`}>
          <circle stroke="black" r={8 / scale} strokeWidth={4 / scale} />
          <circle stroke="white" r={8 / scale} strokeWidth={2 / scale} />
        </g>
      )}
    </svg>
  )
}
export function Sampler({ sample }: { sample?: Sample }) {
  return (
    <div className="sampler flex justify-center items-center gap-2" role="status">
      {sample ? (
        <>
          <i style={{ background: hexColor(sample.rgb) }} />
          <code>{hexColor(sample.rgb).toUpperCase()}</code>
          <span>
            Value{' '}
            <output>
              {(luminance(sample.rgb[0], sample.rgb[1], sample.rgb[2]) / 25.5).toFixed(1)}/10
            </output>
          </span>
          <span className="truncate">{sample.tone}</span>
        </>
      ) : (
        <>
          <Pipette size={16} />
          Tap the image for photo colour and value
        </>
      )}
    </div>
  )
}
