import equal from 'fast-deep-equal'
import { loadLibrary, saveLibrary, mergeAlbums, MergeConflict, type Snapshot } from './github'
import { LocalizedError } from './messages'
import { albumSchema, type Album } from './model'
import { cacheCovers, clearCovers, type CoverStatus } from './offline'
import { clearLocal, loadLocal, saveLocal } from './storage'

type Edit = { id: string; previous?: Album; value?: Album }
type State = {
  albums: Album[]
  ready: boolean
  online: boolean
  coverStatus: CoverStatus
  connected: boolean
  busy: boolean
  pending: boolean
  error: LocalizedError | null
  conflict: boolean
}

const authKey = 'spun:github'
const draftPrefix = 'spun:edit:'
const empty: Snapshot = { albums: [], sha: '' }
let base = empty
let state: State = {
  albums: [], ready: false, online: navigator.onLine, connected: false, busy: false,
  pending: false, error: null, conflict: false, coverStatus: null,
}
let token = ''
let timer: number
let reconnected = false
const listeners = new Set<() => void>()

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const getState = () => state
function update(patch: Partial<State>) {
  state = { ...state, ...patch }
  listeners.forEach(listener => listener())
  if (state.ready && patch.albums) cacheCovers(state.albums, showCoverStatus)
}

function showCoverStatus(coverStatus: CoverStatus) {
  update({ coverStatus })
}

function report(reason: unknown) {
  update({
    error: reason instanceof LocalizedError ? reason
      : new LocalizedError('读取或保存专辑时发生错误。', 'Spun could not read or save your albums.'),
    conflict: reason instanceof MergeConflict,
  })
}

function persist() {
  return saveLocal(base, state.pending ? state.albums : undefined)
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
  if (state.busy || !state.online || !token || (state.conflict && !resolution)) return
  clearTimeout(timer)
  update({ busy: true, error: null, conflict: false })
  try {
    if (!base.sha || !state.pending || resolution) {
      const remote = await loadLibrary(token, base)
      if (remote !== base) {
        const albums = mergeAlbums(base.albums, state.albums, remote.albums, resolution)
        base = remote
        update({ connected: true, albums, pending: !equal(albums, base.albums) })
        await persist()
      }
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
    update({ busy: false })
    if (reconnected && state.online) schedule(0)
    else if (state.pending && !state.error) schedule()
    reconnected = false
  }
}

export async function connect(value: string, remember: boolean) {
  if (state.busy || !state.online) return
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

export async function disconnect() {
  if (state.busy || state.pending) return
  clearTimeout(timer)
  token = ''
  base = empty
  sessionStorage.removeItem(authKey)
  localStorage.removeItem(authKey)
  const cleared = Promise.all([clearLocal(), clearCovers()])
  update({ connected: false, albums: [], error: null, conflict: false })
  await cleared
}

export async function openLibrary() {
  const saved = await loadLocal()
  if (saved) {
    base = saved.base
    update({ albums: saved.albums ?? base.albums, pending: saved.albums !== undefined })
  }
  for (const draft of Object.keys(localStorage).filter(name => name.startsWith(draftPrefix))) {
    const data = localStorage.getItem(draft)
    if (!data) continue
    const { id, previous, value }: Edit = JSON.parse(data)
    if (value) albumSchema.parse(value)
    if (!saved && previous) base = { ...base, albums: replaceAlbum(base.albums, id, previous) }
    update({ pending: true, albums: replaceAlbum(state.albums, id, value) })
    await persist()
    if (localStorage.getItem(draft) === data) localStorage.removeItem(draft)
  }
  token = sessionStorage.getItem(authKey) || localStorage.getItem(authKey) || ''
  update({ ready: true, connected: !!token, online: navigator.onLine })
  cacheCovers(state.albums, showCoverStatus, true)
  window.addEventListener('offline', () => update({ online: false }))
  window.addEventListener('online', () => {
    update({ online: true })
    cacheCovers(state.albums, showCoverStatus, true)
    if (state.busy) reconnected = true
    else void sync()
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || state.pending) void sync()
  })
  if (token) void sync()
}
