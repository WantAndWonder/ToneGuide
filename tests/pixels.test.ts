import { describe, it, expect } from 'vitest'
import { adjust, dilate, edges, fit, geometry, luminance, quantize } from '../src/lib/pixels'
import {
  defaultStops,
  moveStop,
  initial,
  defaults,
  makeTones,
  colors,
  palettes,
  readSettings,
} from '../src/lib/settings'
import { components, placeLabels } from '../src/lib/labels'

const ramp = Uint8Array.from({ length: 256 }, (_, i) => i)
describe('value mapping', () => {
  it('uses Rec. 709 luma and clamps the extremes', () => {
    expect([luminance(255, 0, 0), luminance(0, 255, 0), luminance(0, 0, 255)]).toEqual([
      54, 182, 18,
    ])
    const input = {
      data: Uint8ClampedArray.from([...ramp].flatMap((n) => [n, n, n, 255])),
    } as ImageData
    expect(adjust(input, defaults)).toEqual(ramp)
    expect(adjust(input, { ...defaults, invert: true })).toEqual(ramp.slice().reverse())
    expect(adjust(input, { ...defaults, brightness: 100 }).every((n) => n === 255)).toBe(true)
    expect(adjust(input, { ...defaults, gamma: 2 })[64]).toBe(128)
  })
  it('assigns threshold ties to the lighter band', () => {
    expect([...quantize(new Uint8Array([0, 69, 70, 199, 200, 255]), [70, 200])]).toEqual([
      0, 0, 1, 1, 2, 2,
    ])
  })
  it('keeps every band reachable under extreme dragging', () => {
    for (let n = 2; n <= 12; n++) {
      let stops = defaultStops(n)
      expect(stops[0]).toBeLessThan(255 / n)
      for (const end of [-1000, 1000]) {
        for (let i = 0; i < stops.length; i++) stops = moveStop(stops, i, end)
        expect([...new Set(quantize(ramp, stops))]).toEqual(Array.from({ length: n }, (_, i) => i))
      }
    }
  })
  it('keeps all palettes ordered in luma, including approximate simulated red/green/blue deficiencies', () => {
    const transforms = [
      [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      [
        [0.567, 0.433, 0],
        [0.558, 0.442, 0],
        [0, 0.242, 0.758],
      ],
      [
        [0.625, 0.375, 0],
        [0.7, 0.3, 0],
        [0, 0.3, 0.7],
      ],
      [
        [0.95, 0.05, 0],
        [0, 0.433, 0.567],
        [0, 0.475, 0.525],
      ],
    ]
    for (const palette of Object.keys(palettes) as (keyof typeof palettes)[]) {
      for (let n = 2; n <= 12; n++)
        for (const matrix of transforms) {
          const values = colors({ ...initial(), tones: makeTones(n), palette }).map((rgb) => {
            const [r, g, b] = matrix.map((row) => row.reduce((v, k, i) => v + k * rgb[i], 0))
            return luminance(r, g, b)
          })
          expect(
            values.every((v, i) => !i || v > values[i - 1]),
            palette + ' ' + values,
          ).toBe(true)
        }
    }
  })
})
describe('topology', () => {
  it('detects horizontal and vertical transitions without wrapping between rows', () => {
    const edge = edges(new Uint8Array([0, 0, 1, 0, 1, 1]), 3)
    expect([...edge]).toEqual([0, 0, 1, 0, 1, 0])
    expect([...dilate(edge, 3, 1)]).toEqual([1, 1, 1, 1, 1, 1])
  })
  it('uses anchors inside the actual component even for a ring', () => {
    const ids = new Uint8Array(400 * 400)
    for (let y = 80; y < 320; y++) ids.fill(1, y * 400 + 80, y * 400 + 320)
    const regions = components(ids, 400, 400)
    expect(regions.length).toBe(2)
    for (const r of regions) expect(ids[Math.floor(r.y) * 400 + Math.floor(r.x)]).toBe(r.band)
  })
  it('caps labels, avoids collisions and skips hidden tones and tiny islands', () => {
    const ids = Uint8Array.from({ length: 1024 * 512 }, (_, i) => Math.floor((i % 1024) / 128))
    ids[0] = 8
    const r = components(ids, 1024, 512),
      tones = makeTones(9)
    expect(r.length).toBe(8)
    tones[2].visible = false
    const labels = placeLabels(r, tones, 1024, 512, 15, 5)
    expect(labels).toHaveLength(5)
    for (const a of labels) {
      expect(a.region.band).not.toBe(2)
      for (const b of labels)
        if (a !== b)
          expect(
            Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= a.height,
          ).toBe(true)
    }
    expect(placeLabels(r, tones, 1024, 512, 15, 12, true).every((l) => l.leader)).toBe(true)
  })
})
describe('export', () => {
  it('preserves aspect, rotates and crops within the 2048 working limit', () => {
    const { width, height } = fit(4000, 3000)
    expect([width, height]).toEqual([2048, 1536])
    expect(fit(600, 900)).toEqual({ width: 600, height: 900 })
    expect(geometry(width, height, { ...defaults, rotate: 1, left: 25, bottom: 25 })).toEqual({
      width: 1152,
      height: 1536,
      x: 384,
      y: 0,
    })
    expect(fit(1, 10000).width).toBe(1)
  })
  it('round trips settings, rejects malformed imports and permits duplicate percentages', () => {
    const s = initial()
    s.tones[2].percent = 50
    expect(readSettings(JSON.stringify(s))).toEqual(s)
    for (const change of [
      { stops: [8, 9, 7, 8, 9] },
      { palette: '__proto__' },
      { selected: 9 },
      { tones: [...s.tones.slice(1), { ...s.tones[0], percent: 105 }] },
    ]) {
      expect(() => readSettings(JSON.stringify({ ...s, ...change }))).toThrow()
    }
  })
})
