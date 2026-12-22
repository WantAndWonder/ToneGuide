import { fit } from './pixels'
import { clamp, toneLabel, type Tone } from './settings'

export type Region = { x: number; y: number; area: number; band: number; radius: number }
export type Placement = {
  region: Region
  x: number
  y: number
  width: number
  height: number
  leader: boolean
  text: string
}
export function components(mask: Uint8Array, w: number, h: number) {
  const { width, height } = fit(w, h, 512)
  const N = width * height,
    sx = w / width,
    sy = h / height
  const grid = new Uint8Array(N),
    seen = new Uint8Array(N),
    queue = new Int32Array(N)
  const dist = new Uint16Array(N)
  for (let i = 0; i < N; i++) {
    grid[i] =
      mask[
        Math.floor((Math.floor(i / width) + 0.5) * sy) * w + Math.floor(((i % width) + 0.5) * sx)
      ]
  }
  // Manhattan distance to the nearest edge, to avoid anchoring in holes or on a thin rim.
  for (let i = 0; i < N; i++) {
    if (i < width || i % width === 0 || grid[i] !== grid[i - 1] || grid[i] !== grid[i - width])
      continue
    dist[i] = 1 + Math.min(dist[i - 1], dist[i - width])
  }
  for (let i = N - 1; i >= 0; i--) {
    if (
      i >= N - width ||
      (i + 1) % width === 0 ||
      grid[i] !== grid[i + 1] ||
      grid[i] !== grid[i + width]
    )
      dist[i] = 0
    else dist[i] = Math.min(dist[i], 1 + dist[i + 1], 1 + dist[i + width])
  }
  const out: Region[] = []
  for (let start = 0; start < N; start++) {
    if (seen[start]) continue
    let size = 1,
      sumX = 0,
      sumY = 0
    queue[0] = start
    seen[start] = 1
    const band = grid[start]
    function add(i: number) {
      if (!seen[i] && grid[i] === band) {
        seen[i] = 1
        queue[size++] = i
      }
    }
    for (let j = 0; j < size; j++) {
      const i = queue[j],
        x = i % width
      sumX += x
      sumY += Math.floor(i / width)
      if (x) add(i - 1)
      if (x < width - 1) add(i + 1)
      if (i >= width) add(i - width)
      if (i < N - width) add(i + width)
    }
    if (size < Math.max(4, N * 0.00005)) continue
    let best = start,
      score = Infinity
    for (let j = 0; j < size; j++) {
      const i = queue[j]
      const cost =
        ((i % width) - sumX / size) ** 2 +
        (Math.floor(i / width) - sumY / size) ** 2 -
        0.85 * dist[i] ** 2
      if (cost < score) {
        best = i
        score = cost
      }
    }
    out.push({
      x: ((best % width) + 0.5) * sx,
      y: (Math.floor(best / width) + 0.5) * sy,
      area: size * sx * sy,
      band,
      radius: dist[best] * Math.min(sx, sy),
    })
  }
  return out.sort((a, b) => b.area - a.area)
}
export function placeLabels(
  regions: Region[],
  tones: Tone[],
  w: number,
  h: number,
  font: number,
  cap: number,
  top = false,
) {
  const labels: Placement[] = [],
    seen = new Set<number>()
  const primary: Region[] = [],
    secondary: Region[] = []
  for (const r of regions) {
    if (!tones[r.band].visible || r.area < font * font * 0.48) continue
    if (!seen.has(r.band)) {
      primary.push(r)
      seen.add(r.band)
    } else if (!top) secondary.push(r)
  }
  if (top) primary.sort((a, b) => a.x - b.x)
  for (const r of primary.concat(secondary)) {
    if (labels.length >= cap) break
    const text = toneLabel(tones[r.band])
    const width = Math.max(2.25, Math.min(10, 1 + text.length * 0.64)) * font,
      height = 1.55 * font
    if (width > w - 2 || height > h - 2) continue
    const leader = top || r.radius < height * 0.4
    const options = top
      ? [[(w * (labels.length + 0.5)) / primary.length, font * 1.35]]
      : leader
        ? [
            [r.x + width * 0.72, r.y - height * 1.25],
            [r.x - width * 0.72, r.y - height * 1.25],
            [r.x + width * 0.72, r.y + height * 1.25],
            [r.x - width * 0.72, r.y + height * 1.25],
          ]
        : [[r.x, r.y]]
    for (const [cx, cy] of options) {
      const x = clamp(cx, width / 2 + 1, w - width / 2 - 1),
        y = clamp(cy, height / 2 + 1, h - height / 2 - 1)
      if (
        labels.some(
          (l) =>
            Math.abs(l.x - x) < (l.width + width) / 2 + font * 0.8 &&
            Math.abs(l.y - y) < height + font * 0.8,
        )
      )
        continue
      if (!top && leader && Math.abs(r.x - x) < width / 2 && Math.abs(r.y - y) < height / 2)
        continue
      labels.push({ region: r, x, y, width, height, leader, text })
      break
    }
  }
  return labels
}
export function drawLabels(
  ctx: OffscreenCanvasRenderingContext2D,
  placements: Placement[],
  f: number,
) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold ' + f + 'px sans-serif'
  for (const { region: r, x, y, leader } of placements) {
    if (!leader) continue
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(r.x, r.y)
    ctx.lineWidth = f * 0.19
    ctx.strokeStyle = '#08192ebb'
    ctx.stroke()
    ctx.lineWidth = f * 0.085
    ctx.strokeStyle = 'white'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(r.x, r.y, f * 0.17, 0, Math.PI * 2)
    ctx.fillStyle = 'white'
    ctx.fill()
  }
  for (const { x, y, width, height, text } of placements) {
    ctx.fillStyle = '#071425df'
    ctx.strokeStyle = '#ffffffac'
    ctx.lineWidth = f * 0.052
    ctx.beginPath()
    ctx.roundRect(x - width / 2, y - height / 2, width, height, f * 0.44)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = 'white'
    ctx.fillText(text, x, y + 0.04 * f, width - f * 0.55)
  }
}
