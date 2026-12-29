import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon, type IconName } from './icons'

/**
 * Bouwstenen van elke pagina (29/12/2026, Olivier: "doortrekken in de rest van de app, zodat er consistentie is").
 * Eén look: PageHead (titel, terug, uitleg achter "?"), Tiles (keuze met pictogram en teller), Pills (kleine keuze), IconBtn (rond), Empty.
 * Nieuwe pagina: enkel deze bouwstenen, geen eigen koppen, tabbladen of knoppen. CSS: prefix .k- in styles.css. Kaarten: .ozv-list / .ozv-item.
 */
export type Tone = 'klant' | 'mails' | 'prijs' | 'bestellen' | 'ophalen' | 'betalen' | 'taken'

/** Uitleg achter een vraagteken: de pagina blijft leeg, de tekst is er als je hem nodig hebt. */
export function Help({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', off); document.addEventListener('keydown', off)
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', off) }
  }, [open])
  return (
    <span className="k-help" ref={ref}>
      <button type="button" className="k-q" aria-expanded={open} aria-label="Uitleg" onClick={() => setOpen(!open)}><Icon n="help" w={2.2} /></button>
      {open && <span className="k-pop" role="note">{children}</span>}
    </span>
  )
}

export function PageHead({ title, sub, back, help, media, children }: { title: ReactNode; media?: ReactNode; sub?: ReactNode; back?: { to: string; label: string }; help?: ReactNode; children?: ReactNode }) {
  return (
    <header className="k-head">
      {back && <Link className="k-back" to={back.to} aria-label={'Terug naar ' + back.label} title={back.label}><Icon n="back" w={2.2} /></Link>}
      {media && <span className="k-media">{media}</span>}
      <div className="k-title"><h1>{title}{help && <Help>{help}</Help>}</h1>{sub && <p>{sub}</p>}</div>
      {children && <div className="k-acts">{children}</div>}
    </header>
  )
}

export type TileItem<K extends string = string> = { key: K; label: string; icon: IconName; tone?: Tone; n?: number | null; late?: boolean; to?: string; note?: string }
/** Rij tegels: pictogram, één woord, teller (rood = dringend). `small` = pictogram en woord naast elkaar. */
export function Tiles<K extends string>({ items, active, onPick, label, small }: { items: TileItem<K>[]; active?: K; onPick?: (k: K) => void; label: string; small?: boolean }) {
  return (
    <nav className={'k-tiles' + (small ? ' small' : '')} aria-label={label}>
      {items.map((t) => {
        const cls = `k-tile c-${t.tone ?? 'taken'}` + (t.n === 0 ? ' none' : ''), on = active === t.key
        const body = <><Icon n={t.icon} w={1.7} /><span className="k-tl">{t.label}{t.note && <small>{t.note}</small>}</span>{!!t.n && <span className={'k-n' + (t.late ? ' late' : '')}>{t.n}</span>}</>
        return t.to
          ? <Link key={t.key} to={t.to} className={cls + (on ? ' on' : '')} aria-current={on ? 'page' : undefined}>{body}</Link>
          : <button key={t.key} type="button" className={cls + (on ? ' on' : '')} aria-pressed={on} onClick={() => onPick?.(t.key)}>{body}</button>
      })}
    </nav>
  )
}

/** Kleine keuze (filter, weergave). */
export function Pills<K extends string>({ items, active, onPick, label }: { items: { key: K; label: ReactNode; n?: number }[]; active: K; onPick: (k: K) => void; label: string }) {
  return <div className="k-pills" role="group" aria-label={label}>{items.map((t) => <button key={t.key} type="button" className={active === t.key ? 'on' : ''} aria-pressed={active === t.key} onClick={() => onPick(t.key)}>{t.label}{t.n != null && <span>{t.n}</span>}</button>)}</div>
}

/** Ronde knop met enkel een pictogram; `label` is wat een schermlezer en de muis tonen. */
export function IconBtn({ icon, label, href, onClick, on, newTab }: { icon: IconName; label: string; href?: string; onClick?: () => void; on?: boolean; newTab?: boolean }) {
  const cls = 'k-round' + (on ? ' on' : '')
  return href
    ? <a className={cls} href={href} aria-label={label} title={label} {...(newTab ? { target: '_blank', rel: 'noreferrer' } : {})}><Icon n={icon} /></a>
    : <button type="button" className={cls} aria-label={label} title={label} onClick={onClick}><Icon n={icon} /></button>
}

export const Empty = ({ children = 'Klaar' }: { children?: ReactNode }) => <div className="ozv-empty k-empty c-ophalen"><Icon n="check" w={2.4} />{children}</div>
