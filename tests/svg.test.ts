import { describe, expect, it } from 'vitest'
import { Resvg } from '@resvg/resvg-js'
import { vectorMap, type Layers } from '../src/lib/svg'
import { colors, hexColor, initial, readSettings } from '../src/lib/settings'

const options: Layers = {
  palette: [
    [255, 255, 255],
    [0, 0, 0],
  ],
  stencil: false,
  stroke: null,
  halo: null,
  placements: [],
  font: 12,
}
describe('editable tonal map', () => {
  it('matches every binary 3x3 mask including holes and diagonal corners', async () => {
    for (let sample = 0; sample < 512; sample++) {
      const ids = Uint8Array.from({ length: 9 }, (_, i) => (sample >> i) & 1)
      const svg = await vectorMap(ids, 3, 3, options).text()
      const { pixels } = new Resvg(svg, { font: { loadSystemFonts: false } }).render()
      for (let i = 0; i < ids.length; i++) {
        if (pixels[i * 4] !== 255 * (1 - ids[i]) || pixels[i * 4 + 3] !== 255)
          throw Error('Mismatch in mask ' + sample + ' at ' + i)
      }
    }
  })
  it('keeps names as text and escapes markup', async () => {
    const placements = [
      {
        region: { x: 0, y: 0, band: 0, area: 50, radius: 5 },
        leader: true,
        text: '<sky> & sun',
        x: 3,
        y: 2,
        width: 3,
        height: 3,
      },
    ]
    const svg = await vectorMap(new Uint8Array(16), 4, 4, { ...options, placements }).text()
    expect(svg).toContain('&lt;sky&gt; &amp; sun</text>')
    expect(svg).not.toMatch(/<image|<sky>/)
  })
  it('round trips custom RGB picks and rejects invalid palettes', () => {
    const s = initial()
    s.custom = colors(s).map(hexColor)
    s.custom[3] = '#ff2220'
    expect(colors(readSettings(JSON.stringify(s)))[3]).toEqual([255, 34, 32])
    s.custom[3] = 'red'
    expect(() => readSettings(JSON.stringify(s))).toThrow()
    s.custom.pop()
    expect(() => readSettings(JSON.stringify(s))).toThrow()
  })
})
