import { useState } from 'react'
import { Check, CheckCircle2, ChevronLeft, ExternalLink, MessageSquare, MessageSquareText, Plus, Star, Trash2 } from 'lucide-react'
import { ratingAfterClick, today, type Album, type Track } from './model'
import { Modal } from './Modal'
import { putAlbum, removeAlbum } from './library'
import './reviews.css'

export function Stars({ name, value, onRate }: { name: string; value: number; onRate: (value: number) => void }) {
  return <div className="stars" role="group" aria-label={name + (value ? '，' + value + ' 星' : '，尚未评分')}>
    {[1, 2, 3, 4, 5].map(n => <button key={n}
      aria-label={n + ' 星'} aria-pressed={value === n ? true : value === n - 0.5 ? 'mixed' : false}
      title={'点击评为 ' + n + ' 星，再次点击评为 ' + (n - 0.5) + ' 星'}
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

type Props = {
  album: Album
  preview: boolean
  loading: boolean
  onAdd: () => void
  onClose: () => void
}

export function Reviews({ album, preview, loading, onAdd, onClose }: Props) {
  const [editor, setEditor] = useState<string>()
  const [confirm, setConfirm] = useState(false)
  const track = album.tracks.find(t => t.id === editor)
  const item = track ?? album
  const multipleDiscs = album.tracks.some(t => t.disc > 1)
  function change(target: Track | undefined, patch: Partial<Pick<Track, 'rating' | 'review'>>) {
    if (!target) return putAlbum({ ...album, ...patch })
    const tracks = album.tracks.map(t => t.id === target.id ? { ...t, ...patch } : t)
    putAlbum({ ...album, tracks })
  }

  return <div className="liner">
    <div className="liner-heading">
      <button className="return" onClick={onClose} aria-label="返回封面"><ChevronLeft size={21} />封面</button>
      <strong>{album.title}</strong>
      {album.storeUrl ? <a className="store" href={album.storeUrl} target="_blank" rel="noreferrer">
        iTunes <ExternalLink size={12} />
      </a> : <span />}
    </div>
    {preview
      ? <button className="record" onClick={onAdd} disabled={loading}><Plus size={17} />记录这张专辑</button>
      : <div className="overview">
        <Stars name="专辑评分" value={album.rating} onRate={rating => change(undefined, { rating })} />
        <button onClick={() => setEditor('album')}><MessageSquareText size={16} />
          {album.review ? '查看点评' : '专辑点评'}
        </button>
      </div>}
    <div className="songs">
      {loading && <p role="status">正在读取曲目…</p>}
      {!loading && !album.tracks.length && <p>暂无曲目</p>}
      {album.tracks.map((song, index) => <div key={song.id}>
        {multipleDiscs && album.tracks[index - 1]?.disc !== song.disc &&
          <div className="disc">第 {song.disc} 张碟</div>}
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
              aria-label={'点评 · ' + song.title} onClick={() => setEditor(song.id)}>
              {song.review ? <MessageSquareText size={17} /> : <MessageSquare size={17} />}
            </button>
          </>}
        </div>
      </div>)}
    </div>
    {!preview && <div className="finished">
      <button aria-pressed={!!album.finishedOn} onClick={() =>
        putAlbum({ ...album, finishedOn: album.finishedOn ? '' : today() })}>
        <CheckCircle2 size={18} />{album.finishedOn ? '已听完' : '标记听完'}
      </button>
      <input type="date" aria-label="听完日期" value={album.finishedOn} max={today()}
        onChange={event => {
          if (event.target.validity.valid) putAlbum({ ...album, finishedOn: event.target.value })
        }} />
      <button className="icon" aria-label="移除专辑" onClick={() => setConfirm(true)}><Trash2 size={16} /></button>
    </div>}
    {editor !== undefined && <Modal title={track ? '曲目点评' : '专辑点评'} onClose={() => setEditor(undefined)}>
      <div className="editor">
        <h3>{item.title}</h3>
        <div>
          <Stars name={item.title} value={item.rating} onRate={rating => change(track, { rating })} />
          {item.rating > 0 && <button onClick={() => change(track, { rating: 0 })}>清除评分</button>}
        </div>
        <textarea autoFocus rows={7} placeholder="写下听完的感受…" aria-label="点评内容" value={item.review}
          onChange={event => change(track, { review: event.target.value })} />
        <button className="primary" onClick={() => setEditor(undefined)}><Check size={16} />完成</button>
      </div>
    </Modal>}
    {confirm && <Modal title="移除专辑" onClose={() => setConfirm(false)}>
      <p>确定要移除《{album.title}》以及这张专辑和所有曲目的点评、评分吗？</p>
      <div className="actions">
        <button onClick={() => setConfirm(false)}>取消</button>
        <button className="danger" onClick={() => { onClose(); removeAlbum(album.id) }}>确认移除</button>
      </div>
    </Modal>}
  </div>
}
