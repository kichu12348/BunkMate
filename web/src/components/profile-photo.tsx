import { useEffect, useState, type ChangeEvent } from 'react'
import { message } from '../client/api'
import { getProfilePhoto, saveProfilePhoto } from '../client/storage'
import { Icon, Notice } from './ui'

export function ProfilePhoto({ account }: { account: string }) {
  const [photo, setPhoto] = useState<Blob>()
  const [src, setSrc] = useState<string>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let current = true
    void getProfilePhoto(account).then((value) => { if (current) setPhoto(value) }).catch(() => undefined)
    return () => { current = false }
  }, [account])

  useEffect(() => {
    if (!photo) { setSrc(undefined); return }
    const url = URL.createObjectURL(photo)
    setSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  async function save(file?: File) {
    setBusy(true)
    setError('')
    try {
      if (file && (!/^image\/(jpeg|png|webp|avif|gif)$/.test(file.type) || file.size > 5 * 1024 * 1024)) {
        throw new Error('Choose a JPG, PNG, WebP, AVIF, or GIF image under 5 MB.')
      }
      await saveProfilePhoto(account, file)
      setPhoto(file)
    } catch (problem) { setError(message(problem)) }
    finally { setBusy(false) }
  }

  function change(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (file) void save(file)
  }

  return <>
    <label className="profile-icon photo-control" title="Change profile photo">
      {src ? <img src={src} alt="" onError={() => setSrc(undefined)} /> : <Icon name="person" size={40} />}
      <span className="photo-camera"><Icon name="camera" size={14} /></span>
      <input className="sr-only" type="file" aria-label="Change profile photo" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" disabled={busy} onChange={change} />
    </label>
    {error && <Notice error>{error}</Notice>}
  </>
}
