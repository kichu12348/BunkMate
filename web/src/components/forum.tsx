import { useEffect, useRef, useState, type FormEvent } from 'react'
import { forumIdentity, publicImageUrl, readForumMessage } from '@bunkmate/core/campus'
import type { Message } from '@bunkmate/core/api-types'
import { api, message } from '../client/api'
import { useApp } from '../client/app-state'
import type { Profile } from '../domain/models'
import { Icon, Notice, ScreenHeader, Sheet } from './ui'

interface Page { messages: Message[]; next: number | null }
interface Gif { url: string; title: string }
const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function mergeMessages(previous: Message[], incoming: Message[]) {
  const unique = new Map(previous.map((item) => [String(item.id), item]))
  for (const item of incoming) unique.set(String(item.id), item)
  return [...unique.values()].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
}

function GifPicker({ account, close, select }: { account: string; close: () => void; select: (gif: Gif) => void }) {
  const [query, setQuery] = useState('')
  const [gifs, setGifs] = useState<Gif[]>([])
  const [state, setState] = useState({ loading: true, error: '' })

  useEffect(() => {
    const current = new AbortController()
    const timeout = setTimeout(async () => {
      setState({ loading: true, error: '' })
      try {
        const matches = await api<Gif[]>('forum/gifs?' + new URLSearchParams({ q: query.trim() }), undefined, current.signal, account)
        if (!current.signal.aborted) {
          setGifs(matches)
          setState({ loading: false, error: '' })
        }
      } catch (problem) {
        if (!current.signal.aborted) setState({ loading: false, error: message(problem) })
      }
    }, query ? 275 : 0)
    return () => { clearTimeout(timeout); current.abort() }
  }, [account, query])

  return <Sheet title="Choose a GIF" close={close}>
    <div className="stack">
      <label>Search GIFs<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100} /></label>
      {state.error && <Notice error>{state.error}</Notice>}
      {state.loading && <p className="muted" role="status">Loading GIFs…</p>}
      {!state.loading && !state.error && !gifs.length && <Notice>No matching GIFs.</Notice>}
      <div className="gif-grid">{gifs.map((gif) => <button type="button" key={gif.url} onClick={() => select(gif)}>
        <img src={gif.url} alt={gif.title} loading="lazy" referrerPolicy="no-referrer" />
      </button>)}</div>
      <small className="muted">GIFs by KLIPY</small>
    </div>
  </Sheet>
}

export function Forum() {
  const { profile, offline } = useApp()
  return profile ? <ForumThread key={profile.id} profile={profile} offline={offline} /> : null
}

function ForumThread({ profile, offline }: { profile: Profile; offline: boolean }) {
  const [items, setItems] = useState<Message[]>([])
  const [next, setNext] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [historyError, setHistoryError] = useState('')
  const [error, setError] = useState('')
  const [connection, setConnection] = useState<'connecting' | 'online' | 'disconnected'>('connecting')
  const [retry, setRetry] = useState(0)
  const [draft, setDraft] = useState('')
  const [attachment, setAttachment] = useState<Gif>()
  const [gifsOpen, setGifsOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const socket = useRef<WebSocket | undefined>(undefined)
  const scrollArea = useRef<HTMLDivElement>(null)
  const forum = useRef<HTMLElement>(null)
  const scroll = useRef<'bottom' | { height: number; top: number } | undefined>(undefined)
  const active = useRef<AbortController | undefined>(undefined)
  const account = profile.id
  const sender = forumIdentity(profile.name)
  const online = !offline && connection === 'online'

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const resize = () => forum.current?.style.setProperty('--forum-height', viewport.height + 'px')
    resize()
    viewport.addEventListener('resize', resize)
    return () => viewport.removeEventListener('resize', resize)
  }, [])

  useEffect(() => {
    const list = scrollArea.current
    if (list && scroll.current) {
      list.scrollTop = scroll.current === 'bottom'
        ? list.scrollHeight
        : scroll.current.top + list.scrollHeight - scroll.current.height
      scroll.current = undefined
    }
  }, [items])

  useEffect(() => {
    if (offline) return
    const controller = new AbortController()
    active.current = controller
    setLoading(true)
    setHistoryError('')
    api<Page>('forum/history', undefined, controller.signal, account).then((page) => {
      scroll.current = 'bottom'
      setItems((previous) => mergeMessages(previous, page.messages))
      setNext(page.next)
    }).catch((problem) => {
      if (!controller.signal.aborted) setHistoryError(message(problem))
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })

    let closed = false
    let reconnect: ReturnType<typeof setTimeout>
    let attempt = 0
    function connect() {
      const url = new URL('/api/forum/socket', location.href)
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      url.searchParams.set('account', account)
      const current = new WebSocket(url)
      socket.current = current
      current.addEventListener('open', () => {
        if (closed) return
        setConnection('online')
        if (attempt) {
          void api<Page>('forum/history', undefined, controller.signal, account)
            .then((page) => { if (!controller.signal.aborted) setItems((previous) => mergeMessages(previous, page.messages)) })
            .catch(() => undefined)
        }
        attempt = 0
      })
      current.addEventListener('message', ({ data }) => {
        if (closed || typeof data !== 'string') return
        try {
          const packet = JSON.parse(data)
          if (packet.type === 'error' && typeof packet.message === 'string') {
            setError(packet.message)
            setSending(false)
            return
          }
          const item = readForumMessage(packet.item)
          if (!item) return
          const list = scrollArea.current
          if (packet.type === 'sent' || (list && list.scrollHeight - list.scrollTop - list.clientHeight < 120)) scroll.current = 'bottom'
          setItems((previous) => mergeMessages(previous, [item]))
          if (packet.type === 'sent') {
            setSending(false)
            setDraft('')
            setAttachment(undefined)
          }
        } catch { /* Skip malformed messages. */ }
      })
      current.addEventListener('close', () => {
        if (closed) return
        setSending(false)
        setConnection('disconnected')
        if (attempt < 4) reconnect = setTimeout(connect, 2000 * ++attempt)
      })
    }
    setConnection('connecting')
    connect()
    return () => {
      controller.abort()
      closed = true
      clearTimeout(reconnect)
      socket.current?.close()
      socket.current = undefined
    }
  }, [account, offline, retry])

  async function older() {
    if (next === null || loading) return
    setLoading(true)
    setHistoryError('')
    const signal = active.current?.signal
    try {
      const page = await api<Page>('forum/history?offset=' + next, undefined, signal, account)
      if (signal?.aborted) return
      const list = scrollArea.current
      if (list) scroll.current = { height: list.scrollHeight, top: list.scrollTop }
      setItems((previous) => mergeMessages(previous, page.messages))
      setNext(page.next)
    } catch (problem) { if (!signal?.aborted) setHistoryError(message(problem)) }
    finally { if (!signal?.aborted) setLoading(false) }
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending || socket.current?.readyState !== WebSocket.OPEN) return
    const imageMatch = /\*img:([^*]+)\*/.exec(draft)
    const image = attachment?.url ?? publicImageUrl(imageMatch?.[1]?.trim())
    if (imageMatch && !image) { setError('Use an HTTPS link for the image.'); return }
    const content = draft.replace(/\*img:[^*]+\*/g, '').trim()
    if (!content && !image) return
    setError('')
    try {
      socket.current.send(JSON.stringify({ content, image }))
      setSending(true)
    } catch { setError('Your message could not be sent. Reconnect and try again.') }
  }

  return <main className="forum" ref={forum}>
    <ScreenHeader title="Public Forum" back subtitle={online ? 'Online' : offline ? 'Offline' : connection === 'connecting' ? 'Connecting…' : 'Disconnected'} />
    <div className="forum-thread" ref={scrollArea}>
      {!offline && (historyError || connection === 'disconnected') && <button className="text-button" type="button" onClick={() => setRetry((count) => count + 1)}>Reconnect</button>}
      {offline && <Notice>Reconnect to read and send forum messages.</Notice>}
      {historyError && <Notice error>{historyError}</Notice>}
      {next !== null && <button type="button" className="text-button" disabled={loading || offline} onClick={() => void older()}>Load earlier messages</button>}
      {loading && !offline && <p role="status" className="muted">Loading messages…</p>}
      {!items.length && !loading && !historyError && <Notice>No messages yet.</Notice>}
      <ol className="message-list" aria-label="Messages">
        {items.map((item) => <li className={'forum-message' + (item.sender_id === sender ? ' own-message' : '')} key={item.id}>
          <div className="spread"><strong>{item.sender_name}</strong><time dateTime={item.timestamp}>{time.format(new Date(item.timestamp))}</time></div>
          {item.content && <p>{item.content}</p>}
          {item.image_url && <img src={item.image_url} loading="lazy" referrerPolicy="no-referrer" alt="Shared in the forum" />}
        </li>)}
      </ol>
    </div>
    <form className="forum-composer" onSubmit={send}>
      {error && <Notice error>{error}</Notice>}
      {attachment && <div className="forum-attachment"><img src={attachment.url} alt={attachment.title} referrerPolicy="no-referrer" />
        <button type="button" className="text-button" disabled={sending} onClick={() => setAttachment(undefined)}>Remove GIF</button>
      </div>}
      <div className="forum-input">
        <button type="button" className="icon-button gif-button" disabled={!online || sending} aria-label="Choose a GIF" onClick={() => setGifsOpen(true)}>GIF</button>
        <textarea rows={1} maxLength={2000} placeholder="Write a message" aria-label="Message" value={draft} readOnly={sending} onChange={(event) => setDraft(event.target.value)} />
        <button className="icon-button send-message" aria-label="Send message" disabled={!online || sending || (!draft.trim() && !attachment)}><Icon name="send" size={18} /></button>
      </div>
    </form>
    {gifsOpen && <GifPicker account={account} close={() => setGifsOpen(false)} select={(gif) => { setAttachment(gif); setGifsOpen(false) }} />}
  </main>
}
