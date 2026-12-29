import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { HoursQuickAdd } from '../../core/Hours'
import { Icon } from '../../core/icons'
import { ProjectThumb } from '../../core/ProjectThumb'
import { invokeAgenda, supabase } from '../../core/supabase'
import { useQuery } from '../../core/useQuery'
import { useToday } from '../../core/today'
import { ErrorBox, Loading } from '../../core/ui'
import { gatesOf, usePhases } from '../../core/projects'
import { useActiveProjects } from '../../core/activeProjects'
import { actionFor, cleanTitle, InlineProposal, isoToday, keyOf, type Flag } from './ControlTower'
import { CATS, toCards, type Card, type CatKey, type Entry } from './cards'

/**
 * Overzicht (29/12/2026, visueel ontwerp gekozen door Olivier: "ik ben visueel ingesteld", "structuur en overzicht", weinig tekst).
 *  1. Klanten: kleine kaart met beeld, fase en zes balkjes. Aantikken = enkel die klant; het pijltje opent het project.
 *  2. Tegels per onderwerp met een teller (rood = te laat of vandaag).
 *  3. De kaarten van de gekozen tegel: groot = van wie, klein = wat, datum, één knop. Kaart aantikken = alles lezen en de andere knoppen.
 * Welke tegel en welke tekst: cards.ts. Bron: core/today.ts (app_today), tasks (buiten de app), pickups (uit de mails), agenda (vandaag en morgen).
 */
const dm = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7)
const tomorrow = () => new Date(Date.now() + 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' })
const dateText = (d: string) => (d === isoToday() ? 'vandaag' : d === tomorrow() ? 'morgen' : dm(d))
const LABEL: Record<string, string> = { mail_antwoord: 'Antwoorden', levertijd: 'Invullen', prijzen: 'Invullen', datums: 'Invullen', gegevens: 'Invullen', klant_email: 'Invullen', uren: 'Invullen', partner_email: 'Invullen', leverancier: 'Bijwerken', aankoopfactuur: 'Bekijken' }
const labelFor = (f: Flag) => { const l = LABEL[f.kind] ?? actionFor(f).label; return l.length <= 12 ? l : 'Openen' }
const Go = ({ f, className, children }: { f: Flag; className?: string; children: React.ReactNode }) => {
  const to = actionFor(f).to
  return to.startsWith('http') ? <a href={to} target="_blank" rel="noreferrer" className={className}>{children}</a> : <Link to={to} className={className}>{children}</Link>
}

/** Korte melding onderaan met "Ongedaan maken". */
function useUndo() {
  const [t, setT] = useState<{ text: string; undo?: () => void } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback((text: string, undo?: () => void) => {
    setT({ text, undo }); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setT(null), 8000)
  }, [])
  const el = t && <div className="vd-toast" role="status"><span>{t.text}</span>{t.undo && <button onClick={() => { t.undo!(); setT(null) }}>Ongedaan maken</button>}</div>
  return { show, el }
}

/** Per project de laatste render, anders de laatste foto. */
function useImages(codes: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const k = codes.join(',')
  useEffect(() => {
    if (!k) return
    let on = true
    ;(async () => {
      const { data } = await supabase.from('project_documents').select('project_code,kind,path').in('project_code', k.split(',')).in('kind', ['Render', 'Foto']).eq('archived', false).like('mime', 'image/%').order('kind', { ascending: false }).order('created_at', { ascending: false }).limit(200)
      const first = new Map<string, string>()
      for (const d of (data ?? []) as { project_code: string; path: string }[]) if (!first.has(d.project_code)) first.set(d.project_code, d.path)
      if (!first.size) return
      const { data: s } = await supabase.storage.from('project-uploads').createSignedUrls([...first.values()], 3600)
      const by = new Map((s ?? []).map((x) => [x.path, x.signedUrl]))
      if (on) setUrls(Object.fromEntries([...first].flatMap(([c, p]) => (by.get(p) ? [[c, by.get(p)!]] : []))))
    })().catch(() => undefined)
    return () => { on = false }
  }, [k])
  return urls
}

type Visit = { id: string; name: string; what: string; time: string; day: string; to: string }
/** Klantafspraken van vandaag en morgen (de rest staat in Agenda). */
function useVisits() {
  const [visits, setVisits] = useState<Visit[]>([])
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const from = new Date(); from.setHours(0, 0, 0, 0)
    const to = new Date(from.getTime() + 2 * 864e5)
    invokeAgenda({ body: { action: 'list', from: from.toISOString(), to: to.toISOString() } }).then(({ data, error }) => {
      type E = { id: string; title: string; start: string; end: string; all_day: boolean; customer?: { name?: string } | null }
      const ev = (data as { events?: E[] } | null)?.events
      if (error || !ev) { setFailed(true); return }
      setVisits(ev.filter((e) => e.customer?.name && new Date(e.end) > new Date() && new Date(e.start) < to).map((e) => {
        const s = new Date(e.start)
        return { id: e.id, name: e.customer!.name!, what: e.title, time: e.all_day ? '' : s.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }), day: s.toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' }), to: `/agenda?d=${e.start.slice(0, 10)}&e=${encodeURIComponent(e.id)}` }
      }))
    }, () => setFailed(true))
  }, [])
  return { visits, failed }
}

type OpenTask = { id: string; text: string; project_code: string | null; due_date: string | null; category: string | null }

export function Overzicht() {
  const projects = useActiveProjects()
  const phases = usePhases()
  const today = useToday<Flag>()
  const tasks = useQuery<OpenTask[]>(() => supabase.from('tasks').select('id,text,project_code,due_date,category').is('done_at', null).eq('kind', 'buiten').limit(100), [])
  const { visits, failed } = useVisits()
  const [params, setParams] = useSearchParams()
  const [hours, setHours] = useState<{ job: string | null } | null>(null)
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [proj, setProj] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [sub, setSub] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const undo = useUndo()
  const images = useImages((projects.data ?? []).map((p) => p.project_code))
  const isToday = isoToday()

  useEffect(() => { const j = params.get('uren'); if (j) { setHours({ job: j }); setParams((p) => { p.delete('uren'); return p }, { replace: true }) } }, [params, setParams])
  useEffect(() => {
    supabase.from('ct_snooze').select('key').gt('until', new Date().toISOString()).then(({ data }) => setHidden((s) => new Set([...s, ...(data ?? []).map((r: { key: string }) => r.key)])))
  }, [])
  const hide = (ks: string[]) => setHidden((s) => new Set([...s, ...ks]))
  const back = (k: string) => setHidden((s) => { const n = new Set(s); n.delete(k); return n })

  const flags = useMemo(() => {
    const name = new Map((projects.data ?? []).map((p) => [p.project_code, p.client_name]))
    const own = (tasks.data ?? []).map((t) => ({
      prio: t.due_date && t.due_date <= isToday ? 1 : 2, kind: 'taak_buiten', category: t.category ?? '', ref: t.id, title: t.text, project_code: t.project_code, due_date: t.due_date, link: '/taken',
      client_name: t.project_code ? name.get(t.project_code) ?? null : null, detail: null, due_reason: null,
    }) as unknown as Flag)
    return [...(today.data?.items ?? []), ...own].filter((f) => !hidden.has(keyOf(f)))
  }, [today.data, tasks.data, hidden, projects.data, isToday])
  const client = (projects.data ?? []).find((p) => p.project_code === proj)?.client_name ?? null
  const cards = useMemo(() => toCards(proj ? flags.filter((f) => f.project_code === proj) : flags), [flags, proj])
  const seen = proj ? visits.filter((v) => client && v.name.toLowerCase() === client.toLowerCase()) : visits

  const count = (k: CatKey) => cards.filter((c) => c.cat === k).length + (k === 'klant' ? seen.length : 0)
  const late = (k: CatKey) => cards.some((c) => c.cat === k && c.late)
  const tiles = CATS.filter((c) => c.key !== 'taken' || cards.some((x) => x.cat === 'taken'))
  const asked = params.get('v') as CatKey | null
  // eerst wat dringend is, anders de eerste tegel waar iets in zit
  const cat = tiles.find((c) => c.key === asked)?.key ?? tiles.find((c) => late(c.key))?.key ?? tiles.find((c) => count(c.key))?.key ?? 'klant'
  const pick = (k: CatKey) => { setOpen(null); setSub(null); setParams((p) => { p.set('v', k); return p }, { replace: true }) }
  const tile = CATS.find((c) => c.key === cat)!

  /** bewaren, meteen verbergen en "Ongedaan maken" aanbieden; mislukt het, dan blijft het punt staan */
  const act = async (f: Flag, text: string, run: () => PromiseLike<{ error: { message: string } | null }>, revert: () => PromiseLike<unknown>) => {
    const k = keyOf(f)
    const { error } = await run()
    if (error) { undo.show('Niet bewaard: ' + error.message); return }
    hide([k])
    undo.show(text, async () => { await revert(); back(k) })
  }
  const later = (f: Flag) => {
    const until = new Date(); until.setDate(until.getDate() + 1); until.setHours(6, 0, 0, 0)
    return act(f, 'Verborgen tot morgen', () => supabase.from('ct_snooze').upsert({ key: keyOf(f), until: until.toISOString() }), () => supabase.from('ct_snooze').delete().eq('key', keyOf(f)))
  }
  const now = () => new Date().toISOString()
  const done = (f: Flag) => (f.kind === 'mail_antwoord'
    ? act(f, 'Geen antwoord nodig', () => supabase.from('mail_messages').update({ dismissed_at: now() }).eq('id', f.ref!), () => supabase.from('mail_messages').update({ dismissed_at: null }).eq('id', f.ref!))
    : act(f, 'Afgevinkt', () => supabase.from('tasks').update({ done_at: now() }).eq('id', f.ref!), () => supabase.from('tasks').update({ done_at: null }).eq('id', f.ref!)))
  const collected = (f: Flag) => act(f, `Opgehaald: ${f.title}`, () => supabase.from('pickups').update({ done_at: now(), done_by: 'Olivier' }).eq('id', f.ref!), () => supabase.from('pickups').update({ done_at: null, done_by: null }).eq('id', f.ref!))
  const delivered = async (f: Flag, text: string) => {
    const { data: b, error } = await supabase.from('orders').select('status,delivered_at').eq('id', f.ref!).single()
    if (error) { undo.show('Niet bewaard: ' + error.message); return }
    return act(f, text, () => supabase.from('orders').update({ status: 'geleverd', delivered_at: isToday }).eq('id', f.ref!),
      () => supabase.from('orders').update({ status: b.status, delivered_at: b.delivered_at }).eq('id', f.ref!))
  }
  /** Alle voorstellen "geen project" (algemene kosten) in één keer; wat mislukt blijft staan. */
  const approveAll = async (c: Card) => {
    setBusy(true)
    const ok: string[] = []
    for (const { f } of c.items) {
      const { data, error } = await supabase.functions.invoke('von-action', { body: { action: 'approve', id: f.ref } })
      if (!error && !(data as { error?: string; ok?: boolean } | null)?.error && (data as { ok?: boolean } | null)?.ok !== false) ok.push(keyOf(f))
    }
    setBusy(false); hide(ok)
    undo.show(ok.length === c.items.length ? `${ok.length} documenten zijn algemene kosten` : `${ok.length} van ${c.items.length} gelukt`)
  }

  const Btn = 'ozv-btn'
  const check = <Icon n="check" w={2.4} />
  /** De ene knop van een punt: de actie zelf als dat kan, anders naar de plek waar je het oplost. */
  const main = (f: Flag, toggle: () => void, isOpen: boolean) => {
    if (f.kind === 'von_voorstel') return <button className={Btn} onClick={toggle} aria-expanded={isOpen}>{isOpen ? 'Sluiten' : 'Bekijken'}</button>
    if (f.kind === 'taak_buiten') return <button className={Btn} onClick={() => done(f)}>{check}Klaar</button>
    if (f.kind === 'ophalen') return <button className={Btn} onClick={() => collected(f)}>{check}Opgehaald</button>
    if (f.kind === 'bestelling' && f.title.startsWith('Geleverd?')) return <button className={Btn} onClick={() => delivered(f, 'Aangeduid als geleverd')}>{check}Geleverd</button>
    if (f.kind === 'bestelling' && f.title.startsWith('Ophalen')) return <button className={Btn} onClick={() => delivered(f, 'Aangeduid als opgehaald')}>{check}Opgehaald</button>
    return <Go f={f} className={Btn}>{labelFor(f)}</Go>
  }
  /** Alles lezen, en wat je er nog mee kan doen. */
  const detail = (f: Flag) => (f.kind === 'von_voorstel' && f.ref
    ? <InlineProposal id={f.ref} onDone={() => { hide([keyOf(f)]); setSub(null); undo.show('Voorstel afgehandeld') }} />
    : (
      <div className="ozv-detail">
        <p>{f.kind === 'ophalen' ? f.detail : cleanTitle(f)}</p>
        {f.kind !== 'ophalen' && f.detail && <p className="muted">{f.detail}</p>}
        <div className="ozv-more">
          {['mail_antwoord', 'taak'].includes(f.kind) && f.ref && <button onClick={() => done(f)}>{f.kind === 'taak' ? 'Klaar' : 'Geen antwoord nodig'}</button>}
          {f.kind === 'bestelling' && <Go f={f}>Openen</Go>}
          <button onClick={() => later(f)}>Morgen weer</button>
        </div>
      </div>
    ))
  const chip = (d: string | null, isLate: boolean) => (d ? <span className={'ozv-date' + (isLate ? ' late' : '')}>{dateText(d)}</span> : isLate ? <span className="ozv-date late">nu</span> : null)
  // functies, geen losse componenten: zo blijft een open voorstel staan als de lijst ververst
  const line = (e: Entry) => {
    const k = keyOf(e.f), isOpen = sub === k, toggle = () => setSub(isOpen ? null : k)
    const same = e.f.kind === 'von_voorstel' ? e.f.proposal_title ?? cleanTitle(e.f) : cleanTitle(e.f)
    return (
      <li key={k}>
        <div className="ozv-line"><button className="ozv-linetext" onClick={toggle} aria-expanded={isOpen}>{same}</button>{main(e.f, toggle, isOpen)}</div>
        {isOpen && detail(e.f)}
      </li>
    )
  }
  const card = (c: Card) => {
    const isOpen = open === c.id, toggle = () => { setSub(null); setOpen(isOpen ? null : c.id) }
    const one = c.items.length === 1 ? c.items[0] : null
    const who = !proj && c.client && c.client !== c.big ? c.client : null
    return (
      <li key={c.id} className={'ozv-item' + (isOpen ? ' open' : '')}>
        <div className="ozv-top">
          <button className="ozv-head" onClick={toggle} aria-expanded={isOpen}>
            <span className="ozv-ico"><Icon n={c.general ? 'doc' : tile.icon} /></span>
            <span className="ozv-txt"><b>{c.big}</b><span>{c.sub}</span>{who && <span className="ozv-who">{who}</span>}</span>
            {chip(c.due, c.late)}
          </button>
          {one ? main(one.f, toggle, isOpen) : <button className={Btn} onClick={toggle}>{isOpen ? 'Sluiten' : 'Bekijken'}</button>}
        </div>
        {isOpen && (one ? detail(one.f) : (
          <>
            {c.general && <button className={Btn + ' ozv-allok'} disabled={busy} onClick={() => approveAll(c)}>{check}{busy ? 'Bezig…' : 'Alle akkoord'}</button>}
            <ul className="ozv-lines">{c.items.map(line)}</ul>
          </>
        ))}
      </li>
    )
  }

  const gates = gatesOf(phases.data ?? [])
  const list = cards.filter((c) => c.cat === cat)
  return (
    <section className="ozv">
      <h1>Overzicht</h1>
      {hours && <HoursQuickAdd jobId={hours.job} onClose={() => setHours(null)} onSaved={() => today.reload()} />}
      <div className="ozv-body">
        <div className="ozv-clients" aria-label="Klanten">
          {projects.data && phases.data ? projects.data.map((p) => {
            const cur = p.stage_sort ?? p.phase_sort ?? 0, on = proj === p.project_code
            return (
              <div key={p.project_id} className={'ozv-client' + (on ? ' on' : '')}>
                <button aria-pressed={on} onClick={() => { setProj(on ? null : p.project_code); setOpen(null) }} title={p.title ?? undefined}>
                  <ProjectThumb url={images[p.project_code]} title={p.title} />
                  <span className="ozv-cl">
                    <span className="ozv-cltop"><b>{p.client_name ?? p.title ?? p.project_code}</b><span>{gates.find((g) => g.sort === cur)?.label ?? p.stage_label}</span></span>
                    <span className="ozv-bars" aria-hidden="true">{gates.map((g) => <i key={g.phase} className={g.sort < cur ? 'done' : g.sort === cur ? 'now' : ''} />)}</span>
                  </span>
                </button>
                <Link to={`/projecten/${encodeURIComponent(p.project_code)}`} className="ozv-go" aria-label={`Project van ${p.client_name ?? p.project_code} openen`}><Icon n="go" w={2} /></Link>
              </div>
            )
          }) : projects.error || phases.error ? <ErrorBox error={projects.error ?? phases.error} /> : <Loading />}
        </div>
        <div className="ozv-tiles" role="group" aria-label="Te doen">
          {tiles.map((c) => { const n = count(c.key); return (
            <button key={c.key} className={`ozv-tile c-${c.key}` + (n ? '' : ' none')} aria-pressed={cat === c.key} onClick={() => pick(c.key)}>
              <Icon n={c.icon} w={1.6} />{c.label}{n > 0 && <span className={'ozv-n' + (late(c.key) ? ' late' : '')}>{n}</span>}
            </button>
          ) })}
        </div>
      </div>
      {!today.data ? (today.error
        ? <div className="ozv-fail" role="alert"><b>De lijst kon niet laden</b><p className="muted">Je punten zijn er nog, ze konden enkel niet getoond worden.</p><button className="ozv-again" onClick={() => { today.reload(); tasks.reload() }}>Opnieuw</button></div>
        : <Loading />) : (
        <>
          {(today.error || tasks.error) && <p className="muted" role="status">Niet alles kon vernieuwen. <button className="link" onClick={() => { today.reload(); tasks.reload() }}>Opnieuw</button></p>}
          <ul className={`ozv-list c-${cat}`} aria-label={tile.label}>
            {cat === 'klant' && seen.map((v) => (
              <li key={v.id} className="ozv-item"><div className="ozv-top">
                <Link to={v.to} className="ozv-head"><span className="ozv-ico"><Icon n="cal" /></span><span className="ozv-txt"><b>{v.name}</b><span>{[v.time, v.what].filter(Boolean).join(' ')}</span></span><span className="ozv-date">{dateText(v.day)}</span></Link>
                <Link to={v.to} className={Btn}>Openen</Link>
              </div></li>
            ))}
            {list.map(card)}
            {!list.length && !(cat === 'klant' && seen.length) && <li className="ozv-empty"><Icon n="check" w={2.4} />Klaar</li>}
          </ul>
          {cat === 'klant' && failed && <p className="muted">De afspraken konden niet laden. <Link to="/agenda">Agenda</Link></p>}
        </>
      )}
      {undo.el}
    </section>
  )
}
