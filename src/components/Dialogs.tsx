import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X, Trash2, Plus, Download, Copy, Share2, FileJson, FolderOpen } from 'lucide-react'
import type { PaintMode } from './Paint'
import type { Format, Output, Size } from '../lib/messages'
import type { Project } from '../lib/projects'
import { Privacy } from './Landing'
export function Modal({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modal-content">
        <div className="flex items-center justify-between mb-3">
          <h2 id="modal-title">{title}</h2>
          <button className="icon" aria-label="Close dialog" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Help() {
  return (
    <div className="help">
      <h3>1. Choose a reference</h3>
      <p>
        Drop, paste or select a photo, or use a sample. Projects autosave in this browser. Open
        Projects to switch or remove them.
      </p>
      <h3>2. Plan the values</h3>
      <p>
        Edit first to crop or adjust lighting. Vectorize maps dark to light. Recommended uses greys.
        Choose a palette or open Custom colours to mix your own. Changing divisions resets tone
        rows, custom colours and thresholds.
      </p>
      <p>
        Drag band thresholds to reshape the map. Type into any tone name or percentage. Percentages
        are your mixing notes. A numeric default name updates with the value.
      </p>
      <h3>3. Inspect the map</h3>
      <p>
        Numbers labels regions. Lines traces boundaries. Focus highlights one tone in orange. Tap an
        area or chip to select it. All restores the map.
      </p>
      <p>
        Pinch, scroll or double-tap to zoom. Drag to pan. On phones swipe the tools handle up or
        down. With the canvas focused, use + / −, arrows and <kbd>0</kbd> to reset. Arrow keys also
        move the split and thresholds.
      </p>
      <h3>4. Paint from your reference</h3>
      <p>
        Paint expands the image. Switch between Photo, Guide and Focus. Tap or press Enter on the
        focused image to sample the centre. Read the photo colour and its value from 0 (black) to 10
        (white). The grid counts squares along the long edge. Mirror flips the image for a fresh
        look at proportions. Keep awake is available on supported devices.
      </p>
      <h3>5. Save your work</h3>
      <p>
        PNG includes the active view and split. SVG saves the complete tonal map as editable paths.
        Both include any crop and mirroring. The grid and sampler are screen guides only. Choose
        clean bands or a stencil for an unlabelled copy. Reuse settings on another photo with JSON.
      </p>
      <Privacy />
    </div>
  )
}
function Thumb({ file }: { file: Blob }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const src = URL.createObjectURL(file)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  return <img src={url || undefined} alt="" width={54} height={54} />
}
export function Projects({
  items,
  clear,
  open,
  create,
}: {
  items: Project[]
  clear: (p: Project) => void
  open: (id: string) => void
  create: () => void
}) {
  return (
    <>
      <button className="primary w-full mb-4" onClick={create}>
        <Plus />
        New project
      </button>
      {items.length ? (
        <h3>Recent projects</h3>
      ) : (
        <div className="empty">
          <FolderOpen />
          <p>No saved projects yet.</p>
        </div>
      )}
      {items.map((p) => (
        <div key={p.id} className="project flex items-center">
          <button
            className="grow min-w-0 flex items-center gap-3 text-left"
            onClick={() => open(p.id)}
          >
            <Thumb file={p.thumb} />
            <span className="truncate min-w-0">
              {p.name}
              <small>{new Date(p.updated).toLocaleString()}</small>
            </span>
          </button>
          <button className="icon" aria-label={'Clear ' + p.name} onClick={() => clear(p)}>
            <Trash2 />
          </button>
        </div>
      ))}
      <p>Stored only in this browser on this device.</p>
    </>
  )
}
export function download(file: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export function Export({
  size,
  guide,
  request,
  saveJson,
  notify,
  split,
  paint,
}: {
  paint: PaintMode | null
  size: Size
  guide: File | null
  request: (k: Output, format: Format) => void
  saveJson: () => void
  notify: (s: string) => void
  split: boolean
}) {
  const [format, setFormat] = useState<Format>('png')
  const vector = format === 'svg'
  const extension = format.toUpperCase()
  const canCopy = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write
  const canShare = guide && navigator.canShare?.({ files: [guide] })
  async function copy() {
    if (!guide) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': guide })])
      notify('Guide copied.')
    } catch {
      notify('Clipboard unavailable. Use Save guide PNG.')
    }
  }
  async function share() {
    if (!guide) return
    if (!canShare) return download(guide, guide.name)
    try {
      await navigator.share({ files: [guide] })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') download(guide, guide.name)
    }
  }
  return (
    <div className="exports">
      <div className="segmented" role="group" aria-label="File format">
        {(['png', 'svg'] as const).map((f) => (
          <button key={f} aria-pressed={format === f} onClick={() => setFormat(f)}>
            {f.toUpperCase()}
          </button>
        ))}
      </div>
      <p>
        {vector ? (
          'Editable paths for the full tonal map. The photo and split are excluded.'
        ) : (
          <>
            {size.width} × {size.height} px •{' '}
            {paint?.view === 'Photo' ? 'Reference photo' : 'Full working image'}
            {split ? ' • Split included in guide' : ''}
          </>
        )}
        {paint?.mirror && ' • Mirrored'}
        {!!paint?.grid && ' • Grid hidden'}
      </p>
      <button
        className="primary w-full"
        disabled={!guide}
        onClick={() => guide && (vector ? request('guide', format) : download(guide, guide.name))}
      >
        <Download />
        {guide
          ? paint?.view === 'Photo' && !vector
            ? 'Save photo PNG'
            : 'Save guide ' + extension
          : 'Preparing…'}
      </button>
      {!vector && (
        <div className="flex gap-2">
          {canCopy && (
            <button className="soft grow" disabled={!guide} onClick={copy}>
              <Copy />
              Copy image
            </button>
          )}
          <button className="soft grow" disabled={!guide} onClick={share}>
            <Share2 />
            {canShare ? 'Share' : 'Share / download'}
          </button>
        </div>
      )}
      <button className="action" disabled={!guide} onClick={() => request('bands', format)}>
        <Download />
        Clean bands {extension}
      </button>
      <button className="action" disabled={!guide} onClick={() => request('stencil', format)}>
        <Download />
        Printable stencil {extension}
      </button>
      <button className="action" onClick={saveJson}>
        <FileJson />
        Export settings JSON
      </button>
    </div>
  )
}
