import { readFileSync, writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
const mark = readFileSync('public/icons/mark.svg', 'utf8').replace(
  'viewBox="0 0 40 40">',
  'viewBox="-10 -10 60 60"><rect x="-10" y="-10" width="60" height="60" fill="#0e0f11"/>',
)
for (const size of [180, 192, 512]) {
  writeFileSync(
    'public/icons/' + (size === 180 ? 'apple' : size) + '.png',
    new Resvg(mark, { fitTo: { mode: 'width', value: size } }).render().asPng(),
  )
}
