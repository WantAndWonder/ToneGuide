export type Tab = 'Vectorize' | 'Edit' | 'Original'
export type Guide = 'Numbers' | 'Lines' | 'Focus'
export type Tone = { name: string; percent: number; visible: boolean }
export type Edits = {
  brightness: number
  contrast: number
  gamma: number
  blur: number
  stretch: boolean
  invert: boolean
  rotate: number
  left: number
  right: number
  top: number
  bottom: number
}
export type Settings = {
  version: 1
  tones: Tone[]
  stops: number[]
  palette: Palette
  custom?: string[]
  gradient: boolean
  tab: Tab
  guide: boolean
  view: Guide
  selected: number
  split: boolean
  divider: number
  density: number
  leaders: boolean
  edits: Edits
}
export type Palette = keyof typeof palettes
export const palettes = {
  Blue: ['#061b33', '#0d4380', '#146bca', '#409bff', '#8ec5ff', '#e3f1ff'],
  Violet: ['#180d2b', '#442282', '#6b38cb', '#9a64ff', '#c1a0ff', '#eee5ff'],
  Vivid: ['#17133d', '#5831ac', '#b531b5', '#fa5b90', '#ffab70', '#fff2aa'],
  Greyscale: ['#111114', '#434346', '#727275', '#a3a3a5', '#d1d1d2', '#fafaf9'],
  Warm: ['#26141c', '#68262c', '#ac4440', '#e37b43', '#ffb96b', '#fff1c3'],
  Cool: ['#101937', '#2f3e84', '#366dab', '#34abc2', '#7ddbd8', '#e9fff6'],
  'High contrast': ['#000000', '#182d61', '#196e98', '#57b7a8', '#f4dc5c', '#ffffff'],
}
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
export const defaults: Edits = {
  brightness: 0,
  contrast: 0,
  gamma: 1,
  blur: 2,
  stretch: false,
  invert: false,
  rotate: 0,
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
}
export function defaultStops(n: number) {
  // Power curve gives more room to distinguish the darker washes.
  return Array.from({ length: n - 1 }, (_, i) => Math.round(255 * ((i + 1) / n) ** 1.22))
}
export function moveStop(stops: number[], i: number, value: number) {
  const next = stops.slice()
  next[i] = clamp(Math.round(value), (stops[i - 1] ?? 0) + 1, (stops[i + 1] ?? 256) - 1)
  return next
}
export function makeTones(n: number): Tone[] {
  const percentages = [100, 50, 25, 10, 5, 0]
  return Array.from({ length: n }, (_, i) => {
    const x = (i * 5) / (n - 1),
      j = Math.floor(x)
    const percent = Math.round(
      percentages[j] + ((percentages[j + 1] ?? 0) - percentages[j]) * (x - j),
    )
    return { name: i === 0 ? 'BLK' : i === n - 1 ? 'SKIN' : percent + '%', percent, visible: true }
  })
}
export const initial = (): Settings => ({
  version: 1,
  tones: makeTones(6),
  stops: defaultStops(6),
  palette: 'Blue',
  gradient: true,
  guide: true,
  view: 'Numbers',
  tab: 'Vectorize',
  selected: 0,
  split: false,
  divider: 50,
  density: 32,
  leaders: true,
  edits: { ...defaults },
})
export const toneLabel = (t: Tone) => t.name.trim() || t.percent + '%'
export const hexColor = (rgb: number[]) =>
  '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('')
export function colors(s: Settings) {
  if (s.gradient && s.custom)
    return s.custom.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)))
  const base = palettes[s.gradient ? s.palette : 'Greyscale']
  return s.tones.map((_, i) => {
    const x = (i * 5) / (s.tones.length - 1),
      k = Math.floor(x)
    return [1, 3, 5].map((j) => {
      const a = parseInt(base[k].slice(j, j + 2), 16)
      const b = parseInt(base[Math.min(5, k + 1)].slice(j, j + 2), 16)
      return Math.round(a + (b - a) * (x - k))
    })
  })
}
// Treat imported JSON as untrusted. Only copy known scalar values.
export function readSettings(raw: string): Settings {
  const data = JSON.parse(raw)
  const fail = (): never => {
    throw Error('Choose a valid ToneGuide v1 settings file.')
  }
  const check = (x: unknown, min: number, max: number, integer = true) => {
    if (
      typeof x !== 'number' ||
      !Number.isFinite(x) ||
      x < min ||
      x > max ||
      (integer && !Number.isInteger(x))
    )
      return fail()
    return x
  }
  const flag = (v: unknown) => (typeof v === 'boolean' ? v : fail())
  if (
    data?.version !== 1 ||
    !Array.isArray(data.tones) ||
    !Array.isArray(data.stops) ||
    !data.edits ||
    !['Vectorize', 'Edit', 'Original'].includes(data.tab) ||
    !['Numbers', 'Lines', 'Focus'].includes(data.view) ||
    typeof data.palette !== 'string' ||
    !Object.hasOwn(palettes, data.palette)
  )
    fail()
  const n = check(data.tones.length, 2, 12)
  if (data.stops.length !== n - 1) fail()
  const stops = data.stops.map((x: unknown, i: number) =>
    check(x, i === 0 ? 1 : data.stops[i - 1] + 1, 255),
  )
  const tones = data.tones.map((t: Tone) => {
    if (typeof t?.name !== 'string' || t.name.length > 20) return fail()
    return { name: t.name, percent: check(t.percent, 0, 100, false), visible: flag(t.visible) }
  })
  if (
    data.custom !== undefined &&
    (!Array.isArray(data.custom) ||
      data.custom.length !== n ||
      data.custom.some((v: unknown) => typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)))
  )
    fail()
  const e = data.edits
  const edits: Edits = {
    rotate: check(e.rotate, 0, 3),
    brightness: check(e.brightness, -100, 100),
    contrast: check(e.contrast, -100, 100),
    gamma: check(e.gamma, 0.2, 3, false),
    blur: check(e.blur, 0, 5),
    stretch: flag(e.stretch),
    invert: flag(e.invert),
    left: check(e.left, 0, 49),
    right: check(e.right, 0, 49),
    top: check(e.top, 0, 49),
    bottom: check(e.bottom, 0, 49),
  }
  return {
    version: 1,
    tones,
    stops,
    edits,
    tab: data.tab,
    guide: flag(data.guide),
    gradient: flag(data.gradient),
    palette: data.palette,
    ...(data.custom ? { custom: data.custom } : {}),
    split: flag(data.split),
    view: data.view,
    selected: check(data.selected, 0, n - 1),
    density: check(data.density, 1, 100),
    divider: check(data.divider, 0, 100, false),
    leaders: flag(data.leaders),
  }
}
