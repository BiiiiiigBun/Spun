import { useEffect, useLayoutEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, Check, ChevronRight, Disc3, ExternalLink, PenLine, Search } from 'lucide-react'
import { z } from 'zod'
import { lookupAlbum, searchAlbums, type SearchResult } from './itunes'
import { useText } from './language'
import { LocalizedError, type Translate } from './messages'
import { Modal } from './Modal'
import { albumSchema, type Album, type Track } from './model'
import './add.css'

type Props = {
  albums: Album[]
  onClose: () => void
  onAdd: (album: Album) => void
}

function regionLabels(t: Translate): Record<string, string> {
  return {
    US: t('美国', 'United States'), CN: t('中国大陆', 'Mainland China'),
    HK: t('中国香港', 'Hong Kong'), TW: t('中国台湾', 'Taiwan'), JP: t('日本', 'Japan'),
    KR: t('韩国', 'South Korea'), GB: t('英国', 'United Kingdom'),
  }
}

function requestMessage(error: unknown, t: Translate) {
  if (error instanceof LocalizedError) return error.translate(t)
  if (error instanceof z.ZodError) return t('iTunes 返回的专辑信息格式有误。', 'iTunes returned invalid album details.')
  if (error instanceof TypeError) return t('无法连接 iTunes，请检查网络连接。', 'Could not reach iTunes. Check your connection.')
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return t('连接 iTunes 超时，请重试。', 'The iTunes request timed out. Please try again.')
  }
  return error instanceof Error ? error.message : t('无法读取专辑信息。', 'Could not load the album details.')
}

const englishDate = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
})

function trackCount(count: number) {
  return count === 1 ? '1 track' : `${count} tracks`
}

function AlbumInfo({ album }: { album: SearchResult }) {
  const t = useText()
  const { releaseDate, trackCount: count } = album
  const date = releaseDate && t(releaseDate, englishDate.format(new Date(releaseDate)))
  const items = count && t(`${count} 项`, count === 1 ? '1 item' : `${count} items`)
  return <>
    {album.artwork
      ? <img src={album.artwork.replace('1000x1000bb', '300x300bb')} alt="" loading="lazy" />
      : <Disc3 className="catalog-cover" />}
    <span className="catalog-info">
      <strong>{album.title}</strong>
      <span>{[album.artist, date, items].filter(Boolean).join(' · ')}</span>
    </span>
  </>
}

function Preview({ selected, onBack, onAdd, onEdit }: {
  selected: SearchResult
  onBack: () => void
  onAdd: Props['onAdd']
  onEdit: (album: Album) => void
}) {
  const t = useText()
  const [album, setAlbum] = useState<Album>()
  const [error, setError] = useState<Error>()
  const source = album?.country && album.country !== selected.country && regionLabels(t)[album.country]
  useEffect(() => {
    const request = new AbortController()
    lookupAlbum(selected.collectionId, selected.country, request.signal).then(
      value => { if (!request.signal.aborted) setAlbum(value) },
      reason => { if (!request.signal.aborted) setError(reason) },
    )
    return () => request.abort()
  }, [selected])

  return <section className="catalog-preview">
    <button className="catalog-back" onClick={onBack}><ArrowLeft size={15} />{t('返回搜索结果', 'Back to results')}</button>
    <div className="catalog-row">
      <AlbumInfo album={selected} />
      {selected.storeUrl && <a href={selected.storeUrl} target="_blank" rel="noreferrer">
        iTunes <ExternalLink size={13} />
      </a>}
    </div>
    {error && <p role="alert">{requestMessage(error, t)}</p>}
    {!album && !error && <p role="status">{t('正在读取曲目…', 'Loading tracks…')}</p>}
    {album && <>
      {source && <p>{t(`已从 iTunes ${source}区读取同一版本的曲目。`,
        `Loaded tracks for this edition from iTunes (${source}).`)}</p>}
      {selected.trackCount && selected.trackCount > album.tracks.length
        ? <p role="status">{t(`iTunes 标注 ${selected.trackCount} 项，提供了 ${album.tracks.length} 首歌曲。`,
          `iTunes lists ${selected.trackCount} items and provides ${trackCount(album.tracks.length)}.`)}
          <button className="catalog-edit" onClick={() => onEdit(album)}>{t('手动补充', 'Add missing tracks')}</button>
        </p> : null}
      <ol className="catalog-tracks">
        {album.tracks.map((track, index) => <li key={track.id}>
          {track.disc !== album.tracks[index - 1]?.disc && album.tracks.at(-1)!.disc > 1 &&
            <strong>{t(`第 ${track.disc} 张碟`, `Disc ${track.disc}`)}</strong>}
          <span>{track.number}</span>{track.title}
        </li>)}
      </ol>
      <div className="catalog-actions">
        <span>{t(`共 ${album.tracks.length} 首`, trackCount(album.tracks.length))}</span>
        <button className="primary" onClick={() => onAdd({ ...album, addedAt: new Date().toISOString() })}>
          {t('添加专辑', 'Add album')}
        </button>
      </div>
    </>}
  </section>
}

function SearchPanel({ albums, onAdd, onEdit }: Pick<Props, 'albums' | 'onAdd'> & {
  onEdit: (album: Album) => void
}) {
  const t = useText()
  const regions = regionLabels(t)
  const searchLabel = t('专辑名或歌手名', 'Album title or artist')
  const [query, setQuery] = useState('')
  const [country, setCountry] = useState('US')
  const [results, setResults] = useState<SearchResult[]>([])
  const [selected, setSelected] = useState<SearchResult>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<Error>()
  const [composing, setComposing] = useState(false)
  const term = query.trim()
  useLayoutEffect(() => {
    setResults([])
    setError(undefined)
    setLoading(Boolean(term))
    if (!term || composing) return
    const request = new AbortController()
    const timer = window.setTimeout(() => {
      searchAlbums(term, country, request.signal).then(
        value => { if (!request.signal.aborted) setResults(value) },
        reason => { if (!request.signal.aborted) setError(reason) },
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
      <input type="search" value={query} autoFocus enterKeyHint="search" aria-label={searchLabel}
        placeholder={searchLabel} onChange={event => setQuery(event.target.value)}
        onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur()
        }} />
      <select aria-label={t('iTunes 地区', 'iTunes region')} value={country} onChange={event => setCountry(event.target.value)}>
        {Object.entries(regions).map(([code, name]) => <option value={code} key={code}>{name}</option>)}
      </select>
    </div>
    {error && <p role="alert">{requestMessage(error, t)}</p>}
    {loading && <p role="status">{t('正在搜索 iTunes…', 'Searching iTunes…')}</p>}
    {results.length > 0 && results[0].country !== country &&
      <p>{t(`所选地区没有结果，正在显示 iTunes ${regions[results[0].country]}区的专辑。`,
        `No matches in the selected region. Showing albums from iTunes (${regions[results[0].country]}).`)}</p>}
    {!loading && term && !results.length && !error &&
      <p role="status">{t('没有找到专辑，请尝试其他地区或手动填写。',
        'No albums found. Try another region or enter the album manually.')}</p>}
    {results.length > 0 && <div className="catalog-results">
      {results.map(album => {
        const exists = recorded.has(album.id)
        return <button key={album.id} className="catalog-row" disabled={exists} onClick={() => setSelected(album)}>
          <AlbumInfo album={album} />
          {exists ? <span><Check size={13} /> {t('已记录', 'Logged')}</span> : <ChevronRight size={16} />}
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
  const t = useText()
  const messages = {
    required: t('请填写专辑名和歌手名。', 'Enter the album title and artist.'),
    date: t('请填写四位年份或完整的发行日期，例如 2001-09-14。',
      'Enter a four-digit year or a full release date, such as 2001-09-14.'),
    artwork: t('封面网址需要使用 HTTPS。', 'The cover URL must use HTTPS.'),
    duplicate: t('这张专辑已经记录。', 'This album is already in your collection.'),
  }
  const [error, setError] = useState<keyof typeof messages>()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const read = (name: string) => String(form.get(name) ?? '').trim()
    const title = read('title')
    const artist = read('artist')
    const releaseDate = read('releaseDate')
    const artwork = read('artwork')
    if (!title || !artist) return setError('required')
    if (!albumSchema.shape.releaseDate.safeParse(releaseDate).success) {
      return setError('date')
    }
    if (!albumSchema.shape.artwork.safeParse(artwork).success) {
      return setError('artwork')
    }
    const tracks = trackList(read('tracks'), artist, source)
    if (albums.some(album => album.id === source?.id || (album.artist === artist && album.title === title &&
      album.releaseDate === releaseDate && album.tracks.length === tracks.length &&
      album.tracks.every((track, index) => track.title === tracks[index].title)))) {
      return setError('duplicate')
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
  return <form className="catalog-form" onSubmit={submit} noValidate>
    <label>{t('专辑名', 'Album title')}<input required name="title" autoComplete="off" defaultValue={source?.title} /></label>
    <label>{t('歌手名', 'Artist')}<input required name="artist" autoComplete="off" defaultValue={source?.artist} /></label>
    <label>{t('发行日期', 'Release date')}<input name="releaseDate" defaultValue={source?.releaseDate}
      placeholder={t('年份或 YYYY-MM-DD', 'Year or YYYY-MM-DD')} /></label>
    <label>{t('封面网址', 'Cover URL')}<input name="artwork" type="url" placeholder="https://" defaultValue={source?.artwork} /></label>
    <label>{t('曲目列表', 'Track list')}<textarea name="tracks" rows={5} defaultValue={tracks}
      placeholder={t('每行填写一首曲名，多张碟之间留出空行', 'One track per line. Leave a blank line between discs.')} /></label>
    {error && <p role="alert">{messages[error]}</p>}
    <button type="submit" className="primary">{t('添加专辑', 'Add album')}</button>
  </form>
}

export function AddAlbum({ albums, onClose, onAdd }: Props) {
  const t = useText()
  const [manual, setManual] = useState(false)
  const [source, setSource] = useState<Album>()
  return <Modal title={t('记录新专辑', 'Log an album')} onClose={onClose}>
    <div className="catalog">
      <div className="catalog-tabs">
        <button aria-pressed={!manual} onClick={() => setManual(false)}><Search size={15} />{t('搜索专辑', 'Search')}</button>
        <button aria-pressed={manual} onClick={() => setManual(true)}><PenLine size={15} />{t('手动填写', 'Enter manually')}</button>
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
