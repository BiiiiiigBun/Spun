import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, Globe, ListMusic, Plus, X } from 'lucide-react'
import './style.css'
import { Account } from './Account'
import { AddAlbum } from './AddAlbum'
import { CoverFlow } from './CoverFlow'
import { discovery } from './discovery'
import { lookupAlbum } from './itunes'
import { initialLanguage, LanguageContext, saveLanguage } from './language'
import { getState, openLibrary, putAlbum, subscribe } from './library'
import { LocalizedError, textByLanguage, type Language } from './messages'
import { Modal } from './Modal'
import { sortAlbums, type Album, type Sort } from './model'
import { Reviews, Stars } from './Reviews'

const center = discovery[Math.floor(discovery.length / 2)]
const catalog = new Map<string, Promise<Album>>()
function fetchAlbum(album: Album) {
  if (!album.collectionId) throw new LocalizedError('缺少 iTunes 专辑编号。', 'The iTunes album ID is missing.')
  const pending = catalog.get(album.id)
  if (pending) return pending
  const request = lookupAlbum(album.collectionId, album.country).catch(reason => {
    catalog.delete(album.id)
    throw reason
  })
  catalog.set(album.id, request)
  return request
}

function App({ initial }: { initial: Language }) {
  const [language, setLanguage] = useState(initial)
  const t = textByLanguage[language]
  const sortLabels: Record<Sort, string> = {
    releaseDate: t('发行时间', 'Released'), addedAt: t('添加时间', 'Added'), finishedOn: t('听完时间', 'Finished'),
  }
  useLayoutEffect(() => {
    document.documentElement.lang = t('zh-CN', 'en')
    document.title = t('Spun · 专辑时间线', 'Spun · Album timeline')
  }, [t])
  function switchLanguage() {
    const next = language === 'zh' ? 'en' : 'zh'
    saveLanguage(next)
    setLanguage(next)
  }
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
  const [problem, setProblem] = useState<LocalizedError>()
  const [pendingRating, setPendingRating] = useState(0)
  const nextRating = useRef(0)
  const recording = useRef(false)
  const preview = browsing || !library.albums.length
  const listTitle = preview ? t('iTunes 精选', 'iTunes picks') : t('我的专辑', 'My albums')
  const findAlbum = t('查找专辑或歌手', 'Find an album or artist')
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
      if (!ignore) setProblem(new LocalizedError(
        '无法读取 iTunes 曲目，请检查网络并重新打开专辑。',
        'Could not load tracks from iTunes. Check your connection and reopen the album.',
      ))
    }).finally(() => { if (!ignore) setLoading(false) })
    return () => { ignore = true }
  }, [flipped, active, recorded, preview])

  function select(album: Album, flip: boolean) {
    setSelectedId(album.id)
    setFlipped(flip)
    setProblem(undefined)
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
    setProblem(undefined)
    nextRating.current = rating
    setPendingRating(rating)
    if (recording.current) return
    recording.current = true
    setLoading(true)
    try {
      const value = await fetchAlbum(active)
      record({ ...value, addedAt: new Date().toISOString(), rating: nextRating.current }, flipped)
    } catch (reason) {
      setProblem(reason instanceof LocalizedError ? reason : new LocalizedError(
        '无法记录这张专辑，请检查网络和本机存储后重试。',
        'Could not save this album. Check your connection and browser storage, then try again.',
      ))
    } finally {
      recording.current = false
      setLoading(false)
      setPendingRating(0)
    }
  }

  return <LanguageContext value={language}>
    <header className="toolbar">
      <div className="identity">
        <div className="brand"><img src="./spun.svg" alt="" width="32" height="32" />Spun</div>
        <button className="language" lang={t('en', 'zh-CN')} onClick={switchLanguage}
          title={t('Switch to English', '切换到中文')}>
          <Globe size={15} />{t('English', '中文')}
        </button>
      </div>
      <div className="sort" role="group" aria-label={t('时间线排序', 'Sort timeline')}>
        {(Object.keys(sortLabels) as Sort[]).map(key =>
          <button key={key} aria-pressed={(preview ? 'releaseDate' : sort) === key}
            title={preview && key !== 'releaseDate' ? t('记录专辑后可按' + sortLabels[key] + '排列',
              key === 'addedAt' ? 'Log an album to sort by date added' : 'Log an album to sort by date finished') : undefined}
            disabled={flipped || (preview && key !== 'releaseDate' && !library.albums.length)}
            onClick={() => {
              if (preview && key !== 'releaseDate') setBrowsing(false)
              setSort(key)
              setSelectedId(active.id)
            }}>{sortLabels[key]}</button>)}
      </div>
      <div className="tools">
        <Account />
        <button className="silver" disabled={!library.ready} onClick={() => setAdd(true)}>
          <Plus size={17} strokeWidth={2.4} />{t('记录新专辑', 'Log an album')}
        </button>
      </div>
    </header>
    {library.ready
      ? <CoverFlow albums={albums} selected={selected} flipped={flipped}
        sort={preview ? 'releaseDate' : sort} onSelect={select}
        caption={<>
          <Stars name={t('专辑评分', 'Album rating')} value={recorded?.rating ?? pendingRating} onRate={recordSelection} />
          {preview && <button className="quick-add" disabled={loading} onClick={() => recorded
            ? setBrowsing(false) : recordSelection(0)}>
            {recorded ? t('查看我的记录', 'View my entry') : loading ? t('正在读取…', 'Loading…')
              : <><Plus size={14} />{t('记录这张专辑', 'Log this album')}</>}
          </button>}
        </>}
        footLeft={<button className="foot-link" onClick={() => setList(true)}>
          <ListMusic size={18} />{listTitle}<span>{selected + 1} / {albums.length}</span>
        </button>}
        footRight={active.storeUrl && <a href={active.storeUrl} target="_blank" rel="noreferrer" className="foot-link">
          {t('在 iTunes 查看', 'View on iTunes')} <ArrowUpRight size={15} />
        </a>} />
      : <div className="opening">{t('正在读取专辑…', 'Loading albums…')}</div>}
    <Reviews key={album.id} open={flipped} album={album} preview={!recorded} loading={loading && !recorded}
      error={problem?.translate(t) ?? ''} onAdd={() => recordSelection(0)} onClose={() => select(active, false)} />
    {problem && !flipped && <div className="problem" role="alert">{problem.translate(t)}
      <button className="icon" onClick={() => setProblem(undefined)} aria-label={t('关闭提示', 'Dismiss message')}><X size={14} /></button>
    </div>}
    {add && <AddAlbum albums={library.albums} onClose={() => setAdd(false)} onAdd={value => record(value)} />}
    {list && <Modal title={listTitle} onClose={() => setList(false)}>
      <div className="jump">
        {preview && <p>{t('这里展示的是 iTunes 专辑。点击星星评分或选择「记录这张专辑」即可加入我的专辑。',
          'Rate an album or select “Log this album” to add it to My albums.')}</p>}
        {library.albums.length > 0 && <button className="switch" onClick={() => {
          setBrowsing(!preview)
          setSelectedId('')
          setQuery('')
          setList(false)
        }}>{preview ? t('返回我的专辑', 'Back to My albums') : t('浏览 iTunes 精选', 'Browse iTunes picks')}</button>}
        <input type="search" value={query} onChange={event => setQuery(event.target.value)}
          placeholder={findAlbum} aria-label={findAlbum} />
        {matches.map(a => <button className="jump-item" key={a.id} onClick={() => select(a, false)}>
          {a.artwork && <img src={a.artwork} loading="lazy" alt="" />}
          <span>{a.title}<small>{a.artist}</small></span>
        </button>)}
        {!matches.length && <p>{t('没有符合条件的专辑。', 'No matching albums.')}</p>}
      </div>
    </Modal>}
  </LanguageContext>
}

const root = createRoot(document.getElementById('root')!)
async function start() {
  root.render(<App initial={initialLanguage()} />)
  await openLibrary()
}
void start().catch(() => {
  const t = textByLanguage[document.documentElement.lang === 'en' ? 'en' : 'zh']
  root.render(<p role="alert">{t('无法读取本机记录，请允许浏览器保存此网站的数据并重新打开。',
    'Could not load your albums. Allow this site to store data in your browser and reopen it.')}</p>)
})
