import { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react'
import {
  CircleHelp,
  FolderOpen,
  Download,
  FileUp,
  FileDown,
  Plus,
  X,
  TriangleAlert,
} from 'lucide-react'
import { Landing, DropOverlay } from './components/Landing'
import type { PaintMode } from './components/Paint'
import { Stage } from './components/Stage'
import { Panel } from './components/Panel'
import { Help, Projects, Modal, Export, download } from './components/Dialogs'
import * as db from './lib/projects'
import { initial, readSettings, type Settings, defaults } from './lib/settings'
import type { Frame, Format, Output, Reply, Request, Source } from './lib/messages'
import { geometry } from './lib/pixels'

type Job = { file: Blob; name: string; sample?: string; restore?: db.Document; id: string }
type Dialog = 'help' | 'projects' | 'export' | 'clear' | null
const formats = /^image\/(png|jpe?g|webp|heic|heif)$/i
const projectId = () => Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
const saveError = 'Autosave is unavailable. Export now before you close this page.'
const slug = (name: string) =>
  name
    .replace(/\.[^.]+$/, '')
    .replace(/[^\w-]+/g, '-')
    .slice(0, 80) || 'toneguide'

export default function App() {
  const [job, setJob] = useState<Job | null>(null)
  const [source, setSource] = useState<Source | null>(null)
  const [s, setSettings] = useState<Settings>(initial)
  const [paint, setPaint] = useState<PaintMode | null>(null)
  const [progress, setProgress] = useState(0),
    [offlineSave, setOfflineSave] = useState(false)
  const [message, setMessage] = useState(''),
    [drag, setDrag] = useState(false)
  const [frame, setFrame] = useState<Frame | null>(null)
  const [scale, setScale] = useState(0),
    [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [recent, setRecent] = useState<db.Project[]>([])
  const [deleteProject, setDeleteProject] = useState<{ id: string; name: string } | null>(null)
  const [guide, setGuide] = useState<File | null>(null)
  const worker = useRef<Worker | null>(null),
    revision = useRef(0),
    serial = useRef(0)
  const saved = useRef<string | null>(null)
  const file = useRef<HTMLInputElement>(null),
    settingsInput = useRef<HTMLInputElement>(null)
  const patch = (v: Partial<Settings>) => setSettings((old) => ({ ...old, ...v }))
  const close = () => {
    setDialog(null)
    setGuide(null)
    setMessage('')
  }
  const reset = useCallback((next: Job | null) => {
    serial.current++
    setSource(null)
    setProgress(0)
    setMessage('')
    setFrame(null)
    setScale(0)
    setGuide(null)
    setDialog(null)
    setPaint(null)
    setBusy(false)
    setSettings((old) => next?.restore?.project.settings ?? { ...initial(), palette: old.palette })
    setJob(next)
    setOfflineSave(false)
    saved.current = next?.restore?.project.id ?? null
  }, [])
  const home = () => {
    reset(null)
    void db.deselect().catch(() => setMessage(saveError))
  }
  const open = useCallback(
    async (id: string) => {
      const token = ++serial.current
      try {
        const doc = await db.getProject(id)
        if (token === serial.current)
          reset({ file: doc.source.file, name: doc.project.name, id, restore: doc })
      } catch {
        if (serial.current === token)
          setMessage('Unable to restore this project. Choose a new image.')
      }
    },
    [reset],
  )
  useEffect(() => {
    const token = serial.current
    db.active()
      .then((id) => {
        if (id && token === serial.current) void open(id)
      })
      .catch(() => setMessage(saveError))
  }, [open])
  const upload = useCallback(
    (f: File | undefined) => {
      if (!f) return
      if (!formats.test(f.type) && !(!f.type && /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name))) {
        setMessage('Unsupported image. Choose JPG, PNG, WebP or a browser-supported HEIC.')
        return
      }
      reset({ file: f, name: f.name || 'Pasted image', id: projectId() })
    },
    [reset],
  )
  async function pasteImage() {
    const token = ++serial.current
    try {
      const items = await navigator.clipboard.read()
      for (const item of items) {
        const type = item.types.find((t) => formats.test(t))
        if (!type) continue
        const image = await item.getType(type)
        if (serial.current === token) upload(new File([image], 'Pasted image', { type }))
        return
      }
      if (serial.current === token) setMessage('Copy an image first, then choose Paste image.')
    } catch {
      if (serial.current === token)
        setMessage(
          'Clipboard access is unavailable. Use your device’s Paste command or choose Upload image.',
        )
    }
  }
  async function sample(id: string, name: string) {
    const token = ++serial.current
    try {
      const r = await fetch('./art/' + id + '.jpg')
      if (!r.ok) throw Error()
      const blob = await r.blob()
      if (token === serial.current) reset({ file: blob, sample: id, name, id: projectId() })
    } catch {
      setMessage('Sample unavailable. Please reload.')
    }
  }
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      if (e.target instanceof HTMLInputElement || dialog) return
      const f = e.clipboardData?.files[0]
      if (f) {
        e.preventDefault()
        upload(f)
      }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [upload, dialog])
  useEffect(() => {
    if (!job) return
    if (
      !('OffscreenCanvas' in window) ||
      !('Worker' in window) ||
      !('createImageBitmap' in window)
    ) {
      reset(null)
      setMessage('Use a current browser with OffscreenCanvas and Web Workers.')
      return
    }
    const instance = new Worker(new URL('./processor.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.current = instance
    let ready = false
    const fail = (msg: string) => {
      if (!ready) reset(null)
      setBusy(false)
      setDialog(null)
      setMessage(msg)
    }
    instance.onerror = () => fail('Worker unavailable. Reload in an up-to-date browser.')
    instance.onmessage = ({ data: m }: MessageEvent<Reply>) => {
      switch (m.type) {
        case 'progress':
          setProgress(m.value)
          break
        case 'ready':
          ready = true
          setSource(job.restore?.source ?? m.source)
          setBusy(true)
          break
        case 'error':
          fail(m.message)
          break
        case 'frame':
          if (m.id !== revision.current) {
            m.image.close()
            m.original.close()
            return
          }
          setFrame(m)
          setBusy(false)
          break
        case 'svg':
          download(m.file, slug(job.name) + '-' + m.kind + '.svg')
          setBusy(false)
          break
        case 'png': {
          const png = new File([m.file], slug(job.name) + '-' + m.kind + '.png', {
            type: 'image/png',
          })
          if (m.kind === 'guide') setGuide(png)
          else {
            download(png, png.name)
            setBusy(false)
          }
          break
        }
      }
    }
    instance.postMessage({
      type: 'load',
      file: job.file,
      sample: job.sample,
      restored: !!job.restore,
    } satisfies Request)
    return () => {
      instance.terminate()
      worker.current = null
    }
  }, [job, reset])
  useEffect(
    () => () => {
      frame?.image.close()
      frame?.original.close()
    },
    [frame],
  )
  useEffect(() => {
    if (!job || !source) return
    const doc = {
      id: job.id,
      name: job.name,
      updated: Date.now(),
      settings: s,
      thumb: source.thumb,
    }
    const include = saved.current !== job.id
    saved.current = job.id
    db.save(doc, include ? source : undefined)
      .then(() => {
        if (saved.current === job.id) setOfflineSave(false)
      })
      .catch(() => {
        if (saved.current !== job.id) return
        saved.current = null
        setOfflineSave(true)
      })
  }, [job, source, s])
  // Panning, comparison and selection outside Focus only change the presentation.
  const mirror = paint?.mirror ?? false
  const displayed: Settings = paint
    ? {
        ...s,
        tab: 'Vectorize',
        split: false,
        guide: true,
        view: paint.view === 'Focus' ? 'Focus' : s.view === 'Lines' ? 'Lines' : 'Numbers',
      }
    : s
  const renderKey = JSON.stringify({
    ...displayed,
    split: false,
    divider: 50,
    selected: displayed.view === 'Focus' ? s.selected : 0,
  })
  useLayoutEffect(() => {
    if (!source || !scale) return
    const id = ++revision.current
    setBusy(true)
    const timer = setTimeout(
      () =>
        worker.current?.postMessage({
          type: 'render',
          id,
          s: JSON.parse(renderKey),
          mirror,
          scale,
        } satisfies Request),
      60,
    )
    return () => clearTimeout(timer)
  }, [source, scale, renderKey, mirror])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 6000)
    return () => clearTimeout(timer)
  }, [message])
  const split = displayed.split && displayed.tab !== 'Original'
  function request(output: Output, format: Format = 'png') {
    if (output !== 'guide' || format === 'svg') setBusy(true)
    worker.current?.postMessage({
      type: 'export',
      kind: output,
      format,
      split: paint?.view === 'Photo' ? 100 : split ? s.divider : null,
    } satisfies Request)
  }
  const saveJson = () =>
    download(
      new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' }),
      'toneguide-settings.json',
    )
  async function importJson(f?: File) {
    if (!f) return
    try {
      if (f.size > 50000) throw Error()
      setSettings(readSettings(await f.text()))
      setMessage('Settings imported.')
    } catch {
      setMessage('Choose a valid ToneGuide v1 settings JSON file.')
    }
  }
  async function projects() {
    try {
      setRecent(await db.listProjects())
      setDialog('projects')
    } catch {
      setMessage(saveError)
    }
  }
  function clear(p: { id: string; name: string }) {
    setDeleteProject(p)
    setDialog('clear')
  }
  async function confirmClear() {
    if (!deleteProject) return
    try {
      await db.remove(deleteProject.id)
      if (deleteProject.id === job?.id) reset(null)
      else await projects()
    } catch {
      setMessage('Could not remove the project from this browser.')
    }
  }
  const size = source
    ? geometry(source.width, source.height, displayed.tab === 'Original' ? defaults : s.edits)
    : null
  const notice = message && (
    <div role="status" className="notice">
      {message}
      <button className="icon" aria-label="Dismiss" onClick={() => setMessage('')}>
        <X />
      </button>
    </div>
  )
  return (
    <div
      className={'app ' + (source ? 'working' : 'start')}
      onDragOver={(e) => {
        e.preventDefault()
        if (!dialog && e.dataTransfer.types.includes('Files')) setDrag(true)
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDrag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        if (!dialog) upload(e.dataTransfer.files[0])
      }}
    >
      <input
        hidden
        type="file"
        ref={file}
        accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif"
        onChange={(e) => {
          upload(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <input
        hidden
        type="file"
        ref={settingsInput}
        accept=".json,application/json"
        onChange={(e) => {
          void importJson(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <header className="flex items-center">
        <button className="brand flex items-center" aria-label="ToneGuide home" onClick={home}>
          <img alt="" width="38" height="38" src="./icons/mark.svg" />
          <span>ToneGuide</span>
        </button>
        {job && source && size && (
          <div className="project-name min-w-0">
            <div className="truncate">{job.name}</div>
            <small>
              {size.width}×{size.height}
              <span> px {offlineSave ? '• Unsaved' : '• On device'}</span>
            </small>
          </div>
        )}
        <nav className="flex items-center ml-auto">
          {source && (
            <button
              className="nav-action"
              aria-label="New project"
              title="New project"
              onClick={home}
            >
              <Plus />
              <span>New</span>
            </button>
          )}
          <button className="nav-action" aria-label="Projects" title="Projects" onClick={projects}>
            <FolderOpen />
            <span>Projects</span>
          </button>
          <button
            className="nav-action"
            aria-label="How to use"
            title="How to use"
            onClick={() => setDialog('help')}
          >
            <CircleHelp />
            <span>How to use</span>
          </button>
          {source && (
            <button
              className="primary"
              disabled={!frame || busy}
              onClick={() => {
                if (!frame || busy) return
                setDialog('export')
                request('guide')
              }}
            >
              <Download />
              Export
            </button>
          )}
        </nav>
      </header>
      {offlineSave && (
        <div className="save-warning" role="alert">
          <TriangleAlert size={17} />
          Unsaved changes. Export now before closing.
        </div>
      )}
      {!job ? (
        <Landing
          palette={s.palette}
          onPalette={(palette) => patch({ palette })}
          paste={pasteImage}
          browse={() => file.current?.click()}
          sample={sample}
        />
      ) : source && size ? (
        <main className="workspace">
          <Stage
            {...{ s: displayed, patch, frame, size, busy, paint, setPaint }}
            onScale={setScale}
          />
          {!paint && (
            <Panel {...{ s, patch, source }} clear={() => clear(job)}>
              <button onClick={() => settingsInput.current?.click()}>
                <FileUp />
                Import settings JSON
              </button>
              <button onClick={saveJson}>
                <FileDown />
                Export settings JSON
              </button>
            </Panel>
          )}
        </main>
      ) : (
        <div className="loading">
          <h2>Preparing image…</h2>
          <progress aria-label="Image processing" max={100} value={progress} />
          <button className="soft" onClick={home}>
            Cancel
          </button>
        </div>
      )}
      {drag && <DropOverlay />}
      {dialog ? (
        <Modal
          close={close}
          title={
            {
              help: 'How to use ToneGuide',
              projects: 'Projects',
              export: 'Export',
              clear: 'Clear project?',
            }[dialog]
          }
        >
          {dialog === 'help' && <Help />}
          {dialog === 'projects' && (
            <Projects items={recent} open={open} clear={clear} create={home} />
          )}
          {dialog === 'export' && size && (
            <Export
              size={size}
              guide={busy ? null : guide}
              request={request}
              saveJson={saveJson}
              notify={setMessage}
              split={split}
              paint={paint}
            />
          )}
          {dialog === 'clear' && (
            <>
              <p>
                <q className="project-quote">{deleteProject?.name}</q>
              </p>
              <p>
                Clearing this project deletes the image and settings from this browser.{' '}
                <strong>You can’t undo this.</strong> Export a copy first if you want to keep it.
              </p>
              <div className="confirm-actions flex gap-3 mt-5">
                <button className="soft grow" onClick={close}>
                  Cancel
                </button>
                <button className="primary grow" onClick={confirmClear}>
                  Clear project
                </button>
              </div>
            </>
          )}
          {notice}
        </Modal>
      ) : (
        notice
      )}
    </div>
  )
}
