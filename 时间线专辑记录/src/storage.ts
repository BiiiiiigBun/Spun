import { del, delMany, getMany, set } from 'idb-keyval'
import type { Snapshot } from './github'
import type { Album } from './model'

type LocalLibrary = { base: Snapshot; albums?: Album[] }
const key = 'spun:library'
const pendingKey = 'spun:pending'

// 一次写入同一个版本的快照和本机修改。空数组表示本机已删除全部专辑。
export function saveLocal(base: Snapshot, albums?: Album[]) {
  return set(key, albums ? { base, albums } : { base })
}

export async function loadLocal() {
  const [saved, pending] = await getMany<LocalLibrary>([key, pendingKey])
  if (pending) {
    if (!saved) await saveLocal(pending.base, pending.albums)
    await del(pendingKey)
  }
  return saved ?? pending
}

export function clearLocal() {
  return delMany([key, pendingKey])
}
