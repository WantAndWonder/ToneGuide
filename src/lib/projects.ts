import type { Settings } from './settings'
import type { Source } from './messages'
export type Project = { id: string; name: string; updated: number; settings: Settings; thumb: Blob }
export type Document = { project: Project; source: Source }

let opening: Promise<IDBDatabase> | undefined
function database() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('toneguide:' + new URL('.', location.href).pathname, 1)
    request.onupgradeneeded = () => {
      for (const name of ['projects', 'images', 'state']) request.result.createObjectStore(name)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return opening
}
async function read<T>(store: string, key?: string) {
  const db = await database()
  return new Promise<T>((resolve, reject) => {
    const s = db.transaction(store).objectStore(store)
    const query = key ? s.get(key) : s.getAll()
    query.onsuccess = () => resolve(query.result)
    query.onerror = () => reject(query.error)
  })
}
async function write(action: (tx: IDBTransaction) => void) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['projects', 'images', 'state'], 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    action(tx)
  })
}
export const listProjects = async () =>
  (await read<Project[]>('projects')).sort((a, b) => b.updated - a.updated)
export const active = () => read<string | undefined>('state', 'last')
export async function getProject(id: string) {
  const [project, source] = await Promise.all([
    read<Project>('projects', id),
    read<Source>('images', id),
  ])
  if (!project || !source) throw Error('Project missing')
  return { project, source }
}
export const save = (project: Project, source?: Source) =>
  write((tx) => {
    tx.objectStore('projects').put(project, project.id)
    if (source) tx.objectStore('images').put(source, project.id)
    tx.objectStore('state').put(project.id, 'last')
  })
export const deselect = () => write((tx) => tx.objectStore('state').delete('last'))
export const remove = (id: string) =>
  write((tx) => {
    tx.objectStore('projects').delete(id)
    tx.objectStore('images').delete(id)
    const state = tx.objectStore('state')
    const req = state.get('last')
    req.onsuccess = () => {
      if (req.result === id) state.delete('last')
    }
  })
