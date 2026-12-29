import { useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../core/supabase'
import { SECTIONS } from '../regels/sections'
import { isSystem, useToday } from '../../core/today'
import { actionFor, type Flag } from '../controltower/ControlTower'

type Item = { label: string; to: string; also?: string }
/** Eén regel toevoegen = staat op de pagina en in het zoekveld (`also` = andere woorden waarop je het vindt). */
const GROUPS: { title: string; items: Item[] }[] = [
  { title: 'Klanten en geld', items: [
    { label: 'Relaties', to: '/relaties', also: 'klanten partners onderaannemers contact telefoon' },
    { label: 'Alle projecten', to: '/projecten', also: 'afgesloten gepauzeerd archief pijplijn' },
    { label: 'Verkoopfacturen', to: '/facturen', also: 'yuki betaling voorschot saldo' },
    { label: 'Aankoopfacturen', to: '/facturen?tab=aankoop', also: 'yuki leveranciers betalen' },
    { label: 'Cijfers', to: '/cijfers', also: 'rapport omzet marge' },
  ] },
  { title: 'Werk', items: [
    { label: 'Opdrachten', to: '/opdrachten', also: 'onderaannemers' },
    { label: 'Taken', to: '/taken' },
    { label: 'Capaciteit', to: '/capaciteit', also: 'planning weken' },
    { label: 'Alle mails', to: '/inbox', also: 'inbox postvak' },
    { label: 'Verstuurd door de app', to: '/mails', also: 'mails' },
  ] },
  { title: 'VON en systeem', items: [
    { label: 'Voorstellen van VON', to: '/von', also: 'goedkeuren wacht op jou' },
    { label: 'Wat VON deed', to: '/von?tab=gedaan', also: 'logboek agents ongedaan' },
    { label: 'Team van VON', to: '/von?tab=team', also: 'agents kosten aanleren zelf doen' },
    { label: 'Instellingen', to: '/instellingen', also: 'back-up sleutels siri' },
    { label: 'Portaal bekijken', to: '/portaal', also: 'klant partner onderaannemer voorbeeld' },
  ] },
  { title: 'Rekenregels', items: SECTIONS.map((s) => ({ label: s, to: `/regels?sectie=${encodeURIComponent(s)}`, also: 'rekenregels regels' + (s === 'Prijzen' ? ' prijslijsten eigen artikels voorraad' : '') })) },
]

export function Beheer() {
  const [q, setQ] = useState('')
  const system = (useToday<Flag>().data?.items ?? []).filter((f) => isSystem(f) && f.prio < 3)
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => words.every((w) => `${i.label} ${i.also ?? ''}`.toLowerCase().includes(w))) })).filter((g) => g.items.length)
  return (
    <section className="bh">
      <header><h1>Beheer</h1><input type="search" className="bh-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zoeken in beheer" aria-label="Zoeken in beheer" /></header>
      {system.length > 0 && <ul className="bh-sys" aria-label="Systemen">{system.map((f) => { const a = actionFor(f); return <li key={f.kind + (f.ref ?? f.title)}><span><b>{f.title}</b>{f.detail && <span>{f.detail}</span>}</span>{a.to.startsWith('http') ? <a href={a.to} target="_blank" rel="noreferrer">Bekijken</a> : <Link to={a.to}>Bekijken</Link>}</li> })}</ul>}
      {groups.length === 0 && <p className="muted">Niets gevonden.</p>}
      <div className="bh-grid">
        {groups.map((g) => <section key={g.title} className={g.title === 'Rekenregels' ? 'wide' : ''}><h2>{g.title}</h2><ul>{g.items.map((i) => <li key={i.to}><Link to={i.to}>{i.label}</Link></li>)}</ul></section>)}
      </div>
      <footer><span className="muted">Versie {__BUILD__}</span><button onClick={() => window.location.reload()}>App vernieuwen</button><button onClick={() => supabase.auth.signOut()}>Afmelden</button></footer>
    </section>
  )
}
