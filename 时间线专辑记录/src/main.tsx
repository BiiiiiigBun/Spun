import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, ListMusic, Plus, X } from 'lucide-react'
import './style.css'
import { Account } from './Account'
import { AddAlbum } from './AddAlbum'
import { CoverFlow } from './CoverFlow'
import { discovery } from './discovery'
import { lookupAlbum } from './itunes'
import { getState, openLibrary, putAlbum, subscribe } from './library'
import { Modal } from './Modal'
import { sortAlbums, sortLabels, type Album, type Sort } from './model'
import { Reviews, Stars } from './Reviews'

const center = discovery[Math.floor(discovery.length / 2)]
const catalog = new Map<string, Promise<Album>>()
function fetchAlbum(album: Album) {
  if (!album.collectionId) throw new Error('缺少 iTunes 专辑编号。')
  const pending = catalog.get(album.id)
  if (pending) return pending
  const request = lookupAlbum(album.collectionId, album.country).catch(reason => {
    catalog.delete(album.id)
    throw reason
  })
  catalog.set(album.id, request)
  return request
}

function App() {
  const library = useSyncExternalStore(subscribe, getState)
  const [sort, setSort] = useState<Sort>('releaseDate')
  const [selectedId, setSelectedId] = useState('')
  const [browsing, setBrowsing] = useState(false)
  const [flipped, setFlipped] = useState(false)
  const [add, setAdd] = useState(false)
  const [list, setList] = useState(false)
  const [query, setQuery] = useState('')
  const [details, setDetails] = useState<Album>()
  const [loading, setLoading] = useState(false)
  const [problem, setProblem] = useState('')
  const [pendingRating, setPendingRating] = useState(0)
  const nextRating = useRef(0)
  const recording = useRef(false)
  const preview = browsing || !library.albums.length
  const albums = useMemo(() => preview ? discovery : sortAlbums(library.albums, sort),
    [preview, library.albums, sort])
  const index = albums.findIndex(album => album.id === selectedId)
  const selected = index >= 0 ? index : preview ? discovery.indexOf(center) : albums.length - 1
  const active = albums[selected]
  const recorded = library.albums.find(a => a.id === active.id)
  const album = recorded ?? (details?.id === active.id ? details : active)
  const matches = albums.filter(a => [a.title, a.artist].some(
    value => value.toLowerCase().includes(query.trim().toLowerCase())))

  useEffect(() => {
    if (!flipped || recorded || !preview) {
      if (!recording.current) setLoading(false)
      return
    }
    let ignore = false
    setLoading(true)
    fetchAlbum(active).then(value => {
      if (!ignore) setDetails(value)
    }, () => {
      if (!ignore) setProblem('无法读取 iTunes 曲目，请检查网络并重新打开专辑。')
    }).finally(() => { if (!ignore) setLoading(false) })
    return () => { ignore = true }
  }, [flipped, active, recorded, preview])

  function select(album: Album, flip: boolean) {
    setSelectedId(album.id)
    setFlipped(flip)
    setProblem('')
    setList(false)
    setQuery('')
  }

  function record(value: Album, keepOpen = false) {
    putAlbum(value)
    select(value, keepOpen)
    setBrowsing(false)
    setAdd(false)
  }

  async function recordSelection(rating: number) {
    if (recorded) return putAlbum({ ...recorded, rating })
    setProblem('')
    nextRating.current = rating
    setPendingRating(rating)
    if (recording.current) return
    recording.current = true
    setLoading(true)
    try {
      const value = await fetchAlbum(active)
      record({ ...value, addedAt: new Date().toISOString(), rating: nextRating.current }, flipped)
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : '无法读取 iTunes，请检查网络后重试。')
    } finally {
      recording.current = false
      setLoading(false)
      setPendingRating(0)
    }
  }

  return <>
    <header className="toolbar">
      <div className="brand"><img src="./spun.svg" alt="" width="32" height="32" />Spun</div>
      <div className="sort" role="group" aria-label="时间线排序">
        {(Object.keys(sortLabels) as Sort[]).map(key =>
          <button key={key} aria-pressed={(preview ? 'releaseDate' : sort) === key}
            title={preview && key !== 'releaseDate' ? '记录专辑后可按' + sortLabels[key] + '排列' : undefined}
            disabled={flipped || (preview && key !== 'releaseDate' && !library.albums.length)}
            onClick={() => {
              if (preview && key !== 'releaseDate') setBrowsing(false)
              setSort(key)
              setSelectedId(active.id)
            }}>{sortLabels[key]}</button>)}
      </div>
      <div className="tools">
        <Account />
        <button className="silver" disabled={!library.ready} onClick={() => setAdd(true)}><Plus size={17} strokeWidth={2.4} />记录新专辑</button>
      </div>
    </header>
    {library.ready
      ? <CoverFlow albums={albums} selected={selected} flipped={flipped}
        sort={preview ? 'releaseDate' : sort} onSelect={select} onClose={() => setFlipped(false)}
        back={<Reviews key={album.id} album={album} preview={!recorded} loading={loading && !recorded}
          onAdd={() => recordSelection(0)} onClose={() => setFlipped(false)} />}
        caption={<>
          <Stars name="专辑评分" value={recorded?.rating ?? pendingRating} onRate={recordSelection} />
          {preview && <button className="quick-add" disabled={loading} onClick={() => recorded
            ? setBrowsing(false) : recordSelection(0)}>
            {recorded ? '查看我的记录' : loading ? '正在读取…' : <><Plus size={14} />记录这张专辑</>}
          </button>}
        </>}
        footLeft={<button className="foot-link" onClick={() => setList(true)}>
          <ListMusic size={18} />{preview ? 'iTunes 精选' : '我的专辑'}<span>{selected + 1} / {albums.length}</span>
        </button>}
        footRight={active.storeUrl && <a href={active.storeUrl} target="_blank" rel="noreferrer" className="foot-link">
          在 iTunes 查看 <ArrowUpRight size={15} />
        </a>} />
      : <div className="opening">正在读取专辑…</div>}
    {problem && <div className="problem" role="alert">{problem}
      <button className="icon" onClick={() => setProblem('')} aria-label="关闭提示"><X size={14} /></button>
    </div>}
    {add && <AddAlbum albums={library.albums} onClose={() => setAdd(false)} onAdd={value => record(value)} />}
    {list && <Modal title={preview ? 'iTunes 精选' : '我的专辑'} onClose={() => setList(false)}>
      <div className="jump">
        {preview && <p>这里展示的是 iTunes 专辑。点击星星评分或选择「记录这张专辑」即可加入我的专辑。</p>}
        {library.albums.length > 0 && <button className="switch" onClick={() => {
          setBrowsing(!preview)
          setSelectedId('')
          setQuery('')
          setList(false)
        }}>{preview ? '返回我的专辑' : '浏览 iTunes 精选'}</button>}
        <input type="search" value={query} onChange={event => setQuery(event.target.value)}
          placeholder="查找专辑或歌手" aria-label="查找专辑或歌手" />
        {matches.map(a => <button className="jump-item" key={a.id} onClick={() => select(a, false)}>
          {a.artwork && <img src={a.artwork} loading="lazy" alt="" />}
          <span>{a.title}<small>{a.artist}</small></span>
        </button>)}
        {!matches.length && <p>没有符合条件的专辑。</p>}
      </div>
    </Modal>}
  </>
}

const root = createRoot(document.getElementById('root')!)
root.render(<App />)
void openLibrary().catch(() => root.render(<p role="alert">无法读取本机记录，请允许浏览器保存此网站的数据并重新打开。</p>))
