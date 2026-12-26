import { useState, useSyncExternalStore } from 'react'
import { Cloud, CloudAlert, CloudCheck, CloudUpload, ExternalLink, RefreshCw } from 'lucide-react'
import { connect, disconnect, getState, subscribe, sync } from './library'
import { Modal } from './Modal'

const createUrl = 'https://github.com/settings/personal-access-tokens/new?name=Spun&target_name=BiiiiiigBun&contents=write&expires_in=90'

export function Account() {
  const { busy, pending, connected, error, conflict } = useSyncExternalStore(subscribe, getState)
  const [open, setOpen] = useState(false)
  const [renew, setRenew] = useState(false)
  const label = error ? '同步异常' : busy ? '同步中' : pending ? '本机待同步' : connected ? '已同步' : '连接 GitHub'
  const Icon = error ? CloudAlert : busy ? RefreshCw : pending ? CloudUpload : connected ? CloudCheck : Cloud
  function close() { setOpen(false); setRenew(false) }

  return <>
    <button className={'account' + (error || pending ? ' needs-sync' : '')}
      aria-label={label} title={label} onClick={() => setOpen(true)}>
      <Icon className={busy ? 'spin' : ''} size={19} />
      <span>{label}</span>
    </button>
    {open && <Modal title="GitHub 同步" onClose={close}>
      <div className="sync">
        {error && <p role="alert">{error}</p>}
        {conflict ? <>
          <p>选择所有冲突项目要保留的版本。其他修改将自动合并。</p>
          <div className="actions">
            <button onClick={() => sync('remote')}>保留 GitHub 版本</button>
            <button className="primary" onClick={() => sync('local')}>保留本机版本</button>
          </div>
        </> : connected && !renew ? <>
          <p>已连接私有仓库 <b>BiiiiiigBun/Spun-data</b>。专辑、点评和评分会自动保存到 <code>data/albums.json</code>。</p>
          <p>{pending ? '本机还有等待上传的修改。' : '本机没有等待上传的修改。'}</p>
          <div className="actions">
            <button disabled={busy || pending} onClick={() => { disconnect(); close() }}>断开连接</button>
            <button disabled={busy} onClick={() => setRenew(true)}>更换令牌</button>
            <button className="primary" disabled={busy} onClick={() => sync()}>{busy ? '同步中…' : '立即同步'}</button>
          </div>
        </> : <form onSubmit={async event => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          await connect(String(data.get('token')), data.has('remember'))
          if (!getState().error) close()
        }}>
          <p>{pending ? '本机有等待上传的记录。' : ''}连接私有仓库后，专辑和点评会自动同步到 GitHub。</p>
          <ol>
            <li><a href={createUrl} target="_blank" rel="noreferrer">在 GitHub 创建专用令牌 <ExternalLink size={13} /></a></li>
            <li>选择 <b>Only select repositories</b>，只勾选 <b>Spun-data</b>。</li>
            <li>确认 <b>Contents</b> 为 <b>Read and write</b>，点击 <b>Generate token</b>，将令牌粘贴到下方。</li>
          </ol>
          <input type="password" aria-label="GitHub 访问令牌" name="token" required placeholder="github_pat_…"
            autoComplete="off" autoCapitalize="none" spellCheck={false} />
          <label><input type="checkbox" name="remember" />在这台私人设备上记住令牌</label>
          <small>令牌仅发送给 GitHub。勾选后，浏览器会在本机保存令牌，直至断开连接。</small>
          <button disabled={busy} className="primary">{busy ? '正在连接…' : '连接并同步'}</button>
        </form>}
      </div>
    </Modal>}
  </>
}
