import { useState, useSyncExternalStore } from 'react'
import { Cloud, CloudAlert, CloudCheck, CloudOff, CloudUpload, ExternalLink, RefreshCw } from 'lucide-react'
import { useText } from './language'
import { connect, disconnect, getState, subscribe, sync } from './library'
import { Modal } from './Modal'

const createUrl = 'https://github.com/settings/personal-access-tokens/new?name=Spun&target_name=BiiiiiigBun&contents=write&expires_in=90'

export function Account() {
  const t = useText()
  const { ready, online, albums, busy, pending, connected, error, conflict, coverStatus } = useSyncExternalStore(subscribe, getState)
  const [open, setOpen] = useState(false)
  const [renew, setRenew] = useState(false)
  const [missingToken, setMissingToken] = useState(false)
  const label = !online ? t('离线', 'Offline')
    : error ? t('同步异常', 'Sync error')
    : busy ? t('同步中', 'Syncing')
    : pending ? t('本机待同步', 'Unsynced')
    : connected ? t('已同步', 'Synced') : t('连接 GitHub', 'Connect GitHub')
  const Icon = !online ? CloudOff : error ? CloudAlert : busy ? RefreshCw : pending ? CloudUpload : connected ? CloudCheck : Cloud
  function close() { setOpen(false); setRenew(false); setMissingToken(false) }
  async function forget() {
    await disconnect()
    close()
  }

  return <>
    <button className={'account' + (error || pending ? ' needs-sync' : '')}
      disabled={!ready} aria-label={label} title={label} onClick={() => setOpen(true)}>
      <Icon className={busy ? 'spin' : ''} size={19} />
      <span>{label}</span>
    </button>
    {open && <Modal title={t('GitHub 同步', 'GitHub sync')} onClose={close}>
      <div className="sync">
        {!online && <p>{t('当前离线，可以继续浏览和修改本机记录。',
          'You’re offline. You can still browse and edit entries on this device.')}</p>}
        {online && coverStatus && albums.length > 0 && <p role="status">
          {coverStatus === 'preparing' ? t('正在缓存专辑封面…', 'Saving covers for offline use…')
            : coverStatus === 'ready' ? t('专辑封面已缓存，可以离线查看。', 'Covers are available offline.')
            : t('部分封面未能缓存，联网后重新打开可再次下载。',
              'Some covers are unavailable offline. Reopen Spun while online to try again.')}
        </p>}
        {error && <p role="alert">{error.translate(t)}</p>}
        {conflict ? <>
          <p>{t('选择所有冲突项目要保留的版本。其他修改将自动合并。',
            'Your choice applies to all conflicts. Spun will merge the other changes automatically.')}</p>
          <div className="actions">
            <button disabled={!online} onClick={() => sync('remote')}>{t('保留 GitHub 版本', 'Keep GitHub version')}</button>
            <button className="primary" disabled={!online} onClick={() => sync('local')}>{t('保留本机版本', 'Keep local version')}</button>
          </div>
        </> : connected && !renew ? <>
          <p>{t('已连接私有仓库', 'Connected to the private repository')} <b>BiiiiiigBun/Spun-data</b>
            {t('。专辑、点评和评分会自动保存到', '. Spun automatically saves your albums, reviews, notes, and ratings to')}{' '}
            <code>data/albums.json</code>{t('。', '.')}</p>
          <p>{pending
            ? t('本机还有等待上传的修改。', 'Some changes on this device are waiting to sync.')
            : t('断开连接会清除本机的专辑快照和封面缓存。', 'Disconnecting clears the album snapshot and cached covers on this device.')}</p>
          <div className="actions">
            <button disabled={busy || pending} onClick={forget}>{t('断开连接', 'Disconnect')}</button>
            <button disabled={busy} onClick={() => setRenew(true)}>{t('更换令牌', 'Replace token')}</button>
            <button className="primary" disabled={busy || !online} onClick={() => sync()}>
              {busy ? t('同步中…', 'Syncing…') : t('立即同步', 'Sync now')}
            </button>
          </div>
        </> : <form noValidate onSubmit={async event => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const token = String(data.get('token')).trim()
          if (!token) return setMissingToken(true)
          await connect(token, data.has('remember'))
          if (!getState().error) close()
        }}>
          <p>{pending && t('本机有等待上传的记录。', 'Some entries on this device are waiting to sync. ')}
            {t('连接私有仓库后，专辑和点评会自动同步到 GitHub。',
              'Connect the private repository to automatically sync your albums, reviews, and notes to GitHub.')}</p>
          <ol>
            <li><a href={createUrl} target="_blank" rel="noreferrer">
              {t('在 GitHub 创建专用令牌', 'Create a token on GitHub')} <ExternalLink size={13} />
            </a></li>
            <li>{t('选择', 'Choose')} <b>Only select repositories</b>{t('，只勾选', ' and select only')} <b>Spun-data</b>{t('。', '.')}</li>
            <li>{t('确认', 'Set')} <b>Contents</b> {t('为', 'to')} <b>Read and write</b>{t('，点击', '. Click')}{' '}
              <b>Generate token</b>{t('，将令牌粘贴到下方。', ' and paste the token below.')}</li>
          </ol>
          <input type="password" aria-label={t('GitHub 访问令牌', 'GitHub access token')} name="token" required placeholder="github_pat_…"
            autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={missingToken}
            onChange={() => setMissingToken(false)} />
          {missingToken && <p role="alert">{t('请填写 GitHub 访问令牌。', 'Enter your GitHub access token.')}</p>}
          <label><input type="checkbox" name="remember" />{t('在这台私人设备上记住令牌', 'Remember this token on this device')}</label>
          <small>{t('令牌仅发送给 GitHub。浏览器会保存专辑和封面供离线使用。勾选后，令牌也会保留至断开连接。',
            'Spun sends your token only to GitHub. Albums and covers stay on this device for offline use. Check the box to keep the token until you disconnect.')}</small>
          <button disabled={busy || !online} className="primary">
            {busy ? t('正在连接…', 'Connecting…') : t('连接并同步', 'Connect and sync')}
          </button>
          {!connected && !pending && albums.length > 0 &&
            <button type="button" disabled={busy} onClick={forget}>{t('清除本机快照和封面缓存', 'Clear local snapshot and cached covers')}</button>}
        </form>}
      </div>
    </Modal>}
  </>
}
