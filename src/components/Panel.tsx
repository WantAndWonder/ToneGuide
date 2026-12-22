import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  Focus,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  X,
  Hash,
  Spline,
  Scan,
  Check,
} from 'lucide-react'
import type { Controls } from './Stage'
import {
  colors,
  hexColor,
  defaultStops,
  defaults,
  makeTones,
  moveStop,
  palettes,
  toneLabel,
  type Edits,
  type Tone,
} from '../lib/settings'
import type { Source } from '../lib/messages'

function Range({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix = '',
}: {
  label: string
  value: number
  onChange: (n: number) => void
  min: number
  max: number
  step?: number
  suffix?: string
}) {
  return (
    <div className="range grid items-center">
      <span>{label}</span>
      <output>
        {value}
        {suffix}
      </output>
      <div
        className="range-track"
        style={{ '--fill': (100 * (value - min)) / (max - min) + '%' } as CSSProperties}
      >
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          aria-valuetext={value + suffix}
          value={value}
          onChange={(e) => onChange(+e.target.value)}
        />
      </div>
    </div>
  )
}
function Toggle({ label, on, change }: { label: string; on: boolean; change: () => void }) {
  return (
    <button
      className="toggle flex w-full justify-between items-center"
      role="switch"
      aria-checked={on}
      onClick={change}
    >
      {label}
      <span />
    </button>
  )
}
// A calibrated data axis. Each sample is the exact grey level at its stop.
const levels = (
  <svg
    aria-hidden
    viewBox="0 0 256 16"
    preserveAspectRatio="none"
    width={256}
    height={16}
    shapeRendering="crispEdges"
  >
    {Array.from({ length: 256 }, (_, i) => (
      <rect key={i} x={i} width={1} height={16} fill={`rgb(${i} ${i} ${i})`} />
    ))}
  </svg>
)
function Stops({ s, patch }: Controls) {
  const active = useRef<number | null>(null)
  const [current, setCurrent] = useState(0)
  const selected = Math.min(current, s.stops.length - 1)
  const update = (i: number, n: number) => patch({ stops: moveStop(s.stops, i, n) })
  function value(element: HTMLElement, x: number) {
    const rect = element.getBoundingClientRect()
    return Math.round(((x - rect.left) * 255) / rect.width)
  }
  return (
    <details className="thresholds">
      <summary>
        Band thresholds <ChevronDown />
      </summary>
      <div
        className="stops relative"
        onPointerDown={(e) => {
          const n = value(e.currentTarget, e.clientX)
          const i = s.stops.reduce(
            (k, v, j) => (Math.abs(v - n) < Math.abs(s.stops[k] - n) ? j : k),
            0,
          )
          setCurrent(i)
          active.current = i
          e.currentTarget.setPointerCapture(e.pointerId)
          update(i, n)
        }}
        onPointerMove={(e) => {
          if (active.current !== null && e.currentTarget.hasPointerCapture(e.pointerId))
            update(active.current, value(e.currentTarget, e.clientX))
        }}
        onLostPointerCapture={() => (active.current = null)}
      >
        {levels}
        {s.stops.map((v, i) => (
          <span
            role="slider"
            tabIndex={0}
            key={i}
            onFocus={() => setCurrent(i)}
            data-selected={i === selected}
            aria-label={'Threshold ' + (i + 1)}
            aria-valuemin={(s.stops[i - 1] ?? 0) + 1}
            aria-valuemax={(s.stops[i + 1] ?? 256) - 1}
            aria-valuenow={v}
            style={{ left: (100 * v) / 255 + '%' }}
            onKeyDown={(e) => {
              const next: Record<string, number> = {
                ArrowLeft: v - 1,
                ArrowRight: v + 1,
                ArrowUp: v + 1,
                ArrowDown: v - 1,
                Home: 1,
                End: 255,
              }
              if (e.key in next) {
                e.preventDefault()
                update(i, next[e.key])
              }
            }}
          ></span>
        ))}
      </div>
      <div className="stop-controls flex items-center gap-1">
        <select
          value={selected}
          aria-label="Band boundary"
          onChange={(e) => setCurrent(+e.target.value)}
        >
          {s.stops.map((_, i) => (
            <option value={i} key={i}>
              Stop {i + 1}
            </option>
          ))}
        </select>
        <button
          aria-label="Decrease threshold"
          onClick={() => update(selected, s.stops[selected] - 1)}
        >
          −
        </button>
        <output>{s.stops[selected]}</output>
        <button
          aria-label="Increase threshold"
          onClick={() => update(selected, s.stops[selected] + 1)}
        >
          +
        </button>
        <button
          className="text-action ml-auto"
          aria-label="Reset thresholds"
          onClick={() => patch({ stops: defaultStops(s.tones.length) })}
        >
          <RotateCcw />
          Reset
        </button>
      </div>
    </details>
  )
}
function Percent({
  tone,
  index,
  update,
}: {
  tone: Tone
  index: number
  update: (t: Partial<Tone>) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const invalid =
    draft !== null && (!draft.trim() || !Number.isFinite(+draft) || +draft < 0 || +draft > 100)
  return (
    <label className="percent">
      <input
        type="number"
        aria-label={'Tone ' + (index + 1) + ' percentage'}
        aria-invalid={invalid}
        title="Value from 0 to 100"
        min={0}
        max={100}
        step="any"
        inputMode="decimal"
        value={draft ?? tone.percent}
        onBlur={() => setDraft(null)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onChange={(e) => {
          const value = e.target.value
          setDraft(value)
          if (value && Number.isFinite(+value) && +value >= 0 && +value <= 100)
            update({
              percent: +value,
              ...(tone.name === tone.percent + '%' ? { name: +value + '%' } : {}),
            })
        }}
      />
      %{invalid && <span role="alert">Use 0–100</span>}
    </label>
  )
}
function ToneList({ s, patch }: Controls) {
  const palette = colors(s)
  const duplicate = new Set(s.tones.map((t) => t.percent)).size < s.tones.length
  return (
    <div className="tone-section section">
      <div className="flex justify-between items-center">
        <h3>Tones</h3>
        <button className="text-action" onClick={() => patch({ tones: makeTones(s.tones.length) })}>
          <RotateCcw />
          Reset tones
        </button>
      </div>
      {duplicate && (
        <p className="warning" role="status">
          Two or more tones share a percentage. Check your values before exporting.
        </p>
      )}
      {s.tones.map((t, i) => {
        const update = (v: Partial<Tone>) =>
          patch({ tones: s.tones.map((tone, j) => (j === i ? { ...tone, ...v } : tone)) })
        const focus = s.guide && s.view === 'Focus' && s.selected === i
        return (
          <div
            className={'tone-row ' + (s.selected === i ? 'selected' : '')}
            key={i}
            onClick={(e) => {
              if (!(e.target as HTMLElement).closest('button')) patch({ selected: i })
            }}
          >
            <button
              aria-label={'Pick tone ' + (i + 1)}
              aria-pressed={s.selected === i}
              onClick={() => patch({ selected: i })}
            >
              <i style={{ background: 'rgb(' + palette[i] + ')' }}>
                {s.selected === i && <Check size={15} />}
              </i>
            </button>
            <input
              aria-label={'Tone ' + (i + 1) + ' name'}
              maxLength={20}
              value={t.name}
              placeholder={t.percent + '%'}
              onChange={(e) => update({ name: e.target.value })}
            />
            <Percent tone={t} index={i} update={update} />
            <button
              title={t.visible ? 'Hide tone' : 'Show tone'}
              aria-label={(t.visible ? 'Hide ' : 'Show ') + toneLabel(t)}
              onClick={() => {
                update({ visible: !t.visible })
                if (s.view === 'Focus') patch({ view: 'Numbers' })
              }}
            >
              {t.visible ? <Eye /> : <EyeOff />}
            </button>
            <button
              title="Isolate tone"
              aria-label={'Isolate tone ' + (i + 1)}
              aria-pressed={focus}
              onClick={() => patch({ selected: i, guide: true, view: focus ? 'Numbers' : 'Focus' })}
            >
              <Focus />
            </button>
          </div>
        )
      })}
    </div>
  )
}
function Vectorize({ s, patch }: Controls) {
  function divisions(n: number) {
    patch({
      custom: undefined,
      tones: makeTones(n),
      stops: defaultStops(n),
      selected: Math.min(n - 1, s.selected),
    })
  }
  return (
    <>
      <div className="section">
        <Range
          label="Tonal divisions"
          value={s.tones.length}
          min={2}
          max={12}
          onChange={divisions}
        />
        <div className="segmented">
          {['Recommended', 'Gradient map'].map((v, i) => (
            <button
              key={v}
              aria-pressed={s.gradient === !!i}
              onClick={() => patch({ gradient: !!i })}
            >
              {v}
            </button>
          ))}
        </div>
        <label className="palette flex justify-between items-center">
          Palette
          <span className="flex">
            {colors(s).map((c, i) => (
              <i key={i} style={{ background: 'rgb(' + c + ')' }} />
            ))}
          </span>
          <select
            aria-label="Palette"
            value={!s.gradient ? 'Greyscale' : s.custom ? 'Custom' : s.palette}
            onChange={(e) =>
              patch({
                gradient: true,
                custom: undefined,
                palette: e.target.value as keyof typeof palettes,
              })
            }
          >
            {s.gradient && s.custom && <option disabled>Custom</option>}
            {Object.keys(palettes).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <details>
          <summary>
            Custom colours <ChevronDown />
          </summary>
          <div className="colour-grid">
            {colors(s).map((rgb, i) => (
              <label key={i}>
                <input
                  type="color"
                  aria-label={'Tone ' + (i + 1) + ' colour'}
                  value={hexColor(rgb)}
                  onChange={(e) => {
                    const custom = colors(s).map(hexColor)
                    custom[i] = e.target.value
                    patch({ custom, gradient: true })
                  }}
                />
                <span className="min-w-0">
                  <span className="block truncate">{toneLabel(s.tones[i])}</span>
                  <code>{hexColor(rgb).toUpperCase()}</code>
                </span>
              </label>
            ))}
          </div>
          <p>Choose a preset to reset colours. Changing divisions also resets custom colours.</p>
        </details>
        <Stops s={s} patch={patch} />
      </div>
      <div className="section guide">
        <Toggle label="Tone Guide" on={s.guide} change={() => patch({ guide: !s.guide })} />
        {s.guide && (
          <>
            <div className="segmented">
              {(
                [
                  ['Numbers', Hash],
                  ['Lines', Spline],
                  ['Focus', Scan],
                ] as const
              ).map(([v, Icon]) => (
                <button key={v} aria-pressed={s.view === v} onClick={() => patch({ view: v })}>
                  <Icon />
                  {v}
                </button>
              ))}
            </div>
            {s.view === 'Numbers' && (
              <Range
                label="Label density"
                value={s.density}
                min={1}
                max={100}
                onChange={(density) => patch({ density })}
              />
            )}
            {s.view === 'Lines' && (
              <Toggle
                label="Leader labels"
                on={s.leaders}
                change={() => patch({ leaders: !s.leaders })}
              />
            )}
            {s.view === 'Focus' && (
              <p>
                Orange marks <strong>{toneLabel(s.tones[s.selected])}</strong>. Tap the image or a
                tone to change it.
              </p>
            )}
          </>
        )}
      </div>
      <ToneList s={s} patch={patch} />
    </>
  )
}
function Edit({ s, patch }: Controls) {
  const e = s.edits
  const edit = (v: Partial<Edits>) => patch({ edits: { ...e, ...v } })
  return (
    <>
      <div className="section">
        <div className="flex justify-between items-center">
          <h3>Adjust values</h3>
          <button className="text-action" onClick={() => patch({ edits: { ...defaults } })}>
            <RotateCcw />
            Reset edits
          </button>
        </div>
        {(
          [
            ['brightness', -100, 100, 1],
            ['contrast', -100, 100, 1],
            ['gamma', 0.2, 3, 0.05],
            ['blur', 0, 5, 1],
          ] as const
        ).map(([k, min, max, step]) => (
          <Range
            label={k[0].toUpperCase() + k.slice(1)}
            key={k}
            min={min}
            max={max}
            step={step}
            value={e[k]}
            onChange={(v) => edit({ [k]: v })}
          />
        ))}
        <Toggle
          label="Stretch contrast"
          on={e.stretch}
          change={() => edit({ stretch: !e.stretch })}
        />
        <Toggle label="Invert" on={e.invert} change={() => edit({ invert: !e.invert })} />
      </div>
      <div className="section">
        <div className="flex justify-between items-center">
          <h3>Crop edges</h3>
          <button
            className="text-action"
            onClick={() =>
              edit({
                rotate: (e.rotate + 1) % 4,
                top: e.left,
                right: e.top,
                bottom: e.right,
                left: e.bottom,
              })
            }
          >
            <RotateCw />
            Rotate 90°
          </button>
        </div>
        {(['left', 'right', 'top', 'bottom'] as const).map((k) => (
          <Range
            key={k}
            label={k[0].toUpperCase() + k.slice(1)}
            min={0}
            max={49}
            value={e[k]}
            suffix="%"
            onChange={(v) => edit({ [k]: v })}
          />
        ))}
      </div>
      <button className="primary w-full" onClick={() => patch({ tab: 'Vectorize' })}>
        Return to Vectorize
      </button>
    </>
  )
}
type Props = Controls & { source: Source; clear: () => void; children: ReactNode }
export function Panel({ s, patch, source, clear, children }: Props) {
  const [open, setOpen] = useState(true),
    [snap, setSnap] = useState(1)
  const scroll = useRef<HTMLDivElement>(null),
    start = useRef(0)
  return (
    <>
      <button className="tablet-toggle soft" aria-expanded={open} onClick={() => setOpen(!open)}>
        <SlidersHorizontal />
        Tools
      </button>
      <aside className={'panel snap-' + snap + (open ? ' open' : '')} aria-label="Tools">
        <button
          className="handle"
          aria-label={snap === 2 ? 'Collapse tools' : 'Expand tools'}
          aria-expanded={snap !== 0}
          onClick={() => setSnap((snap + 1) % 3)}
          onPointerDown={(e) => {
            start.current = e.clientY
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerUp={(e) => {
            const diff = e.clientY - start.current
            if (Math.abs(diff) > 18) {
              setSnap(Math.min(2, Math.max(0, snap - Math.sign(diff))))
              start.current = -1
            }
          }}
          onClickCapture={(e) => {
            if (start.current === -1) {
              e.stopPropagation()
              start.current = 0
            }
          }}
        >
          <span />
          {snap === 2 ? <ChevronDown /> : <ChevronUp />}
        </button>
        <div className="tabs flex">
          {(['Vectorize', 'Edit', 'Original'] as const).map((tab) => (
            <button
              key={tab}
              aria-pressed={s.tab === tab}
              onClick={() => {
                patch({ tab })
                if (snap === 0) setSnap(1)
                scroll.current?.scrollTo(0, 0)
              }}
            >
              {tab}
            </button>
          ))}
          <button className="close-panel" aria-label="Close tools" onClick={() => setOpen(false)}>
            <X />
          </button>
        </div>
        <div ref={scroll} className="panel-scroll">
          {s.tab === 'Vectorize' ? (
            <Vectorize s={s} patch={patch} />
          ) : s.tab === 'Edit' ? (
            <Edit s={s} patch={patch} />
          ) : (
            <div className="section">
              <h3>Original photo</h3>
              <p>Viewing the full reference. Return to Vectorize to see your edits.</p>
              <p>
                Original • {source.original.width} × {source.original.height} px
                <br />
                Working copy • {source.width} × {source.height} px
              </p>
            </div>
          )}
          <div className="section settings-actions">
            {children}
            <button
              className="danger"
              aria-description="Permanently removes this project after confirmation."
              onClick={clear}
            >
              <Trash2 />
              Clear project
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
