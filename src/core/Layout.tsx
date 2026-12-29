import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { isSystem, startToday, useToday } from './today'
import { Icon, type IconName } from './icons'
import logo from '../assets/vonstruct-logo.webp'
import { Von } from './Von'
import { SearchButton } from './Search'
import { NewMenu } from './NewMenu'
import { ToastHost } from './toast'
import { ErrorBoundary } from './ErrorBoundary'

/** Breed scherm = vast menu links; gsm = kopbalk + tabbalk onderaan (maar één van beide, anders bestaan Zoeken en + Nieuw dubbel). */
function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 861px)').matches)
  useEffect(() => {
    const m = window.matchMedia('(min-width: 861px)'), on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return wide
}
type Item = { prio: number; kind: string; category: string; project_code: string | null }

/** Het menu (29/12/2026, visueel ontwerp): pictogram + één woord. `on` = adressen waarbij het oplicht. */
const MENU: { label: string; to: string; icon: IconName; phone?: boolean; on: RegExp }[] = [
  { label: 'Overzicht', to: '/overzicht', icon: 'home', phone: true, on: /^\/(overzicht|projecten)/ },
  { label: 'Bestellen', to: '/bestellingen', icon: 'cart', phone: true, on: /^\/bestellingen/ },
  { label: 'Mails', to: '/inbox', icon: 'mail', phone: true, on: /^\/inbox/ },
  { label: 'Geld', to: '/geld', icon: 'euro', phone: true, on: /^\/(geld|facturen|cijfers)/ },
  { label: 'Agenda', to: '/agenda', icon: 'cal', on: /^\/(agenda|opdrachten|capaciteit|taken)/ },
  { label: 'Relaties', to: '/relaties', icon: 'people', on: /^\/relaties/ },
]
const BEHEER = /^\/(beheer|instellingen|regels|mails|portaal)/, MEER = /^\/(beheer|instellingen|regels|mails|portaal|agenda|opdrachten|capaciteit|taken|relaties|von)/

/**
 * Kader van de app: op de computer een smalle balk links met pictogrammen, op de gsm een kopbalk en vijf tabs onderaan (Meer = Agenda, Relaties en Beheer).
 * Onderaan de balk: VON (vraag stellen) en Beheer (rood getal = iets met de systemen).
 */
export function Layout() {
  useEffect(() => startToday(), [])
  const wide = useWide()
  const loc = useLocation()
  const items = useToday<Item>().data?.items ?? []
  const at = loc.pathname + loc.search
  const system = items.filter((f) => isSystem(f) && f.prio < 3).length
  const ask = () => window.dispatchEvent(new Event('von-open'))

  const page = (
    <main className={loc.pathname === '/portaal' ? undefined : 'skin'}>
      <ErrorBoundary key={loc.pathname}>
        <Outlet />
      </ErrorBoundary>
    </main>
  )
  const extra = <>{loc.pathname !== '/von' && <Von />}<ToastHost /></>
  const entry = (m: (typeof MENU)[number], cls: string) => <Link key={m.to} to={m.to} className={cls + (m.on.test(at) ? ' on' : '')} aria-current={m.on.test(at) ? 'page' : undefined}><Icon n={m.icon} /><span>{m.label}</span></Link>

  if (wide) return (
    <div className="shell wide">
      <aside className="rail">
        <Link to="/overzicht" className="rail-logo" aria-label="Vonstruct, naar Overzicht">V</Link>
        <div className="rail-tools"><NewMenu /><SearchButton /></div>
        <nav aria-label="Menu">{MENU.map((m) => entry(m, 'rail-a'))}</nav>
        <nav aria-label="VON en beheer" className="rail-foot">
          {loc.pathname === '/von' ? <Link to="/von" className="rail-a on" aria-current="page"><Icon n="von" /><span>VON</span></Link> : <button className="rail-a" onClick={ask}><Icon n="von" /><span>VON</span></button>}
          <Link to="/beheer" className={'rail-a' + (BEHEER.test(at) ? ' on' : '')}><Icon n="gear" /><span>Beheer</span>{system > 0 && <span className="rail-n">{system}</span>}</Link>
        </nav>
      </aside>
      <div className="shell-main">{page}</div>
      {extra}
    </div>
  )

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/overzicht" className="topbar-home" aria-label="Overzicht"><img className="topbar-logo" src={logo} alt="Vonstruct" /></Link>
        <NewMenu />
        <SearchButton />
        {loc.pathname !== '/von' && <button className="tb-ico" onClick={ask} aria-label="Vraag het aan VON"><Icon n="von" /></button>}
      </header>
      {page}
      <nav className="tabbar" aria-label="Menu">{MENU.filter((m) => m.phone).map((m) => entry(m, ''))}<Link to="/beheer" className={MEER.test(at) ? 'on' : ''} aria-current={MEER.test(at) ? 'page' : undefined}><Icon n="dots" /><span>Meer</span>{system > 0 && <span className="rail-n">{system}</span>}</Link></nav>
      {extra}
    </div>
  )
}
