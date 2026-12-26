import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Disc3 } from 'lucide-react'
import { displayDate, type Album, type Sort } from './model'
import './flow.css'

type Props = {
  albums: Album[]
  selected: number
  sort: Sort
  flipped: boolean
  onSelect: (album: Album, flip: boolean) => void
  onClose: () => void
  back: ReactNode
  caption: ReactNode
  footLeft: ReactNode
  footRight: ReactNode
}

function Artwork({ album }: { album: Album }) {
  const [failed, setFailed] = useState(false)
  if (!album.artwork || failed) {
    return <div className="sleeve"><Disc3 strokeWidth={0.8} /><b>{album.title}</b><span>{album.artist}</span></div>
  }
  return <img className="art" alt="" draggable="false" src={album.artwork} onError={() => setFailed(true)} />
}

function coverStyle(delta: number) {
  const distance = Math.abs(delta)
  const turn = Math.min(1, distance)
  const side = Math.sign(delta)
  const extra = Math.max(0, distance - 1)
  const x = side * (turn * 0.776 + extra * 0.171)
  const scale = 1 - turn * 0.191 - Math.min(0.12, extra * 0.023)
  return {
    zIndex: 1000 - Math.round(distance * 80),
    transform: `translate3d(calc(var(--size) * ${x}), 0, 0) perspective(calc(var(--size) * 2.25)) rotateY(${side * turn * 56}deg) scale(${scale})`,
    '--shade': Math.min(0.67, turn * 0.12 + extra * 0.085),
  }
}

type Drag = { x: number; start: number; lastX: number; lastTime: number; velocity: number }

export function CoverFlow({ albums, selected, sort, flipped, onSelect, onClose, back, caption, footLeft, footRight }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState(selected)
  const [moving, setMoving] = useState(false)
  const current = useRef(selected)
  const target = useRef(selected)
  const animation = useRef(0)
  const wheelEnd = useRef(0)
  const drag = useRef<Drag | null>(null)
  const suppressClick = useRef(false)
  const onArrive = useRef(onSelect)
  onArrive.current = onSelect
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

  function settle(value: number, flip = false) {
    interrupt()
    const to = clamp(Math.round(value))
    const from = current.current
    target.current = to
    const finish = () => {
      moveTo(to)
      setMoving(false)
      onArrive.current(albums[to], flip)
    }
    if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) return finish()
    const start = performance.now()
    const duration = Math.min(365, 195 + Math.abs(from - to) * 42)
    setMoving(true)
    function tick(time: number) {
      const t = Math.max(0, (time - start) / duration)
      if (t >= 1) return finish()
      moveTo(from + (to - from) * (1 - (1 - t) ** 3))
      animation.current = requestAnimationFrame(tick)
    }
    animation.current = requestAnimationFrame(tick)
  }

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (flipped || !event.isPrimary || event.button !== 0) return
    suppressClick.current = false
    drag.current = {
      x: event.clientX, lastX: event.clientX, lastTime: event.timeStamp,
      start: current.current, velocity: 0,
    }
  }

  function slide(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current
    if (!gesture || !event.isPrimary) return
    const dx = gesture.x - event.clientX
    if (!suppressClick.current && Math.abs(dx) < 6) return
    if (!suppressClick.current) {
      event.currentTarget.setPointerCapture(event.pointerId)
      interrupt()
      suppressClick.current = true
      setMoving(true)
    }
    const stride = Math.min(215, event.currentTarget.clientWidth * 0.4)
    const elapsed = Math.max(8, event.timeStamp - gesture.lastTime)
    gesture.velocity = (gesture.lastX - event.clientX) / stride / elapsed
    gesture.lastX = event.clientX
    gesture.lastTime = event.timeStamp
    moveTo(gesture.start + dx / stride)
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current
    if (!gesture || !event.isPrimary) return
    drag.current = null
    if (suppressClick.current) {
      const speed = event.timeStamp - gesture.lastTime < 95 ? gesture.velocity : 0
      settle(current.current + Math.max(-2, Math.min(2, speed * 125)))
    }
  }

  useEffect(() => {
    const node = stage.current!
    function wheel(event: WheelEvent) {
      if (flipped || event.ctrlKey || !last) return
      event.preventDefault()
      const delta = Math.abs(event.deltaX) >= Math.abs(event.deltaY) ? event.deltaX : event.deltaY
      interrupt()
      setMoving(true)
      const step = event.deltaMode ? delta / 4 : delta / 190
      moveTo(current.current + step)
      wheelEnd.current = window.setTimeout(() => settle(current.current), 105)
    }
    function keys(event: KeyboardEvent) {
      if (document.querySelector('dialog[open]') || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === 'Escape' && flipped) return onClose()
      if (flipped || event.target instanceof HTMLInputElement) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        settle(target.current + (event.key === 'ArrowLeft' ? -1 : 1))
      }
    }
    node.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', keys)
    return () => {
      node.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', keys)
    }
  })

  const focus = clamp(Math.round(position))
  const startIndex = Math.max(0, focus - 10)
  return <main className={'flow' + (flipped ? ' showing-back' : '') + (moving ? ' moving' : '')}>
    <div className="display">
      <div className="date">{displayDate(albums[focus], sort)}</div>
      <div className="stage" ref={stage} onPointerDown={begin} onPointerMove={slide}
        onPointerUp={end} onPointerCancel={end} onPointerLeave={event => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) end(event)
        }}>
        {albums.slice(startIndex, focus + 11).map((album, offset) => {
          const index = startIndex + offset
          const center = index === selected
          return <div key={album.id} className={'cover' + (center ? ' current' : '')}
            style={coverStyle(index - position)}>
            <div className={'turn' + (center && flipped ? ' turned' : '')}>
              <button className="front" aria-label={'查看曲目 · ' + album.title}
                tabIndex={center && !flipped ? 0 : -1} aria-hidden={flipped}
                onClick={event => {
                  if (flipped || (suppressClick.current && event.detail)) return
                  settle(index, true)
                }}>
                <Artwork album={album} />
                <span className="reflection" aria-hidden="true"><Artwork album={album} /></span>
              </button>
              {center && <div className="reverse" inert={!flipped}>{back}</div>}
            </div>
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
      <nav className="transport" aria-label="浏览专辑">
        <button className="arrow" aria-label="上一张" disabled={position <= 0}
          onClick={() => settle(target.current - 1)}><ChevronLeft /></button>
        <input type="range" min="0" max={last || 1} value={focus} disabled={!last} aria-label="专辑位置"
          aria-valuetext={albums[focus].title}
          onChange={event => {
            interrupt()
            moveTo(Number(event.target.value))
            setMoving(true)
            wheelEnd.current = window.setTimeout(() => settle(current.current), 110)
          }} />
        <button className="arrow" aria-label="下一张" disabled={position >= last}
          onClick={() => settle(target.current + 1)}><ChevronRight /></button>
      </nav>
      <div className="foot-side">{footRight}</div>
    </footer>
  </main>
}
