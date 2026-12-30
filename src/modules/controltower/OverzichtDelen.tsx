import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { ActiveProject } from '../../core/activeProjects'
import { fmtEur } from '../../core/format'
import { Icon, type IconName } from '../../core/icons'
import type { Tone } from '../../core/kit'
import { ProjectThumb } from '../../core/ProjectThumb'
import type { Phase } from '../../core/projects'
import { invokeAgenda, supabase } from '../../core/supabase'
import { onToday } from '../../core/today'
import { useQuery } from '../../core/useQuery'
import type { AnyCard } from '../bestellingen/groups'

/**
 * De blokken van het Overzicht (30/12/2026, Olivier: "een beetje mager"): grote projectkaart, komende 7 dagen, geld, net gebeurd.
 * Alles komt uit gegevens die elders al bestaan; hier staat enkel de samenvatting met een link naar de pagina zelf.
 */
const iso = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' })
const day = (n: number) => { const d = new Date(iso(new Date()) + 'T12:00'); d.setDate(d.getDate() + n); return d }
const dmy = (v: string) => new Date(v + 'T12:00').toLocaleDateString('nl-BE', { day: '2-digit', month: '2-digit', year: 'numeric' })

/** Telt op als de lijst van wat er te doen is vernieuwd is (na een wijziging in de app, anders om de 5 minuten). */
function useStamp() {
  const [s, set] = useState('')
  useEffect(() => onToday((d) => set((o) => (o && o === d.updated_at ? o : d.updated_at))), [])
  return s
}

/* ---------- agenda ---------- */
type Ev = { id: string; title: string; start: string; end: string; show_as?: string; customer?: { name?: string } | null }
/** De agenda van de komende 7 dagen: één verzoek voor de tegel Agenda en het weekoverzicht. */
export function useWeekEvents() {
  const [s, setS] = useState<{ list: Ev[] | null; failed: boolean }>({ list: null, failed: false })
  useEffect(() => {
    let on = true
    const load = () => {
      const from = new Date(); from.setHours(0, 0, 0, 0)
      invokeAgenda({ body: { action: 'list', from: from.toISOString(), to: new Date(from.getTime() + 7 * 864e5).toISOString() } })
        .then(({ data, error }) => { const l = (data as { events?: Ev[] } | null)?.events; if (on) setS((o) => (error || !l ? { list: o.list, failed: true } : { list: l, failed: false })) }, () => { if (on) setS((o) => ({ ...o, failed: true })) })
    }
    load()
    window.addEventListener('nieuw-created', load)
    return () => { on = false; window.removeEventListener('nieuw-created', load) }
  }, [])
  const visits = useMemo(() => {
    const to = iso(day(2)), l = (s.list ?? []).filter((e) => e.customer?.name && new Date(e.end) > new Date() && iso(new Date(e.start)) < to)
    return { n: l.length, today: l.some((e) => iso(new Date(e.start)) === iso(new Date())) }
  }, [s.list])
  return { ...s, visits }
}

/* ---------- grote projectkaart ---------- */
const PHASE_ICON: Record<string, IconName> = { lead: 'chat', design: 'pen', quote: 'doc', signed: 'clip', production: 'saw', installation: 'hammer' }
export function BigProject({ p, gates, image, points, cards }: { p: ActiveProject; gates: Phase[]; image?: string; points: { n: number; late: boolean }; cards: AnyCard[] }) {
  const cur = p.stage_sort ?? p.phase_sort ?? 0, to = `/projecten/${encodeURIComponent(p.project_code)}`
  const of = (r: string) => cards.filter((c) => c.kind === 'order' && c.rub === r && c.project === p.project_code).length
  const order = of('bestellen'), under = of('onderweg') + of('ophalen'), deadline = (p as { deadline?: string | null }).deadline
  const facts: [string, string, string][] = [
    ...(deadline ? [['Klaar tegen', dmy(deadline), to] as [string, string, string]] : []),
    ['Plaatsing', p.install_start ? dmy(p.install_start) : 'nog te kiezen', to + '?tab=datum'],
    ...(order ? [['Te bestellen', `${order} ${order === 1 ? 'leverancier' : 'leveranciers'}`, to + '?tab=bestellen'] as [string, string, string]] : []),
    ...(under ? [['Onderweg', `${under} ${under === 1 ? 'leverancier' : 'leveranciers'}`, to + '?tab=bestellen'] as [string, string, string]] : []),
  ]
  return (
    <article className="oc ob">
      <Link to={to} className="oc-top"><ProjectThumb url={image} name={p.client_name ?? p.title} /><span><b>{p.client_name ?? p.title ?? p.project_code}</b>{p.client_name && <small>{p.title}</small>}</span></Link>
      <ol className="ob-line">
        {gates.map((g) => {
          const st = g.sort < cur ? 'done' : g.sort === cur ? 'now' : ''
          return <li key={g.phase} className={st} aria-current={st === 'now' ? 'step' : undefined}><i><Icon n={st === 'done' ? 'check' : PHASE_ICON[g.stage ?? g.phase] ?? 'dots'} w={st === 'done' ? 2.4 : 1.8} /></i><span>{g.label}</span></li>
        })}
      </ol>
      <div className="ob-foot">
        <div className="ob-facts">{facts.slice(0, 3).map(([l, v, h]) => <Link key={l} to={h}><small>{l}</small><b>{v}</b></Link>)}</div>
        <Link to={to} className="oc-next"><span>{p.progress?.next_item ?? 'Openen'}</span>{points.n > 0 && <i className={'k-count' + (points.late ? ' late' : '')} title={`${points.n} punten`}>{points.n}</i>}<Icon n="go" w={2.2} /></Link>
      </div>
    </article>
  )
}

/* ---------- komende 7 dagen ---------- */
type PI = { yuki_id: string; supplier: string | null; due_date: string | null; open_amount: number; state: string }
/** Openstaande facturen van leveranciers die je zelf betaalt (geen domiciliëring of kaart). */
export function usePayables() {
  const s = useStamp()
  return useQuery<PI[]>(() => supabase.from('app_purchase_invoices').select('yuki_id,supplier,due_date,open_amount,state').eq('is_open', true).neq('state', 'automatisch').order('due_date', { ascending: true, nullsFirst: false }), [s])
}
type Chip = { key: string; tone: Tone; icon: IconName; text: string; sub?: string; to: string }
export function Week({ events, failed, cards, pay, projects }: { events: Ev[] | null; failed: boolean; cards: AnyCard[]; pay: PI[]; projects: ActiveProject[] }) {
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = day(i), k = iso(d), l: Chip[] = []
    for (const p of projects) {
      if (p.install_start && k >= p.install_start && k <= (p.install_end ?? p.install_start)) l.push({ key: 'i' + p.project_code, tone: 'bestellen', icon: 'hammer', text: 'Plaatsing', sub: p.client_name ?? '', to: `/projecten/${encodeURIComponent(p.project_code)}` })
    }
    for (const e of events ?? []) {
      if (e.show_as === 'free' || k < iso(new Date(e.start)) || k > iso(new Date(new Date(e.end).getTime() - 1))) continue
      const first = k === iso(new Date(e.start)), t = new Date(e.start).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Brussels' })
      l.push({ key: e.id, tone: 'klant', icon: 'cal', text: e.title.replace(/^\d{6}\s*[·:–-]\s*/, ''), sub: first && !(e as { all_day?: boolean }).all_day ? t : '', to: `/agenda?d=${k}&e=${encodeURIComponent(e.id)}` })
    }
    for (const c of cards) {
      // enkel een echte leverdatum, geen "nodig op"
      if (c.kind === 'order' && (c.rub === 'onderweg' || c.rub === 'ophalen') && c.orders.some((o) => o.expected_at === k)) l.push({ key: c.id, tone: c.rub === 'ophalen' ? 'ophalen' : 'mails', icon: c.rub === 'ophalen' ? 'box' : 'truck', text: c.name, to: `/bestellingen?v=${c.rub}` })
      if (c.kind === 'partner' && c.po.pickup_date === k) l.push({ key: c.id, tone: 'ophalen', icon: 'box', text: c.po.partner, to: '/bestellingen?v=' + c.rub })
    }
    for (const b of pay) if (b.due_date === k) l.push({ key: b.yuki_id, tone: 'betalen', icon: 'euro', text: b.supplier ?? 'Factuur', to: '/geld?v=betalen' })
    return { d, k, l }
  }), [events, cards, pay, projects])
  const none = days.every((x) => !x.l.length)
  return (
    <section className="ob-card ob-week">
      <header><h2>Komende 7 dagen</h2><Link to="/agenda">Agenda<Icon n="go" w={2.2} /></Link></header>
      {failed && <p className="ob-note">De agenda kon niet laden.</p>}
      <ol>
        {days.map(({ d, k, l }, i) => (
          <li key={k} className={(i ? '' : 'today') + (l.length ? '' : ' empty')}>
            <div className="ob-day"><small>{i ? d.toLocaleDateString('nl-BE', { weekday: 'short' }).replace('.', '') : 'vandaag'}</small><b>{d.getDate()}</b></div>
            <div className="ob-chips">
              {l.slice(0, l.length > 4 ? 3 : 4).map((c) => <Link key={c.key} to={c.to} className={'ob-chip c-' + c.tone} title={c.text}><Icon n={c.icon} />{c.sub && <small>{c.sub}</small>}<span lang="nl">{c.text}</span></Link>)}
              {l.length > 4 && <Link to={`/agenda?d=${k}`} className="ob-more">+ {l.length - 3}</Link>}
            </div>
          </li>
        ))}
      </ol>
      {none && events && !failed && <p className="ob-note ob-none">Niets gepland</p>}
    </section>
  )
}

/* ---------- geld ---------- */
type Inv = { project_code: string; amount_incl: number; paid_amount: number | null; status: string; state: string }
export function Geld({ pay, payReady }: { pay: PI[]; payReady: boolean }) {
  const s = useStamp()
  const q = useQuery<Inv[]>(() => supabase.from('app_invoices').select('project_code,amount_incl,paid_amount,status,state').neq('status', 'geannuleerd'), [s])
  const inv = q.data ?? []
  const sum = (f: (i: Inv) => boolean, v: (i: Inv) => number = (i) => Number(i.amount_incl)) => inv.filter(f).reduce((t, i) => t + v(i), 0)
  const total = sum(() => true), got = sum(() => true, (i) => (i.status === 'betaald' ? Number(i.amount_incl) : Number(i.paid_amount ?? 0)))
  const rows = [
    { c: 'got', l: 'Ontvangen', v: got },
    { c: 'sent', l: 'Gefactureerd', v: sum((i) => i.state === 'open' || i.state === 'vervallen', (i) => Number(i.amount_incl) - Number(i.paid_amount ?? 0)) },
    { c: 'todo', l: 'Nu te factureren', v: sum((i) => i.state === 'te factureren') },
    { c: 'later', l: 'Later', v: sum((i) => i.state === 'gepland') },
  ].filter((r) => r.v > 0)
  const due = pay.reduce((t, b) => t + Number(b.open_amount), 0), late = pay.some((b) => b.state === 'vervallen')
  return (
    <section className="ob-card ob-geld">
      <header><h2>Geld</h2><Link to="/geld">Alles<Icon n="go" w={2.2} /></Link></header>
      {total > 0 && <Link to="/geld?v=ontvangen" className="ob-in">
        <small>Van klanten, incl. btw</small><b className="ob-big">{fmtEur(total)}</b>
        <span className="ob-bar" aria-hidden="true">{rows.map((r) => <i key={r.c} className={r.c} style={{ flexGrow: r.v }} />)}</span>
        {rows.map((r) => <span key={r.c} className="ob-row"><i className={r.c} /><span>{r.l}</span><b>{fmtEur(r.v)}</b></span>)}
      </Link>}
      {q.data && !total && <p className="ob-note">Nog geen facturen aan klanten</p>}
      {payReady && <Link to="/geld?v=betalen" className={'ob-pay ' + (due ? 'c-betalen' : 'c-ophalen')}><Icon n={due ? 'euro' : 'check'} /><span>{due ? 'Zelf te betalen' : 'Alles betaald'}{late && <small>deels vervallen</small>}</span>{due > 0 && <b>{fmtEur(due)}</b>}</Link>}
      {/* zonder klantfacturen is er plaats voor wie je moet betalen */}
      {!total && pay.length > 0 && [...pay].sort((a, b) => Number(b.open_amount) - Number(a.open_amount)).slice(0, 3).map((b) => <Link key={b.yuki_id} to="/geld?v=betalen" className="ob-row"><span>{b.supplier}</span><b>{fmtEur(b.open_amount)}</b></Link>)}
      {q.error && <p className="ob-note">Facturen konden niet laden.</p>}
    </section>
  )
}

/* ---------- net gebeurd ---------- */
type Event = { id: number; at: string; kind: string; project_code: string | null; title: string }
const KINDS: Record<string, [IconName, Tone]> = {
  bestelling: ['box', 'ophalen'], versie_nieuw: ['pen', 'klant'], fase: ['check', 'bestellen'], aanvraag_nieuw: ['person', 'klant'], afspraak_antwoord: ['cal', 'klant'],
  mail_in: ['mail', 'mails'], offerte: ['doc', 'bestellen'], factuur: ['euro', 'betalen'], opdracht: ['cal', 'klant'], vragenlijst: ['clip', 'klant'], oplevering: ['star', 'ophalen'], werkpunt: ['hammer', 'taken'],
}
/** Kort en één keer per onderwerp: van een bestelling telt enkel de laatste stand. */
function short(e: Event): { key: string; text: string; sub?: string; icon: IconName; tone: Tone; to: string } | null {
  const [icon, tone] = KINDS[e.kind], pr = e.project_code ? `/projecten/${encodeURIComponent(e.project_code)}` : null
  if (e.kind === 'bestelling') {
    const m = /^Bestelling (.+): ([^:]+)$/.exec(e.title)
    if (!m) return null
    const name = m[1].replace(/\s*\(.*\)$/, ''), st = m[2].trim()
    return { key: 'b' + name.toLowerCase(), text: name, sub: st, icon: st === 'geleverd' ? 'box' : 'truck', tone: st === 'geleverd' ? 'ophalen' : 'mails', to: '/bestellingen?v=' + (st === 'geleverd' ? 'binnen' : 'onderweg') }
  }
  const text = e.kind === 'versie_nieuw' ? e.title.replace(/^Nieuwe ontwerpversie (\S+).*/, 'Nieuwe tekening $1') : e.kind === 'fase' ? e.title.replace(/^Fase: .*→ /, 'Nu in ') : e.title
  return { key: e.kind + (e.kind === 'mail_in' ? e.title : e.project_code ?? e.title), text, icon, tone, to: e.kind === 'mail_in' ? '/inbox' : pr ?? '/overzicht' }
}
const when = (at: string) => {
  const d = new Date(at), k = iso(d)
  return k === iso(new Date()) ? d.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Brussels' }) : k === iso(day(-1)) ? 'gisteren' : dmy(k).slice(0, 5)
}
export function Recent() {
  const s = useStamp()
  const q = useQuery<Event[]>(() => supabase.from('events').select('id,at,kind,project_code,title').in('kind', Object.keys(KINDS)).order('at', { ascending: false }).limit(40), [s])
  const seen = new Set<string>()
  const l = (q.data ?? []).flatMap((e) => { const x = KINDS[e.kind] ? short(e) : null; if (!x || seen.has(x.key)) return []; seen.add(x.key); return [{ ...x, id: e.id, at: e.at }] }).slice(0, 4)
  if (!l.length) return null
  return (
    <section className="ob-card ob-recent">
      <header><h2>Net gebeurd</h2></header>
      <ul>{l.map((x) => <li key={x.id}><Link to={x.to}><span className={'ob-ico c-' + x.tone}><Icon n={x.icon} /></span><span><b title={x.text}>{x.text}</b><small>{[x.sub, when(x.at)].filter(Boolean).join(' · ')}</small></span></Link></li>)}</ul>
    </section>
  )
}
