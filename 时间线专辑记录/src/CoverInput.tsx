import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { coverFileTypes, coverUrlSchema, readCover } from './artwork'
import { useText } from './language'
import { LocalizedError } from './messages'
import './add.css'

type Props = {
  initial: string
  onChange: (value: string | undefined) => void
}

export function CoverInput({ initial, onChange }: Props) {
  const t = useText()
  const input = useRef<HTMLInputElement>(null)
  const [image, setImage] = useState(initial.startsWith('data:') ? initial : '')
  const [url, setUrl] = useState(image ? '' : initial)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<LocalizedError>()

  function changeUrl(value: string) {
    setUrl(value)
    const valid = coverUrlSchema.safeParse(value.trim()).success
    setError(valid ? undefined : new LocalizedError('封面网址需要使用 HTTPS。', 'The cover URL must use HTTPS.'))
    onChange(valid ? value.trim() : undefined)
  }

  async function choose(file: File) {
    setLoading(true)
    setError(undefined)
    onChange(undefined)
    try {
      const value = await readCover(file)
      setImage(value)
      setUrl('')
      onChange(value)
    } catch (reason) {
      setError(reason instanceof LocalizedError ? reason : new LocalizedError(
        '无法读取这张图片，请选择其他图片。', 'Could not read this image. Choose another file.',
      ))
    } finally {
      setLoading(false)
    }
  }

  return <div className="cover-input">
    <input type="file" hidden ref={input} accept={coverFileTypes.join(',')} disabled={loading}
      aria-label={t('选择封面图片', 'Choose cover image')} onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void choose(file)
      }} />
    {!image && <label>{t('封面网址', 'Cover URL')}
      <input name="artwork" type="url" placeholder="https://" value={url} disabled={loading}
        onChange={event => changeUrl(event.target.value)} />
    </label>}
    <div className="cover-source">
      {image && <img src={image} alt={t('封面预览', 'Cover preview')} />}
      <div className="cover-actions">
        <button type="button" disabled={loading} onClick={() => input.current!.click()}>
          <ImagePlus size={16} />{image ? t('更换图片', 'Replace image') : t('上传图片', 'Upload image')}
        </button>
        {(image || url || error) && <button type="button" disabled={loading}
          onClick={() => { setImage(''); changeUrl('') }}>
          <X size={15} />{t('移除封面', 'Remove cover')}
        </button>}
      </div>
    </div>
    {loading && <p role="status">{t('正在处理图片…', 'Processing image…')}</p>}
    {error && <p role="alert">{error.translate(t)}</p>}
  </div>
}
