import { useLayoutEffect, useRef, useState } from 'react'
import { Check, CheckCircle2, ChevronLeft, ExternalLink, MessageSquare, MessageSquareText, Plus, Star, Trash2 } from 'lucide-react'
import { ratingAfterClick, today, type Album, type Track } from './model'
import type { ReviewMatch } from './search'
import { CoverInput } from './CoverInput'
import { Modal } from './Modal'
import { putAlbum, removeAlbum } from './library'
import { useText } from './language'
import './reviews.css'

function englishStars(count: number) {
  return count === 1 ? '1 star' : count + ' stars'
}

export function Stars({ name, value, onRate }: { name: string; value: number; onRate: (value: number) => void }) {
  const t = useText()
  const rating = value ? t('，' + value + ' 星', ', ' + englishStars(value)) : t('，尚未评分', ', unrated')
  return <div className="stars" role="group" aria-label={name + rating}>
    {[1, 2, 3, 4, 5].map(n => <button key={n}
      aria-label={t(n + ' 星', englishStars(n))} aria-pressed={value === n ? true : value === n - 0.5 ? 'mixed' : false}
      title={t(`点击评为 ${n} 星，再次点击评为 ${n - 0.5} 星`,
        `Select for ${englishStars(n)}. Select again for ${englishStars(n - 0.5)}.`)}
      onClick={() => onRate(ratingAfterClick(value, n))}>
      <Star className="outline" strokeWidth={1.6} />
      <Star className="interior" fill="currentColor" strokeWidth={1.6}
        style={{ clipPath: 'inset(0 ' + (value >= n ? 0 : value === n - 0.5 ? 50 : 100) + '% 0 0)' }} />
    </button>)}
  </div>
}

function duration(ms: number) {
  const seconds = Math.floor(ms / 1000)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

export function ReviewText({ review, match, excerpt = false }: {
  review: string
  match?: ReviewMatch
  excerpt?: boolean
}) {
  if (!match || match.review !== review) return review
  const { start, end } = match
  const from = excerpt ? Math.max(0, start - 32) : 0
  const to = excerpt ? Math.min(review.length, end + 32) : review.length
  return <>{from > 0 && '…'}{review.slice(from, start)}<mark>{review.slice(start, end)}</mark>
    {review.slice(end, to)}{to < review.length && '…'}</>
}

type Props = {
  open: boolean
  album: Album
  match?: ReviewMatch
  preview: boolean
  loading: boolean
  error: string
  onAdd: () => void
  onClose: () => void
}

export function Reviews({ open, album, match, preview, loading, error, onAdd, onClose }: Props) {
  const t = useText()
  const dialog = useRef<HTMLDialogElement>(null)
  const outside = useRef(false)
  useLayoutEffect(() => {
    const node = dialog.current!
    if (open) {
      node.showModal()
      const songs = node.querySelector<HTMLElement>('.songs')!
      const mark = songs.querySelector('mark')
      // 使用曲目列表内的位置，封面的翻转动画不会影响滚动距离。
      songs.scrollTop = mark ? mark.offsetTop - Math.max(0, (songs.clientHeight - mark.offsetHeight) / 2) : 0
    } else {
      node.close()
    }
  }, [open, match])

  return <dialog ref={dialog} className="album-detail" aria-label={album.title + ' · ' + t('专辑详情', 'Album details')}
    onCancel={event => {
      if (event.target !== event.currentTarget) return
      event.preventDefault()
      onClose()
    }}
    onPointerDown={event => { outside.current = event.target === event.currentTarget }}
    onClick={event => {
      if (outside.current && event.target === event.currentTarget) onClose()
    }}>
    <ReviewContent album={album} match={match} preview={preview} loading={loading} error={error} onAdd={onAdd} onClose={onClose} />
  </dialog>
}

function CoverEditor({ album, onClose }: { album: Album; onClose: () => void }) {
  const t = useText()
  const [artwork, setArtwork] = useState<string | undefined>(album.artwork)
  return <Modal title={t('编辑封面', 'Edit cover')} onClose={onClose}>
    <CoverInput initial={album.artwork} onChange={setArtwork} />
    <div className="actions">
      <button onClick={onClose}>{t('取消', 'Cancel')}</button>
      <button className="primary" disabled={artwork === undefined || artwork === album.artwork}
        onClick={() => {
          if (artwork === undefined) return
          putAlbum({ ...album, artwork })
          onClose()
        }}>{t('保存封面', 'Save cover')}</button>
    </div>
  </Modal>
}

function ReviewContent({ album, match, preview, loading, error, onAdd, onClose }: Omit<Props, 'open'>) {
  const t = useText()
  const [editor, setEditor] = useState<string>()
  const [confirm, setConfirm] = useState(false)
  const [editingCover, setEditingCover] = useState(false)
  const track = album.tracks.find(song => song.id === editor)
  const item = track ?? album
  const multipleDiscs = album.tracks.some(song => song.disc > 1)
  function change(target: Track | undefined, patch: Partial<Pick<Track, 'rating' | 'review'>>) {
    if (!target) return putAlbum({ ...album, ...patch })
    const tracks = album.tracks.map(song => song.id === target.id ? { ...song, ...patch } : song)
    putAlbum({ ...album, tracks })
  }

  return <div className="liner">
    <div className="liner-heading">
      <button className="return" onClick={onClose} aria-label={t('返回封面', 'Back to cover')}>
        <ChevronLeft size={21} />{t('封面', 'Cover')}
      </button>
      <div className="album-identity">
        {album.artwork && <img src={album.artwork} alt="" />}
        <div><strong>{album.title}</strong><small>{album.artist}</small></div>
      </div>
      <div className="album-links">
        {album.storeUrl && <a className="store" href={album.storeUrl} target="_blank" rel="noreferrer">
          iTunes <ExternalLink size={12} />
        </a>}
        {!preview && <button onClick={() => setEditingCover(true)}>{t('编辑封面', 'Edit cover')}</button>}
      </div>
    </div>
    {preview
      ? <button className="record" onClick={onAdd} disabled={loading}><Plus size={17} />{t('记录这张专辑', 'Log this album')}</button>
      : <div className="overview">
        <Stars name={t('专辑评分', 'Album rating')} value={album.rating} onRate={rating => change(undefined, { rating })} />
        <button onClick={() => setEditor('album')}><MessageSquareText size={16} />
          {album.review ? t('编辑点评', 'Edit review') : t('专辑点评', 'Album review')}
        </button>
      </div>}
    <div className="songs">
      {!preview && album.review && <section className="review-section">
        <h3>{t('专辑总评', 'Album review')}</h3>
        <p className="album-review"><ReviewText review={album.review} match={match?.track ? undefined : match} /></p>
      </section>}
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">{t('正在读取曲目…', 'Loading tracks…')}</p>}
      {!error && !loading && !album.tracks.length && <p>{t('暂无曲目', 'No tracks available')}</p>}
      {album.tracks.map((song, index) => <div key={song.id}>
        {multipleDiscs && album.tracks[index - 1]?.disc !== song.disc &&
          <div className="disc">{t(`第 ${song.disc} 张碟`, `Disc ${song.disc}`)}</div>}
        <div className="song">
          <span className="number">{song.number}</span>
          <button className="song-info" disabled={preview} title={song.title} onClick={() => setEditor(song.id)}>
            <span>{song.title}</span>
            {(song.artist !== album.artist || song.durationMs > 0) &&
              <small>{[song.artist !== album.artist && song.artist, song.durationMs > 0 && duration(song.durationMs)]
                .filter(Boolean).join(' · ')}</small>}
          </button>
          {!preview && <>
            <Stars name={song.title} value={song.rating} onRate={rating => change(song, { rating })} />
            <button className={'icon note' + (song.review ? ' written' : '')}
              aria-label={t('点评', 'Note') + ' · ' + song.title} onClick={() => setEditor(song.id)}>
              {song.review ? <MessageSquareText size={17} /> : <MessageSquare size={17} />}
            </button>
          </>}
        </div>
        {!preview && song.review && <p className="song-review">
          <ReviewText review={song.review} match={match?.track?.id === song.id ? match : undefined} />
        </p>}
      </div>)}
    </div>
    {!preview && <div className="finished">
      <button aria-pressed={!!album.finishedOn} onClick={() =>
        putAlbum({ ...album, finishedOn: album.finishedOn ? '' : today() })}>
        <CheckCircle2 size={18} />{album.finishedOn ? t('已听完', 'Finished') : t('标记听完', 'Mark as finished')}
      </button>
      <input type="date" aria-label={t('听完日期', 'Date finished')} value={album.finishedOn} max={today()}
        onChange={event => {
          if (event.target.validity.valid) putAlbum({ ...album, finishedOn: event.target.value })
        }} />
      <button className="icon" aria-label={t('移除专辑', 'Remove album')} onClick={() => setConfirm(true)}><Trash2 size={16} /></button>
    </div>}
    {editingCover && <CoverEditor album={album} onClose={() => setEditingCover(false)} />}
    {editor !== undefined && <Modal title={track ? t('曲目点评', 'Track note') : t('专辑点评', 'Album review')}
      onClose={() => setEditor(undefined)}>
      <div className="editor">
        <h3>{item.title}</h3>
        <div>
          <Stars name={item.title} value={item.rating} onRate={rating => change(track, { rating })} />
          {item.rating > 0 && <button onClick={() => change(track, { rating: 0 })}>{t('清除评分', 'Clear rating')}</button>}
        </div>
        <textarea autoFocus rows={7} placeholder={t('写下听完的感受…', 'What stood out to you?')}
          aria-label={t('点评内容', 'Review or note')} value={item.review}
          onChange={event => change(track, { review: event.target.value })} />
        <button className="primary" onClick={() => setEditor(undefined)}><Check size={16} />{t('完成', 'Done')}</button>
      </div>
    </Modal>}
    {confirm && <Modal title={t('移除专辑', 'Remove album')} onClose={() => setConfirm(false)}>
      <p>{t(`确定要移除《${album.title}》以及这张专辑和所有曲目的点评、评分吗？`,
        `Remove “${album.title}” along with its review, track notes, and all ratings?`)}</p>
      <div className="actions">
        <button onClick={() => setConfirm(false)}>{t('取消', 'Cancel')}</button>
        <button className="danger" onClick={() => { onClose(); removeAlbum(album.id) }}>{t('确认移除', 'Remove')}</button>
      </div>
    </Modal>}
  </div>
}
