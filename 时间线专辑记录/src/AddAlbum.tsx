import { useEffect, useLayoutEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, Check, ChevronRight, Disc3, ExternalLink, PenLine, Search } from 'lucide-react'
import { z } from 'zod'
import { lookupAlbum, searchAlbums, type SearchResult } from './itunes'
import { Modal } from './Modal'
import { albumSchema, type Album, type Track } from './model'
import './add.css'

type Props = {
  albums: Album[]
  onClose: () => void
  onAdd: (album: Album) => void
}

const regions = {
  US: '美国', CN: '中国大陆', HK: '中国香港', TW: '中国台湾', JP: '日本', KR: '韩国', GB: '英国',
}

function requestMessage(error: unknown) {
  if (error instanceof z.ZodError) return 'iTunes 返回的专辑信息格式有误。'
  if (error instanceof TypeError) return '无法连接 iTunes，请检查网络连接。'
  if (error instanceof DOMException && error.name === 'TimeoutError') return '连接 iTunes 超时，请重试。'
  return error instanceof Error ? error.message : '无法读取专辑信息。'
}

function AlbumInfo({ album }: { album: SearchResult }) {
  return <>
    {album.artwork
      ? <img src={album.artwork.replace('1000x1000bb', '300x300bb')} alt="" loading="lazy" />
      : <Disc3 className="catalog-cover" />}
    <span className="catalog-info">
      <strong>{album.title}</strong>
      <span>{[album.artist, album.releaseDate, album.trackCount && album.trackCount + ' 项'].filter(Boolean).join(' · ')}</span>
    </span>
  </>
}

function Preview({ selected, onBack, onAdd, onEdit }: {
  selected: SearchResult
  onBack: () => void
  onAdd: Props['onAdd']
  onEdit: (album: Album) => void
}) {
  const [album, setAlbum] = useState<Album>()
  const [error, setError] = useState('')
  useEffect(() => {
    const request = new AbortController()
    lookupAlbum(selected.collectionId, selected.country, request.signal).then(
      value => { if (!request.signal.aborted) setAlbum(value) },
      reason => { if (!request.signal.aborted) setError(requestMessage(reason)) },
    )
    return () => request.abort()
  }, [selected])

  return <section className="catalog-preview">
    <button className="catalog-back" onClick={onBack}><ArrowLeft size={15} />返回搜索结果</button>
    <div className="catalog-row">
      <AlbumInfo album={selected} />
      {selected.storeUrl && <a href={selected.storeUrl} target="_blank" rel="noreferrer">
        iTunes <ExternalLink size={13} />
      </a>}
    </div>
    {error && <p role="alert">{error}</p>}
    {!album && !error && <p role="status">正在读取曲目…</p>}
    {album && <>
      {album.country !== selected.country &&
        <p>已从 iTunes {regions[album.country as keyof typeof regions]}区读取同一版本的曲目。</p>}
      {selected.trackCount && selected.trackCount > album.tracks.length
        ? <p role="status">iTunes 标注 {selected.trackCount} 项，提供了 {album.tracks.length} 首歌曲。
          <button className="catalog-edit" onClick={() => onEdit(album)}>手动补充</button>
        </p> : null}
      <ol className="catalog-tracks">
        {album.tracks.map((track, index) => <li key={track.id}>
          {track.disc !== album.tracks[index - 1]?.disc && album.tracks.at(-1)!.disc > 1 &&
            <strong>第 {track.disc} 张碟</strong>}
          <span>{track.number}</span>{track.title}
        </li>)}
      </ol>
      <div className="catalog-actions">
        <span>共 {album.tracks.length} 首</span>
        <button className="primary" onClick={() => onAdd({ ...album, addedAt: new Date().toISOString() })}>
          添加专辑
        </button>
      </div>
    </>}
  </section>
}

function SearchPanel({ albums, onAdd, onEdit }: Pick<Props, 'albums' | 'onAdd'> & {
  onEdit: (album: Album) => void
}) {
  const [query, setQuery] = useState('')
  const [country, setCountry] = useState('US')
  const [results, setResults] = useState<SearchResult[]>([])
  const [selected, setSelected] = useState<SearchResult>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [composing, setComposing] = useState(false)
  const term = query.trim()
  useLayoutEffect(() => {
    setResults([])
    setError('')
    setLoading(Boolean(term))
    if (!term || composing) return
    const request = new AbortController()
    const timer = window.setTimeout(() => {
      searchAlbums(term, country, request.signal).then(
        value => { if (!request.signal.aborted) setResults(value) },
        reason => { if (!request.signal.aborted) setError(requestMessage(reason)) },
      ).finally(() => { if (!request.signal.aborted) setLoading(false) })
    }, 650)
    return () => {
      window.clearTimeout(timer)
      request.abort()
    }
  }, [term, country, composing])

  const recorded = new Set(albums.map(album => album.id))
  if (selected && !recorded.has(selected.id)) return <Preview selected={selected}
    onBack={() => setSelected(undefined)} onAdd={onAdd} onEdit={onEdit} />
  return <section>
    <div className="catalog-search">
      <input type="search" value={query} autoFocus enterKeyHint="search" aria-label="专辑名或歌手名"
        placeholder="专辑名或歌手名" onChange={event => setQuery(event.target.value)}
        onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur()
        }} />
      <select aria-label="iTunes 地区" value={country} onChange={event => setCountry(event.target.value)}>
        {Object.entries(regions).map(([code, name]) => <option value={code} key={code}>{name}</option>)}
      </select>
    </div>
    {error && <p role="alert">{error}</p>}
    {loading && <p role="status">正在搜索 iTunes…</p>}
    {results.length > 0 && results[0].country !== country &&
      <p>所选地区没有结果，正在显示 iTunes {regions[results[0].country as keyof typeof regions]}区的专辑。</p>}
    {!loading && term && !results.length && !error &&
      <p role="status">没有找到专辑，请尝试其他地区或手动填写。</p>}
    {results.length > 0 && <div className="catalog-results">
      {results.map(album => {
        const exists = recorded.has(album.id)
        return <button key={album.id} className="catalog-row" disabled={exists} onClick={() => setSelected(album)}>
          <AlbumInfo album={album} />
          {exists ? <span><Check size={13} /> 已记录</span> : <ChevronRight size={16} />}
        </button>
      })}
    </div>}
  </section>
}

function trackList(text: string, artist: string, source?: Album) {
  const tracks: Track[] = []
  let disc = 1
  let number = 0
  for (const line of text.trim().split('\n')) {
    const title = line.trim()
    if (!title) {
      if (number > 0) disc++
      number = 0
      continue
    }
    number++
    const match = source?.tracks.find(track =>
      track.number === number && track.disc === disc && track.title === title)
    tracks.push(match ?? {
      id: crypto.randomUUID(), title, artist, disc, number, durationMs: 0, rating: 0, review: '',
    })
  }
  return tracks
}

function ManualPanel({ albums, onAdd, source }: Pick<Props, 'albums' | 'onAdd'> & { source?: Album }) {
  const [error, setError] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const read = (name: string) => String(form.get(name) ?? '').trim()
    const title = read('title')
    const artist = read('artist')
    const releaseDate = read('releaseDate')
    const artwork = read('artwork')
    if (!title || !artist) return setError('请填写专辑名和歌手名。')
    if (!albumSchema.shape.releaseDate.safeParse(releaseDate).success) {
      return setError('请填写四位年份或完整的发行日期，例如 2001-09-14。')
    }
    if (!albumSchema.shape.artwork.safeParse(artwork).success) {
      return setError('封面网址需要使用 HTTPS。')
    }
    const tracks = trackList(read('tracks'), artist, source)
    if (albums.some(album => album.id === source?.id || (album.artist === artist && album.title === title &&
      album.releaseDate === releaseDate && album.tracks.length === tracks.length &&
      album.tracks.every((track, index) => track.title === tracks[index].title)))) {
      return setError('这张专辑已经记录。')
    }
    onAdd({
      ...source,
      id: source?.id ?? crypto.randomUUID(),
      title, artist, releaseDate, artwork, tracks,
      addedAt: new Date().toISOString(), finishedOn: '', rating: 0, review: '',
    })
  }
  const tracks = source?.tracks.map((track, index, all) =>
    (index && all[index - 1].disc !== track.disc ? '\n' : '') + track.title).join('\n')
  return <form className="catalog-form" onSubmit={submit}>
    <label>专辑名<input required name="title" autoComplete="off" defaultValue={source?.title} /></label>
    <label>歌手名<input required name="artist" autoComplete="off" defaultValue={source?.artist} /></label>
    <label>发行日期<input name="releaseDate" placeholder="年份或 YYYY-MM-DD" defaultValue={source?.releaseDate} /></label>
    <label>封面网址<input name="artwork" type="url" placeholder="https://" defaultValue={source?.artwork} /></label>
    <label>曲目列表<textarea name="tracks" rows={5} defaultValue={tracks}
      placeholder="每行填写一首曲名，多张碟之间留出空行" /></label>
    {error && <p role="alert">{error}</p>}
    <button type="submit" className="primary">添加专辑</button>
  </form>
}

export function AddAlbum({ albums, onClose, onAdd }: Props) {
  const [manual, setManual] = useState(false)
  const [source, setSource] = useState<Album>()
  return <Modal title="记录新专辑" onClose={onClose}>
    <div className="catalog">
      <div className="catalog-tabs">
        <button aria-pressed={!manual} onClick={() => setManual(false)}><Search size={15} />搜索专辑</button>
        <button aria-pressed={manual} onClick={() => setManual(true)}><PenLine size={15} />手动填写</button>
      </div>
      <div hidden={manual}>
        <SearchPanel albums={albums} onAdd={onAdd} onEdit={album => { setSource(album); setManual(true) }} />
      </div>
      <div hidden={!manual}>
        <ManualPanel key={source?.id ?? 'manual'} albums={albums} onAdd={onAdd} source={source} />
      </div>
    </div>
  </Modal>
}
