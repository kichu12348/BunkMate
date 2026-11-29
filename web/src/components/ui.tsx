import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import glyphs from './ionicons.json'

export type IconName = keyof typeof glyphs

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <span className="icon" aria-hidden="true" style={{ fontSize: size }}>{String.fromCodePoint(glyphs[name])}</span>
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <p className={error ? 'notice notice-error' : 'notice'} role={error ? 'alert' : 'status'}>
    <Icon name={error ? 'alert-circle-outline' : 'information-circle-outline'} size={16} /> {children}
  </p>
}

export function ScreenHeader({ title, subtitle, back = false, backTo = '/' }: { title: string; subtitle?: string; back?: boolean; backTo?: '/' | '/settings' | '/report' }) {
  return <header className="screen-header">
    {back && <Link className="icon-button" to={backTo} aria-label={backTo === '/' ? 'Back to Home' : backTo === '/settings' ? 'Back to Settings' : 'Back to Report'}><Icon name="chevron-back" size={24} /></Link>}
    <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
  </header>
}

export function Sheet({ title, children, close, placement = 'bottom', hideHeader = false }: {
  title: string; children: ReactNode; close: () => void; placement?: 'bottom' | 'center' | 'fullscreen'; hideHeader?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog?.close()
      document.body.style.overflow = overflow
    }
  }, [])
  return <dialog ref={ref} className={'sheet sheet-' + placement} aria-labelledby={heading} onCancel={(event) => { event.preventDefault(); close() }}
    onClick={(event) => { if (event.target === event.currentTarget) close() }}>
    <section className="sheet-content">
      {hideHeader ? <h2 id={heading} className="sr-only">{title}</h2> : <div className="sheet-header"><h2 id={heading}>{title}</h2><button type="button" className="icon-button" onClick={close} aria-label="Close"><Icon name="close" size={24} /></button></div>}
      {children}
    </section>
  </dialog>
}
