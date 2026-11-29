import { useEffect, useState } from 'react'
import { Icon, Sheet } from './ui'

const androidApk = 'https://github.com/kichu12348/BunkMate/releases/download/v4.0.0/bonk_mate_v4.apk'

export function GetApp() {
  const [open, setOpen] = useState(false)
  const [platform, setPlatform] = useState<'apple' | 'android' | 'other'>('other')
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const iosNavigator = navigator as Navigator & { standalone?: boolean }
    const apple = /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    setPlatform(apple ? 'apple' : /Android/.test(navigator.userAgent) ? 'android' : 'other')
    const mode = window.matchMedia('(display-mode: standalone)')
    const update = () => setInstalled(iosNavigator.standalone === true || mode.matches)
    update()
    mode.addEventListener('change', update)
    return () => mode.removeEventListener('change', update)
  }, [])

  if (platform === 'apple' && installed) return null
  if (platform === 'android') return <a className="get-app" aria-label="Get app, download the Android APK" href={androidApk}>
    <Icon name="download-outline" size={19} /> Get app
  </a>

  return <>
    <button type="button" className="get-app" onClick={() => setOpen(true)}>
      <Icon name={platform === 'apple' ? 'phone-portrait-outline' : 'download-outline'} size={19} />
      {platform === 'apple' ? 'Add to Home Screen' : 'Get app'}
    </button>
    {open && <Sheet title={platform === 'apple' ? 'Add BunkMate to Home Screen' : 'Get BunkMate'} close={() => setOpen(false)}>
      <div className="install-options">
        <section className="install-option" aria-labelledby="install-ios">
          <h3 id="install-ios"><Icon name="logo-apple" /> iPhone and iPad</h3>
          {installed ? <p className="muted">BunkMate is already installed on this device.</p> : <ol>
            <li>Open BunkMate in Safari and tap <strong>Share</strong> <Icon name="share-outline" size={15} />.</li>
            <li>Choose <strong>Add to Home Screen</strong>.</li>
            <li>Turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.</li>
          </ol>}
        </section>
        {platform !== 'apple' && <section className="install-option" aria-labelledby="install-android">
          <h3 id="install-android"><Icon name="logo-android" /> Android</h3>
          <a className="action outline" href={androidApk}><Icon name="download-outline" /> Download APK</a>
        </section>}
      </div>
    </Sheet>}
  </>
}
