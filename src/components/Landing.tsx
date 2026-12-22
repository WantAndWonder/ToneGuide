import { ArrowUpRight, ChevronDown, Clipboard, Upload, LockKeyhole, ImagePlus } from 'lucide-react'
import { useState } from 'react'
import { Divider } from './Divider'
import { samples } from '../lib/messages'
import { clamp, palettes, type Palette } from '../lib/settings'

// Keep the badge, line and anchor together when the handle approaches.
function reveal(distance: number) {
  const t = clamp(distance / 9, 0, 1)
  return t * t * (3 - 2 * t)
}

type Preview = { palette: Palette; onPalette: (value: Palette) => void }
function Compare({ palette, onPalette }: Preview) {
  const [split, setSplit] = useState(47)
  return (
    <div className="demo relative" role="group" aria-label="Interactive comparison">
      <svg
        viewBox="0 0 960 960"
        preserveAspectRatio="xMidYMid slice"
        width="960"
        height="960"
        role="img"
        aria-label="Marble portrait before and after tonal mapping"
      >
        <image href="./previews/original.webp" width="960" height="960" />
      </svg>
      <svg
        viewBox="0 0 960 960"
        preserveAspectRatio="xMidYMid slice"
        width="960"
        height="960"
        aria-hidden
        style={{ clipPath: 'inset(0 0 0 ' + split + '%)' }}
      >
        <image
          href={
            palette === 'Blue'
              ? './previews/guide.webp'
              : './previews/guide-' + palette.toLowerCase().replace(' ', '-') + '.webp'
          }
          width="960"
          height="960"
        />
      </svg>
      <span className="callout hair" style={{ opacity: reveal(63 - split) }}>
        10%
      </span>
      <span className="callout cheek" style={{ opacity: reveal(55 - split) }}>
        25%
      </span>
      <span className="callout neck" style={{ opacity: reveal(62 - split) }}>
        50%
      </span>
      <span className="stamp left-4" style={{ opacity: reveal(split - 25) }}>
        Original
      </span>
      <Divider value={split} change={setSplit} demo />
      <label className="stamp right-4 preview-picker flex items-center gap-2">
        <span aria-hidden>
          {palettes[palette].map((c) => (
            <i key={c} style={{ background: c }} />
          ))}
        </span>
        {palette}
        <ChevronDown size={15} />
        <select
          aria-label="Preview palette"
          value={palette}
          onChange={(e) => {
            onPalette(e.target.value as Palette)
            if (split > 70) setSplit(47)
          }}
        >
          {Object.keys(palettes).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
    </div>
  )
}

export function Privacy() {
  return (
    <p className="privacy flex items-center justify-center gap-2">
      <LockKeyhole size={15} />
      <span>Images never leave your device. All processing happens locally in your browser.</span>
    </p>
  )
}

export function Landing({
  browse,
  paste,
  sample,
  palette,
  onPalette,
}: Preview & {
  browse: () => void
  paste: () => void
  sample: (id: string, name: string) => void
}) {
  return (
    <main className="landing">
      <div className="hero grid items-center">
        <div className="introduction">
          <h1>
            See exactly where
            <br />
            <mark>
              every shade
              <svg
                viewBox="0 0 340 24"
                preserveAspectRatio="none"
                width="340"
                height="24"
                aria-hidden
              >
                <path d="M1 13 Q120 -2 337 4 L334 10 L340 15 Q171 11 4 24Z" fill="currentColor" />
              </svg>
            </mark>{' '}
            goes.
          </h1>
          <p className="summary">
            Turn a reference photo into a numbered shade map for tattooing, painting, or
            illustration.
          </p>
          <div className="dropzone">
            <div className="upload-actions">
              <button className="primary" onClick={browse} aria-describedby="upload-hint">
                <Upload />
                Upload image
              </button>
              {typeof navigator.clipboard?.read === 'function' && (
                <button className="soft" onClick={paste} aria-label="Paste image from clipboard">
                  <Clipboard />
                  Paste image
                </button>
              )}
            </div>
            <p id="upload-hint" className="drop-hint">
              Drop a JPG, PNG, WebP or HEIC anywhere.
              {typeof navigator.clipboard?.read !== 'function' && ' You can also paste an image.'}
            </p>
          </div>
        </div>
        <Compare palette={palette} onPalette={onPalette} />
      </div>
      <section className="samples">
        <h2>Try a sample</h2>
        <div className="grid grid-cols-3 gap-3 sm:gap-5">
          {samples.map(({ id, name }) => (
            <button
              className={'sample ' + id}
              key={id}
              onClick={() => sample(id, name)}
              aria-label={'Try ' + name}
            >
              <img width="640" height="640" src={'./previews/' + id + '.webp'} alt="" />
              <span className="flex items-center justify-between">
                {name}
                <ArrowUpRight size={18} />
              </span>
            </button>
          ))}
        </div>
      </section>
      <Privacy />
    </main>
  )
}
export function DropOverlay() {
  return (
    <div className="drop-overlay fixed inset-0 z-50 flex flex-col gap-3 items-center justify-center">
      <ImagePlus size={40} />
      Drop an image to start
    </div>
  )
}
