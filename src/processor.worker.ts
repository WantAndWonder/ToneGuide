import { vectorMap, type Layers } from './lib/svg'
import { adjust, dilate, edges, fit, geometry, quantize } from './lib/pixels'
import { components, drawLabels, placeLabels, type Region } from './lib/labels'
import { colors, defaults, type Settings } from './lib/settings'
import type { Request, Reply } from './lib/messages'

const send = (m: Reply, transfer: Transferable[] = []) => self.postMessage(m, { transfer })
const progress = (value: number) => send({ type: 'progress', value })
function surface(w: number, h: number) {
  const canvas = new OffscreenCanvas(w, h)
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
  if (!ctx) throw Error('Canvas unavailable')
  return ctx
}
let source: OffscreenCanvas
async function load({ file, sample, restored }: Extract<Request, { type: 'load' }>) {
  progress(12)
  const bitmap = await createImageBitmap(file)
  const original = { width: bitmap.width, height: bitmap.height }
  const { width, height } = fit(bitmap.width, bitmap.height)
  progress(45)
  const ctx = surface(width, height)
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  // Re-light the built-in art with a soft radial falloff. Never applied to imports.
  if (sample) {
    const cx = width * ({ muse: 0.45, rose: 0.55, tiger: 0.6 }[sample] ?? 0.5)
    const wash = ctx.createRadialGradient(
      cx,
      height * 0.42,
      width * 0.15,
      cx,
      height * 0.42,
      width * 0.76,
    )
    wash.addColorStop(0, 'rgba(0,0,0,0)')
    wash.addColorStop(1, 'rgba(0,0,0,.43)')
    ctx.fillStyle = wash
    ctx.fillRect(0, 0, width, height)
  }
  source = ctx.canvas
  const size = fit(width, height, 144)
  const thumb = surface(size.width, size.height)
  thumb.drawImage(source, 0, 0, size.width, size.height)
  progress(70)
  const preview = await thumb.canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 })
  const working = restored ? file : await source.convertToBlob()
  send({ type: 'ready', source: { file: working, width, height, original, thumb: preview } })
}

type Base = { raw: OffscreenCanvas; values: Uint8Array; key: string }
type Bands = { ids: Uint8Array; regions: Region[]; key: string }
let base: Base | undefined, bands: Bands | undefined
let displayed:
  | {
      image: OffscreenCanvas
      raw: OffscreenCanvas
      ids: Uint8Array
      s: Settings
      regions: Region[]
      scale: number
    }
  | undefined
function prepare(s: Settings, mirror: boolean) {
  const edits = s.tab === 'Original' ? defaults : s.edits
  const key = JSON.stringify([edits, mirror])
  if (base?.key === key) return base
  const { x, y, width: w, height: h } = geometry(source.width, source.height, edits)
  const ctx = surface(w, h)
  if (mirror) {
    ctx.translate(w, 0)
    ctx.scale(-1, 1)
  }
  ctx.translate(-x, -y)
  const rot = edits.rotate
  ctx.translate([0, source.height, source.width, 0][rot], [0, 0, source.height, source.width][rot])
  ctx.rotate((rot * Math.PI) / 2)
  ctx.drawImage(source, 0, 0)
  const raw = ctx.canvas
  const pixels = ctx.getImageData(0, 0, w, h)
  if (edits.blur) {
    // Separable box blur with clamped borders, independent of Canvas filter support.
    const r = edits.blur,
      step = r * 2 + 1
    const tmp = new Uint8ClampedArray(pixels.data.length)
    for (const horizontal of [true, false]) {
      const outer = horizontal ? h : w,
        inner = horizontal ? w : h
      const a = horizontal ? w * 4 : 4,
        b = horizontal ? 4 : w * 4
      const input = horizontal ? pixels.data : tmp,
        output = horizontal ? tmp : pixels.data
      for (let i = 0; i < outer; i++)
        for (let c = 0; c < 3; c++) {
          let sum = 0
          const offset = i * a + c
          for (let k = -r; k <= r; k++)
            sum += input[offset + Math.min(inner - 1, Math.max(0, k)) * b]
          for (let j = 0; j < inner; j++) {
            output[offset + j * b] = sum / step
            sum +=
              input[offset + Math.min(inner - 1, j + r + 1) * b] -
              input[offset + Math.max(0, j - r) * b]
          }
        }
    }
  }
  base = { raw, values: adjust(pixels, edits), key }
  return base
}
function layers(
  ids: Uint8Array,
  s: Settings,
  w: number,
  h: number,
  scale: number,
  kind: 'guide' | 'bands' | 'stencil',
  regions: Region[] = [],
): Layers {
  const table = colors(s)
  const guide = s.guide && kind === 'guide'
  const stencil = kind === 'stencil',
    lines = guide && s.view === 'Lines'
  const neutral = [135, 135, 139]
  const palette = table.map((rgb, i) =>
    guide && s.view === 'Focus'
      ? i === s.selected
        ? [255, 108, 19]
        : neutral
      : kind === 'guide' && !s.tones[i].visible
        ? neutral
        : rgb,
  )
  const edge = lines || stencil ? edges(ids, w) : null
  const radius = Math.max(0, Math.round((stencil ? Math.max(w, h) / 1700 : 0.52 / scale) - 0.5))
  const stroke = edge && dilate(edge, w, radius),
    halo = lines && edge ? dilate(edge, w, radius + Math.max(1, Math.round(0.95 / scale))) : null

  const font = Math.max(2, 12 / scale)
  const placements =
    guide && (s.view === 'Numbers' || (lines && s.leaders))
      ? placeLabels(
          regions,
          s.tones,
          w,
          h,
          font,
          lines
            ? 12
            : Math.max(1, Math.round(s.density * Math.min(1, (w * h) / (font * font * 2200)))),
          lines,
        )
      : []
  return { palette, stroke, halo, stencil, placements, font }
}
function paint(
  ids: Uint8Array,
  s: Settings,
  w: number,
  h: number,
  scale: number,
  kind: 'guide' | 'bands' | 'stencil',
  regions: Region[] = [],
) {
  const ctx = surface(w, h)
  const img = ctx.createImageData(w, h),
    data = img.data

  const { palette, stroke, halo, stencil, placements, font } = layers(
    ids,
    s,
    w,
    h,
    scale,
    kind,
    regions,
  )
  const dark = [12, 12, 17],
    light = [255, 255, 255],
    black = [0, 0, 0]
  for (let i = 0, j = 0; i < ids.length; i++, j += 4) {
    const rgb = stencil
      ? stroke?.[i]
        ? black
        : light
      : stroke?.[i]
        ? light
        : halo && halo[i]
          ? dark
          : palette[ids[i]]
    data[j] = rgb[0]
    data[j + 1] = rgb[1]
    data[j + 2] = rgb[2]
    data[j + 3] = 255
  }
  ctx.putImageData(img, 0, 0)

  if (placements.length) drawLabels(ctx, placements, font)
  return ctx.canvas
}
type Job = Extract<Request, { type: 'render' }>
let latest = 0
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
// Yield between expensive stages. New requests invalidate work before the next stage.
async function render({ s, id, scale, mirror }: Job) {
  latest = id
  await pause()
  if (id !== latest) return
  const { raw, values, key } = prepare(s, mirror)
  const { width: w, height: h } = raw
  await pause()
  if (id !== latest) return
  const bandKey = key + '|' + s.stops.join(',')
  if (bands?.key !== bandKey) {
    const ids = quantize(values, s.stops)
    bands = { ids, regions: components(ids, w, h), key: bandKey }
  }
  await pause()
  if (id !== latest) return
  const { ids, regions } = bands
  let image: OffscreenCanvas
  if (s.tab === 'Original') image = raw
  else if (s.tab === 'Edit') {
    const ctx = surface(w, h),
      img = ctx.createImageData(w, h)
    for (let i = 0, j = 0; i < values.length; i++, j += 4) {
      img.data[j] = img.data[j + 1] = img.data[j + 2] = values[i]
      img.data[j + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    image = ctx.canvas
  } else image = paint(ids, s, w, h, scale, 'guide', regions)
  const bitmap = await createImageBitmap(image),
    original = await createImageBitmap(raw)
  if (id !== latest) {
    bitmap.close()
    original.close()
    return
  }
  displayed = { image, raw, s, ids, regions, scale }
  const mask = ids.slice()
  send({ type: 'frame', id, image: bitmap, original, mask }, [bitmap, original, mask.buffer])
}
async function processMessage(m: Request) {
  if (m.type === 'load') return load(m)
  if (m.type === 'render') return render(m)
  if (!displayed) throw Error('Wait for a preview first.')
  const { image, raw, s, ids } = displayed
  const { width: w, height: h } = image
  if (m.format === 'svg') {
    const options = layers(ids, s, w, h, displayed.scale, m.kind, displayed.regions)
    send({ type: 'svg', kind: m.kind, file: vectorMap(ids, w, h, options) })
    return
  }
  let result = image
  if (m.kind !== 'guide') result = paint(ids, s, w, h, 1, m.kind)
  else if (m.split !== null) {
    const ctx = surface(w, h)
    ctx.drawImage(image, 0, 0)
    ctx.beginPath()
    ctx.rect(0, 0, Math.round((w * m.split) / 100), h)
    ctx.clip()
    ctx.drawImage(raw, 0, 0)
    result = ctx.canvas
  }
  send({ type: 'png', kind: m.kind, file: await result.convertToBlob() })
}
self.onmessage = (e: MessageEvent<Request>) => {
  processMessage(e.data).catch(() =>
    send({
      type: 'error',
      message:
        e.data.type === 'load'
          ? 'Cannot decode this image. Try JPG, PNG or WebP. HEIC needs browser support.'
          : 'Could not finish processing. Try a smaller picture or reload the project.',
    }),
  )
}
