import { clamp, type Edits } from './settings'

export function fit(w: number, h: number, limit = 2048) {
  const scale = Math.min(1, limit / Math.max(w, h))
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) }
}
export function geometry(w: number, h: number, e: Edits) {
  const width = e.rotate % 2 ? h : w,
    height = e.rotate % 2 ? w : h
  return {
    x: Math.round((width * e.left) / 100),
    y: Math.round((height * e.top) / 100),
    width: Math.max(1, Math.round((width * (100 - e.left - e.right)) / 100)),
    height: Math.max(1, Math.round((height * (100 - e.top - e.bottom)) / 100)),
  }
}
export const luminance = (r: number, g: number, b: number) =>
  Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)
export function adjust(image: ImageData, edits: Edits) {
  const pixels = image.data,
    input = new Uint8Array(pixels.length / 4)
  let min = 255,
    max = 0
  for (let i = 0, j = 0; i < pixels.length; i += 4, j++) {
    const v = luminance(pixels[i], pixels[i + 1], pixels[i + 2])
    input[j] = v
    if (v < min) min = v
    if (v > max) max = v
  }
  const table = new Uint8Array(256)
  const scale = (100 + edits.contrast) / (100 - edits.contrast * 0.98)
  for (let k = 0; k < 256; k++) {
    const value = edits.stretch && min < max ? ((k - min) * 255) / (max - min) : k
    const level =
      clamp(((value - 127.5) * scale + 127.5) / 255 + edits.brightness / 100, 0, 1) **
      (1 / edits.gamma)
    table[k] = Math.round(255 * (edits.invert ? 1 - level : level))
  }
  for (let i = 0; i < input.length; i++) input[i] = table[input[i]]
  return input
}
export function quantize(values: Uint8Array, stops: number[]) {
  const table = new Uint8Array(256)
  for (let k = 0; k < stops.length; k++) table.fill(k + 1, stops[k])
  const mask = new Uint8Array(values.length)
  for (let i = 0; i < mask.length; i++) mask[i] = table[values[i]]
  return mask
}
export function edges(mask: Uint8Array, w: number) {
  const edge = new Uint8Array(mask.length)
  for (let i = 0; i < mask.length; i++) {
    if ((i % w !== 0 && mask[i] !== mask[i - 1]) || (i >= w && mask[i] !== mask[i - w])) edge[i] = 1
  }
  return edge
}
// Linear time separable dilation for the contour stroke and its contrasting halo.
export function dilate(edge: Uint8Array, w: number, r: number) {
  if (!r) return edge
  const h = edge.length / w,
    tmp = new Uint8Array(edge.length),
    out = new Uint8Array(edge.length)
  for (let y = 0; y < h; y++) {
    let count = 0
    for (let x = -r; x < w; x++) {
      const i = y * w + x
      if (x + r < w) count += edge[i + r]
      if (x > r) count -= edge[i - r - 1]
      if (x >= 0 && count) tmp[i] = 1
    }
  }
  for (let x = 0; x < w; x++) {
    let count = 0
    for (let y = -r; y < h; y++) {
      const i = y * w + x
      if (y + r < h) count += tmp[i + r * w]
      if (y > r) count -= tmp[i - (r + 1) * w]
      if (y >= 0 && count) out[i] = 1
    }
  }
  return out
}
