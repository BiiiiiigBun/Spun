import { useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Disc3 } from 'lucide-react'
import { LanguageContext, useText } from './language'
import { displayDate, type Album, type Sort } from './model'
import './flow.css'

type Props = {
  albums: Album[]
  selected: number
  sort: Sort
  flipped: boolean
  onSelect: (album: Album, flip: boolean) => void
  caption: ReactNode
  footLeft: ReactNode
  footRight: ReactNode
}

function Artwork({ album }: { album: Album }) {
  const [failed, setFailed] = useState('')
  useEffect(() => {
    if (!failed) return
    const retry = () => setFailed('')
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [failed])
  if (!album.artwork || failed === album.artwork) {
    return <div className="sleeve"><Disc3 strokeWidth={0.8} /><b>{album.title}</b><span>{album.artist}</span></div>
  }
  return <img className="art" alt="" draggable="false" src={album.artwork} onError={() => setFailed(album.artwork)} />
}

function coverStyle(delta: number) {
  const distance = Math.abs(delta)
  const turn = Math.min(1, distance)
  const side = Math.sign(delta)
  const extra = Math.max(0, distance - 1)
  // 所有封面共用屏幕中心作为透视中心。旋转时外侧边缘靠近观众，内侧边缘向后移动。
  const angle = turn * 60
  const depth = Math.sin(angle * Math.PI / 180) / 2 + extra * 0.046
  const spacing = 0.205
  // 切换到一半时，两张封面的内侧边缘在屏幕中心相接。
  const offset = 0.827 * turn + (0.827 - spacing) * turn ** 4 * (1 - turn)
  const x = side * (offset + extra * spacing)
  return {
    zIndex: 1000 - Math.round(distance * 80),
    transform: `perspective(calc(var(--size) * 2.45)) translate3d(calc(var(--size) * ${x}), 0, calc(var(--size) * ${-depth})) rotateY(${-side * angle}deg)`,
    '--shade': Math.min(0.64, turn * 0.11 + extra * 0.075),
  }
}

type Drag = {
  id: number; x: number; y: number; start: number; lastX: number; lastTime: number; velocity: number
}

export function CoverFlow({ albums, selected, sort, flipped, onSelect, caption, footLeft, footRight }: Props) {
  const language = useContext(LanguageContext)
  const t = useText()
  const flow = useRef<HTMLElement>(null)
  const [position, setPosition] = useState(selected)
  const [moving, setMoving] = useState(false)
  const current = useRef(selected)
  const target = useRef(selected)
  const animation = useRef(0)
  const wheelEnd = useRef(0)
  const drag = useRef<Drag | null>(null)
  const suppressClick = useRef(false)
  const last = albums.length - 1
  const active = albums[selected]
  const clamp = (n: number) => Math.max(0, Math.min(last, n))

  function moveTo(value: number) {
    current.current = clamp(value)
    setPosition(current.current)
  }

  function interrupt() {
    window.clearTimeout(wheelEnd.current)
    cancelAnimationFrame(animation.current)
  }

  useLayoutEffect(() => {
    interrupt()
    target.current = selected
    current.current = selected
    setPosition(selected)
    setMoving(false)
    return interrupt
  }, [selected, sort, last])

  function settle(value: number, released = false) {
    interrupt()
    const to = clamp(Math.round(value))
    const from = current.current
    target.current = to
    const finish = () => {
      moveTo(to)
      setMoving(false)
      onSelect(albums[to], false)
    }
    if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) return finish()
    const start = performance.now()
    const duration = released
      ? 160 + Math.abs(from - to) * 54
      : Math.min(610, 230 + Math.abs(from - to) * 78)
    setMoving(true)
    function tick(time: number) {
      const t = Math.max(0, (time - start) / duration)
      if (t >= 1) return finish()
      const progress = released ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t)
      moveTo(from + (to - from) * progress)
      animation.current = requestAnimationFrame(tick)
    }
    animation.current = requestAnimationFrame(tick)
  }

  function begin(event: PointerEvent<HTMLElement>) {
    if (flipped || !event.isPrimary || event.button !== 0) return
    if ((event.target as Element).closest('input, a, button:not(.front)')) return
    suppressClick.current = false
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastTime: event.timeStamp,
      start: current.current, velocity: 0,
    }
  }

  function slide(event: PointerEvent<HTMLElement>) {
    const gesture = drag.current
    if (!gesture || gesture.id !== event.pointerId) return
    const dx = gesture.x - event.clientX
    if (!suppressClick.current) {
      if (Math.abs(dx) < 6) return
      if (Math.abs(event.clientY - gesture.y) > Math.abs(dx)) {
        drag.current = null
        return
      }
      gesture.start = current.current
      event.currentTarget.setPointerCapture(event.pointerId)
      interrupt()
      suppressClick.current = true
      setMoving(true)
    }
    const stride = Math.min(215, event.currentTarget.clientWidth * 0.4)
    const elapsed = Math.max(8, event.timeStamp - gesture.lastTime)
    const velocity = (gesture.lastX - event.clientX) / stride / elapsed
    gesture.velocity = elapsed > 75 ? velocity : gesture.velocity * 0.35 + velocity * 0.65
    gesture.lastX = event.clientX
    gesture.lastTime = event.timeStamp
    moveTo(gesture.start + dx / stride)
  }

  function end(event: PointerEvent<HTMLElement>) {
    const gesture = drag.current
    if (!gesture || gesture.id !== event.pointerId) return
    drag.current = null
    if (suppressClick.current) {
      const speed = event.type === 'pointerup' && event.timeStamp - gesture.lastTime < 95 ? gesture.velocity : 0
      settle(current.current + Math.max(-2, Math.min(2, speed * 105)), true)
    }
  }

  const wheel = useEffectEvent((event: WheelEvent) => {
    if (flipped || event.ctrlKey || !last || drag.current || document.querySelector('dialog[open]')) return
    const delta = Math.abs(event.deltaX) >= Math.abs(event.deltaY) ? event.deltaX : event.deltaY
    if (!delta) return
    event.preventDefault()
    interrupt()
    setMoving(true)
    const step = event.deltaMode ? delta / 4 : delta / 190
    moveTo(current.current + step)
    wheelEnd.current = window.setTimeout(() => settle(current.current, true), 100)
  })
  const keys = useEffectEvent((event: KeyboardEvent) => {
    if (flipped || document.querySelector('dialog[open]') || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.target instanceof HTMLInputElement) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      settle(target.current + (event.key === 'ArrowLeft' ? -1 : 1))
    }
  })

  useEffect(() => {
    const node = flow.current!
    node.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', keys)
    return () => {
      node.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', keys)
    }
  }, [])

  const focus = clamp(Math.round(position))
  const startIndex = Math.max(0, focus - 10)
  return <main ref={flow} className={'flow' + (flipped ? ' showing-back' : '') + (moving ? ' moving' : '')}
    onPointerDown={begin} onPointerMove={slide} onPointerUp={end} onPointerCancel={end}
    onLostPointerCapture={event => {
      if (event.target === event.currentTarget) end(event)
    }} onPointerLeave={event => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) end(event)
    }}>
    <div className="display">
      <div className="date">{displayDate(albums[focus], sort, language)}</div>
      <div className="stage">
        {albums.slice(startIndex, focus + 11).map((album, offset) => {
          const index = startIndex + offset
          const center = index === selected
          return <div key={album.id} className={'cover' + (center ? ' current' : '')}
            style={coverStyle(index - position)}>
            <button className="front" aria-label={(center
              ? t('查看专辑详情 · ', 'View album details · ') : t('移到中央 · ', 'Center album · ')) + album.title}
              tabIndex={center ? 0 : -1} aria-haspopup={center ? 'dialog' : undefined}
              onClick={event => {
                if (flipped || (suppressClick.current && event.detail)) return
                if (center && !moving) onSelect(album, true)
                else settle(index)
              }}>
              <Artwork album={album} />
              <span className="reflection" aria-hidden="true"><Artwork album={album} /></span>
            </button>
          </div>
        })}
      </div>
      <div className="caption" aria-live="polite" inert={flipped || moving}>
        <h1 title={active.title}>{active.title}</h1>
        <p>{active.artist}</p>
        {caption}
      </div>
    </div>
    <footer inert={flipped}>
      <div className="foot-side">{footLeft}</div>
      <nav className="transport" aria-label={t('浏览专辑', 'Browse albums')}>
        <button className="arrow" aria-label={t('上一张', 'Previous album')} disabled={position <= 0}
          onClick={() => settle(target.current - 1)}><ChevronLeft /></button>
        <input type="range" min="0" max={last || 1} value={focus} disabled={!last} aria-label={t('专辑位置', 'Album position')}
          aria-valuetext={albums[focus].title}
          onChange={event => {
            interrupt()
            moveTo(Number(event.target.value))
            setMoving(true)
            wheelEnd.current = window.setTimeout(() => settle(current.current), 110)
          }} />
        <button className="arrow" aria-label={t('下一张', 'Next album')} disabled={position >= last}
          onClick={() => settle(target.current + 1)}><ChevronRight /></button>
      </nav>
      <div className="foot-side">{footRight}</div>
    </footer>
  </main>
}
