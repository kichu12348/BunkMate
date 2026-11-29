import { useCallback, useEffect, useState } from 'react'
import { api, message } from '../client/api'
import { useApp } from '../client/app-state'
import { timeAgo } from '@bunkmate/core/attendance'
import { Icon, Notice, Sheet } from './ui'

interface AlertItem { id: string; type: string; created_at: string; data?: unknown; read_at: string | null }

export function Alerts() {
  const { profile, offline } = useApp()
  const [items, setItems] = useState<AlertItem[]>()
  const [error, setError] = useState('')
  const [read, setRead] = useState<string[]>([])
  const [confirmed, setConfirmed] = useState(false)
  const account = profile?.id ?? ''
  const key = 'bunkmate-alerts-' + account
  const load = useCallback(async (signal?: AbortSignal) => {
    setError('')
    try {
      const result = await api<AlertItem[]>('alerts', undefined, signal, account)
      if (!signal?.aborted) setItems(result)
    }
    catch (problem) { if (!signal?.aborted) setError(message(problem)) }
  }, [account])

  useEffect(() => {
    const abort = new AbortController()
    setItems(undefined)
    try { setRead(JSON.parse(localStorage.getItem(key) ?? '[]')) } catch { setRead([]) }
    if (!offline) void load(abort.signal)
    return () => abort.abort()
  }, [key, load, offline])

  function markAll() {
    const ids = [...new Set([...read, ...(items ?? []).map((item) => item.id)])]
    setRead(ids)
    try { localStorage.setItem(key, JSON.stringify(ids)) } catch {}
    setConfirmed(true)
  }

  const unread = (items ?? []).filter((item) => !item.read_at && !read.includes(item.id)).length
  return <main className="alerts-page">
    <header className="alert-page-header spread">
      <h1>Notifications</h1>
      {unread > 0 && <button type="button" className="alert-mark" onClick={markAll}>Mark All Read</button>}
    </header>
    {unread > 0 && <p className="alert-unread-banner">{unread} unread notification{unread === 1 ? '' : 's'}</p>}
    <div className="alerts-list">
      {offline && <Notice>Reconnect to load notifications.</Notice>}
      {error && <div className="survey-state" role="alert">
        <span className="status-text danger"><Icon name="alert-circle-outline" size={48} /></span>
        <h2>Error Loading Notifications</h2><p className="muted">{error}</p>
        {!offline && <button type="button" className="action outline" onClick={() => void load()}>Retry</button>}
      </div>}
      {!items && !error && !offline && <div className="spinner" aria-label="Loading notifications" />}
      {items?.length === 0 && <div className="survey-state">
        <span className="muted"><Icon name="notifications-outline" size={64} /></span>
        <h2>No Notifications</h2><p className="muted">You're all caught up! Check back later for new notifications.</p>
      </div>}
      {items?.map((item) => <article key={item.id} className="alert-card">
        <h2 className={!item.read_at && !read.includes(item.id) ? 'alert-unread' : undefined}>
          <Icon name="notifications-outline" /> {item.type.split('\\').at(-1)}
        </h2>
        <time className="muted" dateTime={item.created_at}>{timeAgo(item.created_at)}</time>
        {typeof item.data === 'string' && <p>{item.data}</p>}
      </article>)}
    </div>
    {confirmed && <Sheet title="Notifications Updated" placement="center" close={() => setConfirmed(false)}>
      <p>All notifications have been marked as read.</p>
      <button type="button" className="text-button" onClick={() => setConfirmed(false)}>OK</button>
    </Sheet>}
  </main>
}
