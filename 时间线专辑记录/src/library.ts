import { get, set, del } from 'idb-keyval'
import equal from 'fast-deep-equal'
import { loadLibrary, saveLibrary, mergeAlbums, MergeConflict, type Snapshot } from './github'
import { LocalizedError } from './messages'
import { albumSchema, type Album } from './model'

type Changes = { base: Snapshot; albums: Album[] }
type Edit = { id: string; previous?: Album; value?: Album }
type State = {
  albums: Album[]
  ready: boolean
  connected: boolean
  busy: boolean
  pending: boolean
  error: LocalizedError | null
  conflict: boolean
}

const key = 'spun:pending'
const authKey = 'spun:github'
const draftPrefix = 'spun:edit:'
const empty: Snapshot = { albums: [], sha: '' }
let base = empty
let state: State = {
  albums: [], ready: false, connected: false, busy: false,
  pending: false, error: null, conflict: false,
}
let token = ''
let timer: number
const listeners = new Set<() => void>()

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const getState = () => state
function update(patch: Partial<State>) {
  state = { ...state, ...patch }
  listeners.forEach(listener => listener())
}

function report(reason: unknown) {
  update({
    error: reason instanceof LocalizedError ? reason
      : new LocalizedError('读取或保存专辑时发生错误。', 'Spun could not read or save your albums.'),
    conflict: reason instanceof MergeConflict,
  })
}

// 仅保存等待上传的改动，已同步的专辑在下次访问时从私有仓库读取。
function persist() {
  if (state.pending) return set(key, { base, albums: state.albums })
  return del(key)
}

function schedule(delay = 700) {
  clearTimeout(timer)
  if (token && !state.conflict) timer = window.setTimeout(() => sync(), delay)
}

function replaceAlbum(albums: Album[], id: string, value?: Album) {
  if (!value) return albums.filter(a => a.id !== id)
  return albums.some(a => a.id === id)
    ? albums.map(a => a.id === id ? value : a)
    : [...albums, value]
}

function edit(id: string, value?: Album) {
  // 浏览器可能在 IndexedDB 提交前关闭页面，立即保存正在修改的这张专辑。
  const draft = draftPrefix + id
  const edit: Edit = { id, previous: base.albums.find(a => a.id === id), value }
  const serialized = JSON.stringify(edit)
  localStorage.setItem(draft, serialized)
  update({ albums: replaceAlbum(state.albums, id, value), pending: true })
  void persist().then(() => {
    if (localStorage.getItem(draft) === serialized) localStorage.removeItem(draft)
  }).catch(report)
  schedule(value ? 700 : 0)
}

export function putAlbum(album: Album) {
  albumSchema.parse(album)
  edit(album.id, album)
}

export function removeAlbum(id: string) {
  edit(id)
}

export async function sync(resolution?: 'local' | 'remote') {
  if (state.busy || !token || (state.conflict && !resolution)) return
  clearTimeout(timer)
  update({ busy: true, error: null, conflict: false })
  try {
    if (!base.sha || !state.pending || resolution) {
      const remote = await loadLibrary(token)
      const albums = mergeAlbums(base.albums, state.albums, remote.albums, resolution)
      base = remote
      update({ connected: true, albums, pending: !equal(albums, base.albums) })
      await persist()
    }
    if (state.pending) {
      const submitted = state.albums
      const saved = await saveLibrary(token, base, submitted)
      // 上传期间仍然允许输入。保存成功后保留本机刚写入的文字。
      const albums = state.albums === submitted
        ? saved.albums : mergeAlbums(submitted, state.albums, saved.albums)
      base = saved
      update({ albums, pending: !equal(albums, saved.albums), connected: true })
      await persist()
    }
  } catch (error) {
    report(error)
  } finally {
    update({ busy: false, ready: true })
    if (state.pending && !state.error) schedule()
  }
}

export async function connect(value: string, remember: boolean) {
  if (state.busy) return
  token = value.trim()
  base = { ...base, sha: '' }
  update({ connected: false, conflict: false })
  await sync()
  if (state.connected || state.conflict) {
    sessionStorage.removeItem(authKey)
    localStorage.removeItem(authKey)
    const storage = remember ? localStorage : sessionStorage
    storage.setItem(authKey, token)
  }
}

export function disconnect() {
  if (state.busy || state.pending) return
  token = ''
  base = empty
  sessionStorage.removeItem(authKey)
  localStorage.removeItem(authKey)
  update({ connected: false, albums: [], error: null, conflict: false })
}

export async function openLibrary() {
  const changes = await get<Changes>(key)
  if (changes) {
    base = changes.base
    update({ albums: changes.albums, pending: true })
  }
  for (const draft of Object.keys(localStorage).filter(name => name.startsWith(draftPrefix))) {
    const data = localStorage.getItem(draft)
    if (!data) continue
    const { id, previous, value }: Edit = JSON.parse(data)
    if (value) albumSchema.parse(value)
    if (!changes && previous) base = { ...base, albums: replaceAlbum(base.albums, id, previous) }
    update({ pending: true, albums: replaceAlbum(state.albums, id, value) })
    await persist()
    if (localStorage.getItem(draft) === data) localStorage.removeItem(draft)
  }
  token = sessionStorage.getItem(authKey) || localStorage.getItem(authKey) || ''
  if (token) await sync()
  update({ ready: true })
  window.addEventListener('online', () => sync())
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || state.pending) void sync()
  })
}
