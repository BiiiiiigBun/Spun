import equal from 'fast-deep-equal'
import { Base64 } from 'js-base64'
import { z } from 'zod'
import { LocalizedError } from './messages.ts'
import { albumSchema, type Album } from './model.ts'
import { mergeAlbums } from './merge.ts'

export { mergeAlbums, MergeConflict } from './merge.ts'
export type Snapshot = { sha: string; albums: Album[] }

const repo = 'https://api.github.com/repos/BiiiiiigBun/Spun-data'
const path = '/contents/data/albums.json'
const shaSchema = z.string().regex(/^[a-f0-9]{40}$/)
const fileSchema = z.object({
  type: z.literal('file'), sha: shaSchema,
  encoding: z.enum(['base64', 'none']), content: z.string(),
})
const writeSchema = z.object({ content: z.object({ sha: shaSchema }) })
const librarySchema = z.strictObject({ version: z.literal(1), albums: z.array(albumSchema) })

function validateLibrary(value: unknown) {
  const data = librarySchema.safeParse(value)
  if (!data.success) throw new LocalizedError('专辑资料格式不正确，请检查 data/albums.json。',
    'The album data has an invalid format. Check data/albums.json.')
  const { albums } = data.data
  const unique = (items: { id: string }[]) => new Set(items.map(item => item.id)).size === items.length
  if (!unique(albums) || albums.some(album => !unique(album.tracks))) {
    throw new LocalizedError('专辑或曲目的编号重复，请检查 data/albums.json。',
      'Check data/albums.json for duplicate album or track IDs.')
  }
  return data.data
}

async function request(token: string, resource: string, accept: string, body?: string) {
  if (!token.trim()) throw new LocalizedError('请填写 GitHub 访问令牌。', 'Enter your GitHub access token.')
  const response = await fetch(repo + resource, {
    method: body ? 'PUT' : 'GET', body, cache: 'no-store', redirect: 'error',
    signal: AbortSignal.timeout(45_000),
    headers: {
      Authorization: `Bearer ${token.trim()}`,
      Accept: accept,
      ...(body && { 'Content-Type': 'application/json' }),
    },
  }).catch(() => {
    throw new LocalizedError('无法连接 GitHub，请检查网络后重试。',
      'Could not reach GitHub. Check your connection and try again.')
  })
  if (response.ok || (body && response.status === 409)) return response
  if (response.status === 401) throw new LocalizedError('GitHub 访问令牌无效或已过期，请重新连接。',
    'Your GitHub access token is invalid or has expired. Reconnect with a new token.')
  if (response.status === 429 || response.headers.get('X-RateLimit-Remaining') === '0') {
    throw new LocalizedError('GitHub 暂时限制了请求次数，请稍后重试。',
      'GitHub has temporarily limited requests. Try again later.')
  }
  if (response.status === 403 || response.status === 404) {
    throw new LocalizedError('无法访问 Spun-data 的 data/albums.json，请检查令牌的仓库选择和 Contents 读写权限。',
      'Cannot access data/albums.json in Spun-data. Check that your token has access to this repository and that Contents is set to Read and write.')
  }
  throw new LocalizedError(`GitHub 同步失败（HTTP ${response.status}），请稍后重试。`,
    `GitHub sync failed (HTTP ${response.status}). Try again later.`)
}

export async function loadLibrary(token: string, snapshot?: Snapshot): Promise<Snapshot> {
  const response = await request(token, path + '?ref=main', 'application/vnd.github.object+json')
  const file = fileSchema.parse(await response.json())
  if (snapshot?.sha === file.sha) return snapshot
  // 超过 1 MB 时，GitHub 只返回文件信息。按同一个 SHA 读取正文，确保版本一致。
  const value = file.encoding === 'base64'
    ? JSON.parse(Base64.decode(file.content))
    : await (await request(token, '/git/blobs/' + file.sha, 'application/vnd.github.raw+json')).json()
  return { sha: file.sha, albums: validateLibrary(value).albums }
}

export async function saveLibrary(token: string, base: Snapshot, albums: Album[]): Promise<Snapshot> {
  let current = base
  let pending = albums
  for (let attempt = 0; attempt < 3; attempt++) {
    if (equal(current.albums, pending)) return current
    const data = validateLibrary({ version: 1, albums: pending })
    const body = JSON.stringify({
      branch: 'main', sha: shaSchema.parse(current.sha), message: '更新专辑记录',
      content: Base64.encode(JSON.stringify(data) + '\n'),
    })
    const response = await request(token, path, 'application/vnd.github+json', body)
    if (response.ok) {
      const { content } = writeSchema.parse(await response.json())
      return { sha: content.sha, albums: data.albums }
    }
    current = await loadLibrary(token)
    // 每次都从用户开始编辑时的版本计算修改，以免把其他设备的变动当作本机编辑。
    pending = mergeAlbums(base.albums, albums, current.albums)
  }
  throw new LocalizedError('其他设备正在更新专辑记录，请稍后重试。',
    'Another device is updating your albums. Try again later.')
}
