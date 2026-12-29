import { useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../core/supabase'
import type { IconName } from '../../core/icons'
import { PageHead, Tiles, type Tone } from '../../core/kit'
import { SECTIONS, SECTION_ICON } from '../regels/sections'
import { isSystem, useToday } from '../../core/today'
import { actionFor, type Flag } from '../controltower/ControlTower'

type Item = { label: string; to: string; icon: IconName; also?: string }
/** Eén regel toevoegen = staat op de pagina en in het zoekveld (`also` = andere woorden waarop je het vindt). */
const GROUPS: { title: string; tone: Tone; items: Item[] }[] = [
  { title: 'Klanten en geld', tone: 'klant', items: [
    { icon: 'people', label: 'Relaties', to: '/relaties', also: 'klanten partners onderaannemers contact telefoon' },
    { icon: 'kast', label: 'Alle projecten', to: '/projecten', also: 'afgesloten gepauzeerd archief pijplijn' },
    { icon: 'euro', label: 'Verkoopfacturen', to: '/facturen', also: 'yuki betaling voorschot saldo' },
    { icon: 'cart', label: 'Aankoopfacturen', to: '/facturen?tab=aankoop', also: 'yuki leveranciers betalen' },
    { icon: 'chart', label: 'Cijfers', to: '/cijfers', also: 'rapport omzet marge' },
  ] },
  { title: 'Werk', tone: 'bestellen', items: [
    { icon: 'hammer', label: 'Opdrachten', to: '/opdrachten', also: 'onderaannemers' },
    { icon: 'clip', label: 'Taken', to: '/taken' },
    { icon: 'cal', label: 'Capaciteit', to: '/capaciteit', also: 'planning weken' },
    { icon: 'mail', label: 'Alle mails', to: '/inbox', also: 'inbox postvak' },
    { icon: 'link', label: 'Verstuurde mails', to: '/mails', also: 'mails' },
  ] },
  { title: 'VON en systeem', tone: 'taken', items: [
    { icon: 'von', label: 'Voorstellen van VON', to: '/von', also: 'goedkeuren wacht op jou' },
    { icon: 'clock', label: 'Wat VON deed', to: '/von?tab=gedaan', also: 'logboek agents ongedaan' },
    { icon: 'team', label: 'Team van VON', to: '/von?tab=team', also: 'agents kosten aanleren zelf doen' },
    { icon: 'gear', label: 'Instellingen', to: '/instellingen', also: 'back-up sleutels siri' },
    { icon: 'eye', label: 'Portaal bekijken', to: '/portaal', also: 'klant partner onderaannemer voorbeeld' },
  ] },
  { title: 'Rekenregels', tone: 'prijs', items: SECTIONS.map((s) => ({ icon: SECTION_ICON[s] ?? 'gear', label: s, to: `/regels?sectie=${encodeURIComponent(s)}`, also: 'rekenregels regels' + (s === 'Prijzen' ? ' prijslijsten eigen artikels voorraad' : '') })) },
]

export function Beheer() {
  const [q, setQ] = useState('')
  const system = (useToday<Flag>().data?.items ?? []).filter((f) => isSystem(f) && f.prio < 3)
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => words.every((w) => `${i.label} ${i.also ?? ''}`.toLowerCase().includes(w))) })).filter((g) => g.items.length)
  return (
    <section className="bh">
      <PageHead title="Beheer"><input type="search" className="search-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zoeken" aria-label="Zoeken in beheer" /></PageHead>
      {system.length > 0 && <ul className="bh-sys" aria-label="Systemen">{system.map((f) => { const a = actionFor(f); return <li key={f.kind + (f.ref ?? f.title)}><span><b>{f.title}</b>{f.detail && <span>{f.detail}</span>}</span>{a.to.startsWith('http') ? <a href={a.to} target="_blank" rel="noreferrer" className="ozv-btn c-klant">Bekijken</a> : <Link to={a.to} className="ozv-btn c-klant">Bekijken</Link>}</li> })}</ul>}
      {groups.length === 0 && <p className="muted">Niets gevonden.</p>}
      {groups.map((g) => <section key={g.title}><h2>{g.title}</h2><Tiles label={g.title} items={g.items.map((i) => ({ key: i.to, label: i.label, icon: i.icon, tone: g.tone, to: i.to }))} /></section>)}
      <footer><span className="muted">Versie {__BUILD__}</span><button onClick={() => window.location.reload()}>App vernieuwen</button><button onClick={() => supabase.auth.signOut()}>Afmelden</button></footer>
    </section>
  )
}
