import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { useText } from './language'
import type { Album } from './model'
import { ReviewText } from './Reviews'
import { finishedYears, searchLibrary, type AlbumFilters, type ReviewMatch } from './search'

type Props = {
  albums: Album[]
  preview: boolean
  onSelect: (album: Album, match?: ReviewMatch) => void
  onSwitch?: () => void
}

const ratings = [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5, 0]

export function AlbumList({ albums, preview, onSelect, onSwitch }: Props) {
  const t = useText()
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<AlbumFilters>({})
  const years = useMemo(() => finishedYears(albums), [albums])
  const results = useMemo(() => searchLibrary(albums, query, filters), [albums, query, filters])
  const searchLabel = preview ? t('查找专辑或歌手', 'Find an album or artist')
    : t('查找专辑、歌手、总评或单曲批注', 'Find an album or artist, or search reviews and notes')
  const active = query || filters.status || filters.rating !== undefined || filters.year
  const count = results.length
  function ratingLabel(value: number) {
    if (!value) return t('未评分', 'Unrated')
    return t(value + ' 星', value === 1 ? '1 star' : value + ' stars')
  }

  return <div className="jump">
    {preview && <p>{t('这里展示的是 iTunes 专辑。点击星星评分或选择「记录这张专辑」即可加入我的专辑。',
      'Rate an album or select “Log this album” to add it to My albums.')}</p>}
    {onSwitch && <button className="switch" onClick={onSwitch}>
      {preview ? t('返回我的专辑', 'Back to My albums') : t('浏览 iTunes 精选', 'Browse iTunes picks')}
    </button>}
    <input type="search" value={query} onChange={event => setQuery(event.target.value)}
      placeholder={preview ? searchLabel : t('专辑、歌手、总评或单曲批注', 'Album, artist, review or note')}
      aria-label={searchLabel} />
    {!preview && <>
      <div className="jump-filters">
        <label>{t('听完状态', 'Listening status')}
          <select value={filters.status ?? ''} onChange={event => {
            const status = event.target.value as AlbumFilters['status']
            setFilters({ ...filters, status, year: status === 'unfinished' ? undefined : filters.year })
          }}>
            <option value="">{t('全部', 'All')}</option>
            <option value="finished">{t('已听完', 'Finished')}</option>
            <option value="unfinished">{t('未听完', 'Unfinished')}</option>
          </select>
        </label>
        <label>{t('专辑评分', 'Album rating')}
          <select value={filters.rating ?? ''} onChange={event => {
            const value = event.target.value
            setFilters({ ...filters, rating: value === '' ? undefined : Number(value) })
          }}>
            <option value="">{t('全部', 'All')}</option>
            {ratings.map(value => <option value={value} key={value}>{ratingLabel(value)}</option>)}
          </select>
        </label>
        <label>{t('听完年份', 'Year finished')}
          <select value={filters.year ?? ''} disabled={filters.status === 'unfinished'}
            onChange={event => setFilters({ ...filters, year: event.target.value })}>
            <option value="">{t('全部', 'All')}</option>
            {years.map(year => <option key={year}>{year}</option>)}
          </select>
        </label>
      </div>
      <div className="jump-count">
        <span role="status">{t(`共 ${count} 张专辑`, count === 1 ? '1 album' : `${count} albums`)}</span>
        {active && <button onClick={() => { setQuery(''); setFilters({}) }}>{t('清除条件', 'Clear all')}</button>}
      </div>
    </>}
    {results.map(({ album, notes }) => <div className="jump-result" key={album.id}>
      <button className="jump-item" onClick={() => onSelect(album)}>
        {album.artwork && <img src={album.artwork} loading="lazy" alt="" />}
        <span>{album.title}<small>{album.artist}</small></span>
        {!preview && <small className="jump-meta">{ratingLabel(album.rating)}
          <span>{album.finishedOn || t('未听完', 'Unfinished')}</span>
        </small>}
      </button>
      {notes.map(match => <button className="jump-note" key={match.track?.id ?? ''} onClick={() => onSelect(album, match)}>
        <span>
          <small>{match.track?.title ?? t('专辑总评', 'Album review')}</small>
          <ReviewText review={match.review} match={match} excerpt />
        </span>
        <ChevronRight size={15} />
      </button>)}
    </div>)}
    {!count && <p>{t('没有符合条件的专辑。', 'No matching albums.')}</p>}
  </div>
}
