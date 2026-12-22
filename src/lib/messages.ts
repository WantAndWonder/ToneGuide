import type { Settings } from './settings'
export type Size = { width: number; height: number }
export type Source = Size & { file: Blob; thumb: Blob; original: Size }
export type Format = 'png' | 'svg'
export type Output = 'guide' | 'bands' | 'stencil'
export type Request =
  | { type: 'load'; file: Blob; sample?: string; restored?: boolean }
  | { type: 'render'; id: number; s: Settings; scale: number; mirror: boolean }
  | { type: 'export'; kind: Output; format: Format; split: number | null }
export type Frame = {
  type: 'frame'
  id: number
  image: ImageBitmap
  original: ImageBitmap
  mask: Uint8Array
}
export type Reply =
  | Frame
  | { type: 'ready'; source: Source }
  | { type: 'error'; message: string }
  | { type: 'progress'; value: number }
  | { type: Format; kind: Output; file: Blob }
export const samples = [
  { id: 'muse', name: 'Marble bust' },
  { id: 'rose', name: 'Rose' },
  { id: 'tiger', name: 'Tiger' },
]
