import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { modules } from '../modules/registry'
import { startToday, useToday } from './today'
import { openPoints, useActiveProjects } from './activeProjects'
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

const TAB_ICON: Record<string, string> = {
  controltower: 'M4 5h16M4 5v14h16V5M4 10h16M10 10v9M15 10v9',
  inkoop: 'M3 4h2.5l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.2L21 7H6.2M10 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM18 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  planning: 'M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5zM4 10h16M8.5 3v4M15.5 3v4',
  von: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18',
}
const Badge = ({ n }: { n: number }) => (n > 0 ? <span className="side-badge">{n}</span> : null)
/** Adressen die onder Beheer vallen (het menu-item licht dan op). */
const BEHEER = ['/beheer', '/relaties', '/facturen', '/cijfers', '/instellingen', '/regels', '/mails', '/inbox', '/portaal']

/**
 * Kader van de app (29/12/2026, voorstel "nieuwe flow"): links een vast menu met Overzicht · Bestellingen · Agenda, daaronder de lopende
 * projecten (goud = aantal punten waarvoor jij aan zet bent), onderaan VON en Beheer. Op de gsm: kopbalk + vier tabs onderaan.
 */
export function Layout() {
  useEffect(() => startToday(), [])
  const wide = useWide()
  const loc = useLocation()
  const today = useToday<Item>().data
  const projects = useActiveProjects().data
  const orders = (today?.items ?? []).filter((f) => (f.kind === 'bestelling' || f.kind === 'levertijd') && f.prio < 3).length
  const count: Record<string, number> = { inkoop: orders, von: (today?.items ?? []).filter((f) => f.kind === 'von_voorstel').length }
  const items = modules.filter((m) => m.inMenu !== false)
  // menu-item licht ook op voor zijn andere adressen (Agenda: opdrachten, capaciteit; Bestellingen: aankoopfacturen)
  const curTab = new URLSearchParams(loc.search).get('tab')
  const isOn = (m: (typeof modules)[number]) => loc.pathname === m.path || (m.also ?? []).some((a) => {
    const [path, q] = a.split('?')
    return loc.pathname === path && (new URLSearchParams(q ?? '').get('tab') ?? null) === (curTab ?? null)
  })
  const here = decodeURIComponent(loc.pathname.match(/^\/projecten\/([^/]+)/)?.[1] ?? '')
  const beheerOn = BEHEER.includes(loc.pathname) && !items.some(isOn)
  const vraag = <button className="side-ask" onClick={() => window.dispatchEvent(new Event('von-open'))}>Vraag</button>

  const page = (
    <main>
      <ErrorBoundary key={loc.pathname}>
        <Outlet />
      </ErrorBoundary>
    </main>
  )
  const extra = <>{loc.pathname !== '/von' && <Von />}<ToastHost /></>

  if (wide) return (
    <div className="shell wide">
      <aside className="side">
        <Link to="/overzicht" className="side-logo" aria-label="Overzicht"><img src={logo} alt="Vonstruct" /></Link>
        <div className="side-tools"><SearchButton /><NewMenu /></div>
        <nav aria-label="Menu">
          {items.map((m) => <NavLink key={m.id} to={m.path} className={isOn(m) ? 'side-a on' : 'side-a'}><span>{m.label}</span><Badge n={count[m.id] ?? 0} /></NavLink>)}
        </nav>
        <nav aria-label="Projecten" className="side-projects">
          <Link to="/projecten" className={'side-h' + (loc.pathname === '/projecten' ? ' on' : '')}>Projecten</Link>
          {(projects ?? []).map((p) => (
            <Link key={p.project_id} to={`/projecten/${encodeURIComponent(p.project_code)}`} className={here === p.project_code ? 'side-a on' : 'side-a'} title={`${p.project_code}${p.title ? ' · ' + p.title : ''}`}>
              <span>{p.client_name ?? p.title ?? p.project_code}</span><Badge n={openPoints(today?.items, p.project_code)} />
            </Link>
          ))}
        </nav>
        <nav aria-label="VON en beheer" className="side-foot">
          <div className="side-von"><Link to="/von" className={loc.pathname === '/von' ? 'side-a on' : 'side-a'}><span>VON</span><Badge n={count.von} /></Link>{loc.pathname !== '/von' && vraag}</div>
          <Link to="/beheer" className={beheerOn ? 'side-a on' : 'side-a'}><span>Beheer</span></Link>
        </nav>
      </aside>
      <div className="shell-main">{page}</div>
      {extra}
    </div>
  )

  const tabs = [...items, ...modules.filter((m) => m.id === 'von')]
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/overzicht" className="topbar-home" aria-label="Overzicht"><img className="topbar-logo" src={logo} alt="Vonstruct" /></Link>
        <NewMenu />
        <SearchButton />
        <Link to="/beheer" className="tb-avatar" aria-label="Beheer" title="Beheer">OV</Link>
      </header>
      {page}
      <nav className="tabbar" aria-label="Menu">
        {tabs.map((m) => (
          <NavLink key={m.id} to={m.path} className={isOn(m) || (m.id === 'controltower' && !!here) ? 'on' : ''}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TAB_ICON[m.id]} /></svg>
            <span>{m.label}</span>
            {(count[m.id] ?? 0) > 0 && <span className="tab-badge">{count[m.id]}</span>}
          </NavLink>
        ))}
      </nav>
      {extra}
    </div>
  )
}
