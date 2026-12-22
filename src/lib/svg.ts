import type { Placement } from './labels'
import { hexColor } from './settings'

export type Layers = {
  palette: number[][]
  stencil: boolean
  stroke: Uint8Array | null
  halo: Uint8Array | null
  placements: Placement[]
  font: number
}

// A pixel contributes clockwise edges only where it meets a different colour.
// Right turns keep two regions that touch diagonally in separate subpaths.
function trace(
  mask: Uint8Array,
  tone: number,
  w: number,
  h: number,
  vertices: Uint8Array,
  write: (part: string) => void,
) {
  const stride = w + 1
  const offsets = [1, stride, -1, -stride]
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (mask[i] !== tone) continue
      const j = i + y
      if (!y || mask[i - w] !== tone) vertices[j] |= 1
      if (x === w - 1 || mask[i + 1] !== tone) vertices[j + 1] |= 2
      if (y === h - 1 || mask[i + w] !== tone) vertices[j + stride + 1] |= 4
      if (!x || mask[i - 1] !== tone) vertices[j + stride] |= 8
    }
  }
  let path = ''
  for (let start = 0; start < vertices.length; start++) {
    while (vertices[start]) {
      let point = start
      let dir = 31 - Math.clz32(vertices[start])
      path += 'M' + (start % stride) + ' ' + Math.floor(start / stride)
      for (;;) {
        vertices[point] &= ~(1 << dir)
        point += offsets[dir]
        if (point === start) break
        const next = vertices[point]
        if (next & (1 << dir)) continue
        path += dir % 2 ? 'V' + Math.floor(point / stride) : 'H' + (point % stride)
        const right = (dir + 1) & 3
        dir = next & (1 << right) ? right : (dir + 3) & 3
        if (path.length > 131072) {
          write(path)
          path = ''
        }
      }
      path += 'Z'
      if (path.length > 131072) {
        write(path)
        path = ''
      }
    }
  }
  if (path) write(path)
}

const xml = (value: string) =>
  Array.from(value, (c) => {
    const n = c.codePointAt(0)!
    if (n < 32 || n === 65534 || n === 65535 || (n >= 0xd800 && n <= 0xdfff)) return ' '
    return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c
  }).join('')

export function vectorMap(ids: Uint8Array, w: number, h: number, layers: Layers) {
  const parts: BlobPart[] = []
  const write = (part: string) => parts.push(part)
  const { palette, stencil, stroke, halo, placements, font: f } = layers
  const vertices = new Uint8Array((w + 1) * (h + 1))
  function layer(id: string, mask: Uint8Array, tone: number, fill: string) {
    write(`<path id="${id}" fill="${fill}" d="`)
    trace(mask, tone, w, h, vertices, write)
    write('"/>\n')
  }
  write(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n`,
  )
  write('<g id="map" fill-rule="evenodd" shape-rendering="crispEdges">\n')
  if (stencil) write('<rect width="100%" height="100%" fill="#fff"/>')
  else palette.forEach((rgb, i) => layer('tone-' + (i + 1), ids, i, hexColor(rgb)))
  if (halo) layer('outline', halo, 1, '#0c0c11')
  if (stroke) layer('contours', stroke, 1, stencil ? '#000' : '#fff')
  write('</g>\n')
  if (placements.length) {
    write(
      `<g id="labels" fill="white" font-family="sans-serif" font-weight="bold" font-size="${f}" text-anchor="middle">\n`,
    )
    for (const { region: r, x, y, leader } of placements) {
      if (!leader) continue
      const d = `M${x} ${y}L${r.x} ${r.y}`
      write(
        `<path d="${d}" stroke="#08192e" stroke-opacity=".73" stroke-width="${f * 0.19}"/><path d="${d}" stroke="white" stroke-width="${f * 0.085}"/><circle cx="${r.x}" cy="${r.y}" r="${f * 0.17}"/>\n`,
      )
    }
    for (const { x, y, width, height, text } of placements) {
      write(
        `<g><rect x="${x - width / 2}" y="${y - height / 2}" width="${width}" height="${height}" rx="${f * 0.44}" fill="#071425" fill-opacity=".875" stroke="white" stroke-opacity=".67" stroke-width="${f * 0.052}"/><text x="${x}" y="${y + f * 0.36}">${xml(text)}</text></g>\n`,
      )
    }
    write('</g>\n')
  }
  write('</svg>')
  return new Blob(parts, { type: 'image/svg+xml' })
}
