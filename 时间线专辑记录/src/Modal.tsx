import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useText } from './language'

type Props = { title: string; children: ReactNode; onClose: () => void }

export function Modal({ title, children, onClose }: Props) {
  const t = useText()
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby={heading} className="modal"
      onCancel={onClose} onClick={event => {
        if (event.target === event.currentTarget) onClose()
      }}>
      <div className="modal-sheet">
        <header className="modal-head">
          <h2 id={heading}>{title}</h2>
          <button className="icon" aria-label={t('关闭', 'Close')} onClick={onClose}><X size={19} /></button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </dialog>
  )
}
