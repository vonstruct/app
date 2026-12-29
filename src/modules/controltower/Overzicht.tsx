import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { HoursQuickAdd } from '../../core/Hours'
import { invokeAgenda, supabase } from '../../core/supabase'
import { useQuery } from '../../core/useQuery'
import { useToday } from '../../core/today'
import { ErrorBox, Loading } from '../../core/ui'
import { gatesOf, usePhases, type Phase } from '../../core/projects'
import { openPoints, useActiveProjects, type ActiveProject } from '../../core/activeProjects'
import { actionFor, cleanTitle, dueText, InlineProposal, isoToday, keyOf, type Flag } from './ControlTower'

/**
 * Overzicht (29/12/2026, vervangt Vandaag met de tegels; keuze van Olivier: "ik mis structuur en overzicht", "te veel tekst").
 *  1. Bord: elk lopend project in zijn 6 fases. Goud = jij bent aan zet (met aantal), wit = wacht op iets anders (de volgende stap).
 *  2. Nu te doen: één korte lijst. Gelijksoortige punten staan samen op één regel; openklappen toont ze, en daar los je ze op.
 *  3. Deze week: afspraken en opdrachten.
 * Bron: core/today.ts (app_today), core/activeProjects.ts, project_phases, tasks (taken buiten de app), ct_snooze.
 */

/* ---------- 1. bord ---------- */
/** fase → tabblad van de projectpagina */
const TAB: Record<string, string> = { lead: 'aanvraag', design: 'ontwerp', quote: 'offerte', signed: 'voorbereiding', production: 'productie', installation: 'plaatsing' }
const dm = (d: Date) => d.toLocaleDateString('nl-BE', { day: '2-digit', month: '2-digit' }).slice(0, 5)
const hm = (d: Date) => d.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })
/** "vandaag 14:00", "wo 11:00", verder dan een week "14/01 11:00" */
const when = (d: Date, allDay = false) => {
  const day = new Date(d); day.setHours(0, 0, 0, 0)
  const now = new Date(); now.setHours(0, 0, 0, 0)
  const n = Math.round((day.getTime() - now.getTime()) / 864e5)
  const w = n === 0 ? 'vandaag' : n === 1 ? 'morgen' : n > 1 && n < 7 ? d.toLocaleDateString('nl-BE', { weekday: 'short' }) : dm(d)
  return allDay ? w : `${w} ${hm(d)}`
}
const installText = (p: ActiveProject) => {
  if (p.install_start) return new Date(p.install_start + 'T12:00').toLocaleDateString('nl-BE', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const w = p.target_install_week?.match(/W(\d{1,2})$/)
  return w ? `week ${Number(w[1])}` : ''
}
type Now = { mine: boolean; text: string }
/** Wat er in het vak van de huidige fase staat. */
const nowOf = (p: ActiveProject, n: number): Now => {
  if (n > 0) return { mine: true, text: `${n} te doen` }
  if (p.stage === 'lead' && p.intro_at && new Date(p.intro_at) > new Date()) return { mine: false, text: when(new Date(p.intro_at)) }
  return { mine: false, text: p.progress?.next_item ?? 'loopt' }
}
const Check = () => <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="klaar"><path d="M3.5 9.5l3.6 3.6 7.4-8" /></svg>

function Board({ projects, gates, items }: { projects: ActiveProject[]; gates: Phase[]; items: Flag[] | undefined }) {
  const rows = projects.map((p) => {
    const href = `/projecten/${encodeURIComponent(p.project_code)}`
    const cur = p.stage_sort ?? p.phase_sort ?? 0
    return { p, href, cur, now: nowOf(p, openPoints(items, p.project_code)), stage: gates.find((g) => g.sort === cur)?.label ?? p.stage_label ?? '' }
  })
  return (
    <>
      <div className="oz-board">
        <table className="oz-m">
          <thead><tr><th scope="col">Project</th>{gates.map((g) => <th key={g.phase} scope="col" className="c">{g.label}</th>)}<th scope="col" className="r">Plaatsdatum</th></tr></thead>
          <tbody>
            {rows.map(({ p, href, cur, now }) => (
              <tr key={p.project_id}>
                <th scope="row"><Link to={href}>{p.client_name ?? p.title ?? p.project_code}</Link><span>{p.client_name ? p.title ?? p.project_code : p.project_code}</span></th>
                {gates.map((g) => {
                  const to = `${href}?tab=${TAB[g.phase] ?? 'overzicht'}`
                  return (
                    <td key={g.phase}>
                      {g.sort < cur ? <Link to={to} className="oz-c done" aria-label={`${g.label}: klaar`}><Check /></Link>
                        : g.sort === cur ? <Link to={to} className={'oz-c ' + (now.mine ? 'mine' : 'wait')} title={now.text}><span>{now.text}</span></Link>
                        : <span className="oz-c" aria-label={`${g.label}: later`} />}
                    </td>
                  )
                })}
                <td className="r">{installText(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="oz-cards">
        {rows.map(({ p, href, cur, now, stage }) => (
          <Link key={p.project_id} to={href} className="oz-card">
            <span className="oz-card-top"><b>{p.client_name ?? p.title ?? p.project_code}</b><span className={now.mine ? 'mine' : ''}>{stage}: {now.text}</span></span>
            <span className="oz-seg" aria-hidden="true">{gates.map((g) => <i key={g.phase} className={g.sort < cur ? 'done' : g.sort === cur ? (now.mine ? 'mine' : 'wait') : ''} />)}</span>
          </Link>
        ))}
      </div>
    </>
  )
}

/* ---------- 2. nu te doen ---------- */
type Group = { key: string; who: string; what: string; items: Flag[]; prio: number; due: string | null }
const WHO: Record<string, string> = { klanten: 'Klant', bestellingen: 'Bestelling', facturen: 'Factuur', planning: 'Agenda', kwaliteit: 'Controle', systeem: 'Systeem' }
const orderType = (f: Flag) => (f.title.startsWith('Ophalen') ? 'ophalen' : f.title.startsWith('Geleverd?') ? 'geleverd' : f.title.startsWith('Komt te laat') ? 'laat' : f.kind === 'levertijd' ? 'levertijd' : 'bestellen')
const ORDER_TEXT: Record<string, string> = { ophalen: 'op te halen', geleverd: 'leveringen: geleverd?', laat: 'leveringen komen te laat', levertijd: 'levertijden invullen', bestellen: 'te bestellen' }
/** Welke punten samen op één regel mogen: [sleutel, vanaf hoeveel, wie, tekst]. Nieuwe soort die vaak voorkomt = één regel. */
const bundle = (f: Flag): [string, number, string, (n: number) => string] => {
  if (f.category === 'systeem') return ['systeem', 1, 'Systeem', (n) => `${n} na te kijken`]
  switch (f.kind) {
    case 'von_voorstel': return ['von', 1, 'VON', (n) => (n === 1 ? '1 voorstel' : `${n} voorstellen`)]
    case 'mail_antwoord': return ['mail', 3, 'Mails', (n) => `${n} te beantwoorden`]
    case 'taak': case 'taak_buiten': return ['taken', 3, 'Taken', (n) => `${n} open`]
    case 'aankoopfactuur': return ['betalen', 2, 'Facturen', (n) => `${n} te betalen`]
    case 'controle': return ['controle', 2, 'Controle', (n) => `${n} na te kijken`]
    case 'bestelling': case 'levertijd': { const t = orderType(f); return [`order:${t}:${f.project_code}`, 2, f.client_name ?? f.project_code ?? 'Bestelling', (n) => `${n} ${ORDER_TEXT[t]}`] }
    default: return [`${f.kind}:${f.project_code ?? ''}`, 3, f.client_name ?? f.project_code ?? WHO[f.category] ?? '', (n) => `${n} × ${(f.kind_label || 'na te kijken').toLowerCase()}`]
  }
}
/** Korte tekst van één punt; bij lange taken het deel vóór ":" (de rest staat bij openklappen). */
const shortOf = (f: Flag) => {
  const t = f.kind === 'von_voorstel' ? f.proposal_title ?? cleanTitle(f) : cleanTitle(f)
  const i = t.indexOf(': ')
  return (f.kind === 'taak' || f.kind === 'taak_buiten') && i >= 14 ? t.slice(0, i) : t
}
const whoOf = (f: Flag) => f.client_name ?? f.project_code ?? (f.kind === 'mail_antwoord' ? 'Mail' : f.kind.startsWith('taak') ? 'Taak' : WHO[f.category] ?? '')
const whyOf = (f: Flag) => (f.kind === 'von_voorstel' ? f.reason ?? f.proposal_summary ?? f.detail : f.detail ?? f.due_reason) ?? ''
const minDue = (a: string | null, b: string | null) => (!a ? b : !b ? a : a < b ? a : b)

export function groupFlags(items: Flag[]): Group[] {
  const by = new Map<string, Flag[]>()
  for (const f of items) { const k = bundle(f)[0]; by.set(k, [...(by.get(k) ?? []), f]) }
  const out: Group[] = []
  for (const [key, list] of by) {
    const [, from, who, text] = bundle(list[0])
    if (list.length >= from) out.push({ key, who, what: text(list.length), items: list, prio: Math.min(...list.map((f) => f.prio)), due: list.reduce<string | null>((d, f) => minDue(d, f.due_date), null) })
    else for (const f of list) out.push({ key: keyOf(f), who: whoOf(f), what: shortOf(f), items: [f], prio: f.prio, due: f.due_date })
  }
  // eerst wat vandaag moet, dan op datum; systemen altijd onderaan
  return out.sort((a, b) => Number(a.key === 'systeem') - Number(b.key === 'systeem') || a.prio - b.prio || (a.due ?? '9').localeCompare(b.due ?? '9'))
}

const LABEL: Record<string, string> = { mail_antwoord: 'Antwoorden', levertijd: 'Invullen', prijzen: 'Invullen', datums: 'Invullen', gegevens: 'Invullen', klant_email: 'Invullen', uren: 'Invullen', partner_email: 'Invullen' }
const labelFor = (f: Flag) => { const l = LABEL[f.kind] ?? actionFor(f).label; return l.length <= 12 ? l : 'Openen' }
const ext = (to: string) => to.startsWith('http')
const Go = ({ f, className, children }: { f: Flag; className: string; children: React.ReactNode }) => {
  const to = actionFor(f).to
  return ext(to) ? <a href={to} target="_blank" rel="noreferrer" className={className}>{children}</a> : <Link to={to} className={className}>{children}</Link>
}

const Due = ({ d, prio }: { d: string | null; prio: number }) => {
  const x = dueText(d)
  if (x) return <span className={'oz-due ' + x.cls}>{x.text.startsWith('te laat') ? 'te laat' : x.text.replace(/^tegen /, '')}</span>
  return prio === 1 ? <span className="oz-due bad">nu</span> : null
}

/** Korte melding onderaan met "Ongedaan maken". */
function useUndo() {
  const [t, setT] = useState<{ text: string; undo?: () => void } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback((text: string, undo?: () => void) => {
    setT({ text, undo }); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setT(null), 6000)
  }, [])
  const el = t && <div className="vd-toast" role="status"><span>{t.text}</span>{t.undo && <button onClick={() => { t.undo!(); setT(null) }}>Ongedaan maken</button>}</div>
  return { show, el }
}

type OpenTask = { id: string; text: string; project_code: string | null; due_date: string | null }
const MAX = 8

function Todo({ projects }: { projects: ActiveProject[] | null }) {
  const today = useToday<Flag>()
  const tasks = useQuery<OpenTask[]>(() => supabase.from('tasks').select('id,text,project_code,due_date').is('done_at', null).eq('kind', 'buiten')
    .order('due_date', { ascending: true, nullsFirst: false }).limit(50), [])
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [params] = useSearchParams()
  const [open, setOpen] = useState<string | null>(params.get('v'))
  const [sub, setSub] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const undo = useUndo()
  const add = (k: string) => setHidden((s) => new Set(s).add(k))
  const back = (k: string) => setHidden((s) => { const n = new Set(s); n.delete(k); return n })
  useEffect(() => {
    supabase.from('ct_snooze').select('key').gt('until', new Date().toISOString()).then(({ data }) => setHidden((s) => new Set([...s, ...(data ?? []).map((r: { key: string }) => r.key)])))
  }, [])
  const isToday = isoToday()

  const { groups, info } = useMemo(() => {
    const name = new Map((projects ?? []).map((p) => [p.project_code, p.client_name]))
    const own = (tasks.data ?? []).map((t) => ({
      prio: t.due_date && t.due_date <= isToday ? 1 : 2, kind: 'taak_buiten', category: 'planning', ref: t.id, title: t.text, project_code: t.project_code, due_date: t.due_date, link: '/taken',
      client_name: t.project_code ? name.get(t.project_code) ?? null : null, detail: null, due_reason: null,
    }) as unknown as Flag)
    const list = [...(today.data?.items ?? []), ...own].filter((f) => !hidden.has(keyOf(f)))
    return { groups: groupFlags(list.filter((f) => f.prio < 3)), info: groupFlags(list.filter((f) => f.prio === 3)) }
  }, [today.data, tasks.data, hidden, projects, isToday])

  /** bewaren, meteen verbergen en "Ongedaan maken" aanbieden; mislukt het, dan blijft het punt staan */
  const act = async (f: Flag, text: string, run: () => PromiseLike<{ error: { message: string } | null }>, revert: () => PromiseLike<unknown>) => {
    const k = keyOf(f)
    const { error } = await run()
    if (error) { undo.show('Niet bewaard: ' + error.message); return }
    add(k)
    undo.show(text, async () => { await revert(); back(k) })
  }
  const later = (f: Flag) => {
    const until = new Date(); until.setDate(until.getDate() + 1); until.setHours(6, 0, 0, 0)
    return act(f, 'Verborgen tot morgen', () => supabase.from('ct_snooze').upsert({ key: keyOf(f), until: until.toISOString() }), () => supabase.from('ct_snooze').delete().eq('key', keyOf(f)))
  }
  const done = (f: Flag) => (f.kind === 'mail_antwoord'
    ? act(f, 'Geen antwoord nodig', () => supabase.from('mail_messages').update({ dismissed_at: new Date().toISOString() }).eq('id', f.ref!), () => supabase.from('mail_messages').update({ dismissed_at: null }).eq('id', f.ref!))
    : act(f, 'Afgevinkt', () => supabase.from('tasks').update({ done_at: new Date().toISOString() }).eq('id', f.ref!), () => supabase.from('tasks').update({ done_at: null }).eq('id', f.ref!)))
  const delivered = async (f: Flag, text: string) => {
    const { data: b } = await supabase.from('orders').select('status,delivered_at').eq('id', f.ref!).single()
    return act(f, text, () => supabase.from('orders').update({ status: 'geleverd', delivered_at: isToday }).eq('id', f.ref!),
      () => supabase.from('orders').update({ status: b?.status ?? 'bevestigd', delivered_at: b?.delivered_at ?? null }).eq('id', f.ref!))
  }

  /** De ene knop van een punt: de actie zelf als dat kan, anders naar de plek waar je het oplost. */
  const main = (f: Flag, isOpen: boolean, toggle: () => void) => {
    if (f.kind === 'von_voorstel' && f.ref) return <button className="oz-btn" onClick={toggle} aria-expanded={isOpen}>{isOpen ? 'Sluiten' : 'Bekijken'}</button>
    if (f.kind === 'taak_buiten') return <button className="oz-btn" onClick={() => done(f)}>Klaar</button>
    if (f.kind === 'bestelling' && f.ref && f.title.startsWith('Geleverd?')) return <button className="oz-btn" onClick={() => delivered(f, 'Aangeduid als geleverd')}>Geleverd</button>
    if (f.kind === 'bestelling' && f.ref && f.title.startsWith('Ophalen')) return <button className="oz-btn" onClick={() => delivered(f, 'Aangeduid als opgehaald')}>Opgehaald</button>
    return <Go f={f} className="oz-btn">{labelFor(f)}</Go>
  }
  /** Opengeklapt: de volledige tekst en wat je er nog mee kan doen. */
  const detail = (f: Flag) => (f.kind === 'von_voorstel' && f.ref
    ? <InlineProposal id={f.ref} onDone={() => { add(keyOf(f)); setSub(null); undo.show('Voorstel afgehandeld') }} />
    : (
      <div className="oz-detail">
        {(shortOf(f) !== cleanTitle(f) || cleanTitle(f).length > 60) && <p>{cleanTitle(f)}</p>}
        {whyOf(f) && <p className="muted">{whyOf(f)}</p>}
        <div className="oz-more">
          {['mail_antwoord', 'taak'].includes(f.kind) && f.ref && <button onClick={() => done(f)}>{f.kind === 'taak' ? 'Klaar' : 'Geen antwoord nodig'}</button>}
          {(f.kind === 'taak_buiten' || f.kind === 'bestelling') && <Go f={f} className="">Openen</Go>}
          <button onClick={() => later(f)}>Morgen weer</button>
        </div>
      </div>
    ))
  /** Eén punt. Functies (geen losse componenten): zo blijft een open voorstel staan als de lijst ververst. */
  const row = (f: Flag, key: string, id: string, who: string, isOpen: boolean, toggle: () => void) => (
    <li key={key} className={isOpen ? 'open' : ''}>
      <div className="oz-row">
        <button className="oz-text" onClick={toggle} aria-expanded={isOpen} aria-controls={id}><span className="oz-who">{who}</span><span className="oz-what">{shortOf(f)}</span><Due d={f.due_date} prio={f.prio} /></button>
        {main(f, isOpen, toggle)}
      </div>
      {isOpen && <div id={id}>{detail(f)}</div>}
    </li>
  )
  const renderGroup = (g: Group) => {
    const isOpen = open === g.key, toggle = () => { setSub(null); setOpen(isOpen ? null : g.key) }
    const id = 'oz-' + g.key.replace(/[^\w]+/g, '-')
    const bundled = g.items.length > 1 || g.key === 'von' || g.key === 'systeem'
    if (!bundled) return row(g.items[0], g.key, id, g.who, isOpen, toggle)
    return (
      <li key={g.key} className={isOpen ? 'open' : ''}>
        <div className="oz-row">
          <button className="oz-text" onClick={toggle} aria-expanded={isOpen} aria-controls={id}><span className="oz-who">{g.who}</span><span className="oz-what">{g.what}</span><Due d={g.due} prio={g.prio} /></button>
          <button className="oz-btn" onClick={toggle}>{isOpen ? 'Sluiten' : 'Bekijken'}</button>
        </div>
        {isOpen && (
          <ul className="oz-sub" id={id}>
            {[...g.items].sort((a, b) => a.prio - b.prio).map((f) => { const k = keyOf(f); return row(f, k, id + '-' + k.replace(/[^\w]+/g, '-'), whoOf(f), sub === k, () => setSub(sub === k ? null : k)) })}
          </ul>
        )}
      </li>
    )
  }

  const shown = all ? [...groups, ...info] : groups.slice(0, MAX)
  const rest = groups.length + info.length - shown.length
  return (
    <section className="oz-todo" aria-label="Nu te doen">
      <h2>Nu te doen</h2>
      {!today.data ? (today.error
        ? <div className="oz-fail" role="alert"><b>De lijst kon niet laden</b><p className="muted">Je punten zijn er nog, ze konden enkel niet getoond worden.</p><button className="oz-btn" onClick={() => { today.reload(); tasks.reload() }}>Opnieuw</button></div>
        : <Loading />) : (
        <>
          {today.error && <p className="muted small" role="status">Vernieuwen lukte niet; dit is de lijst van {hm(new Date(today.data.updated_at))}. <button className="link" onClick={today.reload}>Opnieuw</button></p>}
          {tasks.error && <p className="muted small" role="status">Je eigen taken konden niet laden. <button className="link" onClick={tasks.reload}>Opnieuw</button></p>}
          {shown.length === 0 ? <p className="oz-empty">Niets te doen.</p> : <ul className="oz-list">{shown.map(renderGroup)}</ul>}
          {(rest > 0 || all) && <button className="oz-all" onClick={() => setAll(!all)}>{all ? 'Minder tonen' : `Nog ${rest} tonen`}</button>}
        </>
      )}
      {undo.el}
    </section>
  )
}

/* ---------- 3. deze week ---------- */
type Ev = { id: string; at: Date; allDay: boolean; title: string; sub: string; to: string; ask: boolean }
function Week() {
  const [items, setItems] = useState<Ev[] | null>(null)
  const [warn, setWarn] = useState(false)
  useEffect(() => {
    const from = new Date(); from.setHours(0, 0, 0, 0)
    const to = new Date(from.getTime() + 7 * 864e5), now = new Date()
    Promise.all([
      invokeAgenda({ body: { action: 'list', from: from.toISOString(), to: to.toISOString() } }),
      supabase.from('jobs').select('id,title,start_at,end_at,slot,status,outlook_event_id,for_me,subcontractors(name),partners(name)').neq('status', 'geannuleerd').lt('start_at', to.toISOString()).gt('end_at', now.toISOString()),
    ]).then(([ag, jb]) => {
      type J = { id: string; title: string; start_at: string; end_at: string; slot: string | null; status: string; outlook_event_id: string | null; for_me: boolean; subcontractors: { name: string } | null; partners: { name: string } | null }
      type E = { id: string; title: string; start: string; end: string; all_day: boolean; outlook_id?: string; location?: string | null; customer?: { name?: string } | null }
      const jobs = (jb.data ?? []) as unknown as J[], events = (ag.data as { events?: E[] } | null)?.events
      const mirror = new Set(jobs.map((j) => j.outlook_event_id).filter(Boolean))
      setWarn(!!ag.error || !events || !!jb.error)
      // loopt het al, dan staat het bij vandaag
      const at = (iso: string) => { const d = new Date(iso); return d < from ? from : d }
      setItems([
        ...(events ?? []).filter((e) => !(e.outlook_id && mirror.has(e.outlook_id)) && new Date(e.end) > now && new Date(e.start) < to)
          .map((e) => ({ id: e.id, at: at(e.start), allDay: e.all_day || new Date(e.start) < from, title: e.title, sub: e.location ?? e.customer?.name ?? '', to: `/agenda?d=${e.start.slice(0, 10)}&e=${encodeURIComponent(e.id)}`, ask: false })),
        ...jobs.map((j) => ({ id: 'j' + j.id, at: at(j.start_at), allDay: j.slot === 'dag' || new Date(j.start_at) < from, title: j.title, sub: j.for_me ? '' : j.subcontractors?.name ?? j.partners?.name ?? '', to: `/opdrachten?focus=${j.id}`, ask: j.status === 'gepland' && !j.for_me })),
      ].sort((a, b) => a.at.getTime() - b.at.getTime()))
    }, () => { setWarn(true); setItems([]) })
  }, [])
  return (
    <section className="oz-week" aria-label="Deze week">
      <h2>Deze week</h2>
      {items === null ? <Loading /> : (
        <div className="oz-evs">
          {warn && <p className="oz-empty">De agenda kon niet volledig laden.</p>}
          {!warn && items.length === 0 && <p className="oz-empty">Niets gepland.</p>}
          {items.slice(0, 7).map((e) => (
            <Link key={e.id} to={e.to} className="oz-ev"><span className="oz-when">{when(e.at, e.allDay)}</span><span><b>{e.title}</b>{(e.sub || e.ask) && <span className="oz-evsub">{e.sub && <span>{e.sub}</span>}{e.ask && <em>nog niet bevestigd</em>}</span>}</span></Link>
          ))}
          <Link to="/agenda" className="oz-ev-all">{items.length > 7 ? `Agenda, nog ${items.length - 7}` : 'Agenda'}</Link>
        </div>
      )}
    </section>
  )
}

export function Overzicht() {
  const projects = useActiveProjects()
  const phases = usePhases()
  const today = useToday<Flag>()
  const [params, setParams] = useSearchParams()
  const [hours, setHours] = useState<{ job: string | null } | null>(null)
  useEffect(() => { const j = params.get('uren'); if (j) { setHours({ job: j }); setParams((p) => { p.delete('uren'); return p }, { replace: true }) } }, [params, setParams])
  const gates = gatesOf(phases.data ?? [])
  return (
    <section className="oz">
      <h1>Overzicht</h1>
      {hours && <HoursQuickAdd jobId={hours.job} onClose={() => setHours(null)} onSaved={() => today.reload()} />}
      {projects.data && phases.data ? (projects.data.length ? <Board projects={projects.data} gates={gates} items={today.data?.items} /> : <p className="oz-empty">Geen lopende projecten.</p>)
        : projects.error || phases.error ? <ErrorBox error={projects.error ?? phases.error} /> : <Loading />}
      <div className="oz-grid"><Todo projects={projects.data} /><Week /></div>
    </section>
  )
}
