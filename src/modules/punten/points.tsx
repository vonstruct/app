import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { Icon } from '../../core/icons'
import { Card as Tile, Drawer, type Tone } from '../../core/kit'
import { supabase } from '../../core/supabase'
import { useQuery } from '../../core/useQuery'
import { useToday } from '../../core/today'
import { reloadOrders, useOrders } from '../bestellingen/store'
import { bundle } from '../bestellingen/groups'
import { actionFor, cleanTitle, InlineProposal, isoToday, keyOf, type Flag } from '../controltower/ControlTower'
import { CATS, catOf, toCards, type Card } from '../controltower/cards'
import { MailBody } from '../../core/MailList'

/**
 * Alles wat Olivier nog moet doen, één keer opgehaald en overal hetzelfde getoond (29/12/2026).
 *  usePoints()        de punten van app_today + eigen taken, zonder wat hij afvinkte of tot morgen wegzette
 *  usePointActions()  de ene knop van een punt, de details, en "Ongedaan maken"
 *  PointCards         kaarten (groot = van wie, klein = wat) die in het paneel rechts openen
 * Waar een punt thuishoort: leverancier → de kaart bij Bestellen (groups.ts), mail → Mails, geld → Geld, de rest → de stap van het project.
 */
const dm = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7)
const tomorrow = () => new Date(Date.now() + 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' })
export const dateText = (d: string) => (d === isoToday() ? 'vandaag' : d === tomorrow() ? 'morgen' : dm(d))

/** weggezet tot morgen of net afgevinkt: gedeeld door alle pagina's */
let hidden = new Set<string>(), snoozeLoaded = false
const subs = new Set<() => void>()
const setHidden = (f: (s: Set<string>) => Set<string>) => { hidden = f(hidden); subs.forEach((x) => x()) }
const hide = (ks: string[]) => setHidden((s) => new Set([...s, ...ks]))
const unhide = (k: string) => setHidden((s) => { const n = new Set(s); n.delete(k); return n })

/** Olivier 29/12/2026: "ik moet alleen maar de laatste status kennen". Zelfde afzender en onderwerp (ook in twee mailboxen) = enkel de nieuwste mail. */
function latest(list: Flag[]): Flag[] {
  const by = new Map<string, Flag>(), out: Flag[] = []
  for (const f of [...list].sort((a, b) => (b.since ?? '').localeCompare(a.since ?? ''))) {
    if (f.kind !== 'mail_antwoord' || !f.ref) continue
    const k = f.title.toLowerCase().replace(/\b(re|fw|fwd|antw|tr):\s*/g, '').trim(), top = by.get(k)
    if (top) { top.older!.push(f.ref); top.project_code ??= f.project_code; top.client_name ??= f.client_name } else by.set(k, { ...f, older: [] })
  }
  const keep = new Map([...by.values()].map((f) => [f.ref, f]))
  for (const f of list) { if (f.kind !== 'mail_antwoord' || !f.ref) out.push(f); else if (keep.has(f.ref)) out.push(keep.get(f.ref)!) }
  return out
}

type OpenTask = { id: string; text: string; project_code: string | null; due_date: string | null; category: string | null }
export function usePoints() {
  const today = useToday<Flag>()
  const tasks = useQuery<OpenTask[]>(() => supabase.from('tasks').select('id,text,project_code,due_date,category').is('done_at', null).eq('kind', 'buiten').limit(100), [])
  const [, tick] = useState(0)
  useEffect(() => {
    const f = () => tick((n) => n + 1)
    subs.add(f)
    if (!snoozeLoaded) { snoozeLoaded = true; supabase.from('ct_snooze').select('key').gt('until', new Date().toISOString()).then(({ data }) => hide((data ?? []).map((r: { key: string }) => r.key))) }
    return () => { subs.delete(f) }
  }, [])
  const now = hidden, iso = isoToday()
  const flags = useMemo(() => {
    const own = (tasks.data ?? []).map((t) => ({
      prio: t.due_date && t.due_date <= iso ? 1 : 2, kind: 'taak_buiten', category: t.category ?? '', ref: t.id, title: t.text, project_code: t.project_code, due_date: t.due_date, link: '/taken',
      client_name: null, detail: null, due_reason: null,
    }) as unknown as Flag)
    return latest([...(today.data?.items ?? []), ...own].filter((f) => f.prio < 3 && !now.has(keyOf(f))))
  }, [today.data, tasks.data, now, iso])
  return { flags, ready: !!today.data, error: today.data ? null : today.error, reload: () => { today.reload(); tasks.reload() } }
}

/** De punten verdeeld over hun thuis: `orders` (Bestellen), `mails`, `geld`, `rest` (stap van een project, of los). Eén telling voor de hele app. */
export function useRooms(project?: string) {
  const p = usePoints(), o = useOrders()
  const rooms = useMemo(() => {
    const mine = project ? p.flags.filter((f) => f.project_code === project) : p.flags
    const b = bundle(o.orders ?? [], o.partners ?? [], p.flags, { project })
    const left = mine.filter((f) => !b.used.has(f) && f.category !== 'systeem')
    const general = (f: Flag) => f.kind === 'von_voorstel' && /: geen project$/.test(f.proposal_title ?? '')
    const mails = left.filter((f) => catOf(f) === 'mails')
    const pay = left.filter((f) => f.kind === 'aankoopfactuur'), geld = left.filter((f) => !mails.includes(f) && !pay.includes(f) && (general(f) || (catOf(f) === 'betalen' && !(f.project_code && f.kind === 'factuur'))))
    return { orders: b.cards, mails, pay, geld, rest: left.filter((f) => !mails.includes(f) && !pay.includes(f) && !geld.includes(f)) }
  }, [p.flags, o.orders, o.partners, project])
  return { ...rooms, all: p.flags, ready: p.ready && !!o.orders, error: p.error ?? o.error, reload: () => { p.reload(); o.reload() } }
}

const LABEL: Record<string, string> = { mail_antwoord: 'Antwoorden', levertijd: 'Invullen', prijzen: 'Invullen', datums: 'Invullen', gegevens: 'Invullen', klant_email: 'Invullen', uren: 'Invullen', partner_email: 'Invullen', leverancier: 'Bijwerken', aankoopfactuur: 'Bekijken' }
const labelFor = (f: Flag) => { const l = LABEL[f.kind] ?? actionFor(f).label; return l.length <= 12 ? l : 'Openen' }
const Go = ({ f, className, children }: { f: Flag; className?: string; children: ReactNode }) => {
  const to = actionFor(f).to
  return to.startsWith('http') ? <a href={to} target="_blank" rel="noreferrer" className={className}>{children}</a> : <Link to={to} className={className}>{children}</Link>
}
const check = <Icon n="check" w={2.4} />

export function usePointActions() {
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null)
  const [busy, setBusy] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback((text: string, undo?: () => void) => { setToast({ text, undo }); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 8000) }, [])
  const el = toast && createPortal(<div className="vd-toast" role="status"><span>{toast.text}</span>{toast.undo && <button onClick={() => { toast.undo!(); setToast(null) }}>Ongedaan maken</button>}</div>, document.body)

  /** bewaren, meteen verbergen en "Ongedaan maken" aanbieden; mislukt het, dan blijft het punt staan */
  const act = async (f: Flag, text: string, run: () => PromiseLike<{ error: { message: string } | null }>, revert: () => PromiseLike<unknown>) => {
    const k = keyOf(f), { error } = await run()
    if (error) { show('Niet bewaard: ' + error.message); return }
    const ks = [k, ...(f.older ?? []).map((r) => 'mail_antwoord:' + r)]
    hide(ks); show(text, async () => { await revert(); ks.forEach(unhide) })
  }
  const later = (f: Flag) => {
    const until = new Date(); until.setDate(until.getDate() + 1); until.setHours(6, 0, 0, 0)
    const keys = [keyOf(f), ...(f.older ?? []).map((r) => 'mail_antwoord:' + r)]
    return act(f, 'Verborgen tot morgen', () => supabase.from('ct_snooze').upsert(keys.map((key) => ({ key, until: until.toISOString() }))), () => supabase.from('ct_snooze').delete().in('key', keys))
  }
  const now = () => new Date().toISOString()
  const done = (f: Flag) => (f.kind === 'mail_antwoord'
    ? act(f, 'Geen antwoord nodig', () => supabase.from('mail_messages').update({ dismissed_at: now() }).in('id', [f.ref!, ...(f.older ?? [])]), () => supabase.from('mail_messages').update({ dismissed_at: null }).in('id', [f.ref!, ...(f.older ?? [])]))
    : act(f, 'Afgevinkt', () => supabase.from('tasks').update({ done_at: now() }).eq('id', f.ref!), () => supabase.from('tasks').update({ done_at: null }).eq('id', f.ref!)))
  const collected = (f: Flag) => act(f, `Opgehaald: ${f.title}`, () => supabase.from('pickups').update({ done_at: now(), done_by: 'Olivier' }).eq('id', f.ref!), () => supabase.from('pickups').update({ done_at: null, done_by: null }).eq('id', f.ref!))
  const approve = async (l: Flag[], text: (ok: number) => string) => {
    setBusy(true)
    const ok: string[] = []
    for (const f of l) {
      const { data, error } = await supabase.functions.invoke('von-action', { body: { action: 'approve', id: f.ref } })
      if (!error && !(data as { error?: string; ok?: boolean } | null)?.error && (data as { ok?: boolean } | null)?.ok !== false) ok.push(keyOf(f))
    }
    setBusy(false); hide(ok); show(ok.length === l.length ? text(ok.length) : `${ok.length} van ${l.length} gelukt`); reloadOrders()
  }

  /** De ene knop: de actie zelf als dat kan, anders naar de plek waar je het oplost; `open` = het paneel openen (voorstel, mail). */
  const main = (f: Flag, open?: () => void) => {
    if (f.kind === 'taak_buiten') return <button className="ozv-btn" onClick={() => done(f)}>{check}Klaar</button>
    if (f.kind === 'ophalen') return <button className="ozv-btn" onClick={() => collected(f)}>{check}Opgehaald</button>
    if (open && (f.kind === 'von_voorstel' || f.kind === 'mail_antwoord' || f.kind === 'taak')) return <button className="ozv-btn" onClick={open}>{f.kind === 'mail_antwoord' ? 'Antwoorden' : 'Bekijken'}</button>
    return <Go f={f} className="ozv-btn">{labelFor(f)}</Go>
  }
  /** Alles lezen, en wat je er nog mee kan doen. */
  const detail = (f: Flag, after?: () => void, titled?: boolean) => (f.kind === 'von_voorstel' && f.ref
    ? <InlineProposal id={f.ref} onDone={() => { hide([keyOf(f)]); show('Voorstel afgehandeld'); reloadOrders(); after?.() }} />
    : (
      <div className="ozv-detail">
        {f.kind === 'mail_antwoord' && f.ref ? <MailBody id={f.ref} onDone={() => { done(f); after?.() }} /> : <>
          {(f.kind === 'ophalen' || !titled) && <p>{f.kind === 'ophalen' ? f.detail : cleanTitle(f)}</p>}
          {f.kind !== 'ophalen' && f.detail && <p className="muted">{f.detail}</p>}
        </>}
        <div className="ozv-more">
          {f.kind === 'taak' && <><button onClick={() => { done(f); after?.() }}>Klaar</button><Go f={f}>Openen</Go></>}
          <button onClick={() => { later(f); after?.() }}>Morgen weer</button>
        </div>
      </div>
    ))
  return { main, detail, collected, approve, busy, el, show }
}
export type PointActions = ReturnType<typeof usePointActions>

/** Meerdere punten onder elkaar in een paneel; eentje aantikken = lezen en beslissen. */
export function PointLines({ list, a }: { list: Flag[]; a: PointActions }) {
  const [open, setOpen] = useState<string | null>(null)
  const VON = list.filter((f) => f.kind === 'von_voorstel')
  if (list.length === 1) return <div className="ozv-one">{a.detail(list[0])}</div>
  return (
    <>
      {VON.length > 1 && <button className="ozv-btn ozv-allok" disabled={a.busy} onClick={() => a.approve(VON, (n) => `${n} voorstellen uitgevoerd`)}>{check}{a.busy ? 'Bezig…' : `${VON.length} voorstellen akkoord`}</button>}
      <ul className="ozv-lines">
        {list.map((f) => {
          const k = keyOf(f), on = open === k
          return (
            <li key={k}>
              <button className="ozv-linetext" onClick={() => setOpen(on ? null : k)} aria-expanded={on}><Icon n={CATS.find((c) => c.key === catOf(f))!.icon} />{f.kind === 'von_voorstel' ? f.proposal_title ?? cleanTitle(f) : cleanTitle(f)}</button>
              {on && a.detail(f, undefined, true)}
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** Punten als kaarten; `cards` kan je zelf samenstellen, anders per soort en afzender. */
export function PointCards({ list, a, tone, hideWho, children, empty }: { list: Flag[]; a: PointActions; tone?: Tone; hideWho?: boolean; children?: ReactNode; empty?: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null)
  const cards = useMemo(() => toCards(list), [list])
  const cur = cards.find((c) => c.id === open)
  const iconOf = (c: Card) => (c.general ? 'doc' : CATS.find((x) => x.key === c.cat)!.icon)
  if (!cards.length && !children && !empty) return null
  return (
    <>
      <ul className="ozv-list flush">
        {children}
        {cards.map((c) => {
          const one = c.items.length === 1 ? c.items[0].f : null, show = () => setOpen(c.id)
          return <Tile key={c.id} icon={iconOf(c)} tone={tone ?? c.cat} big={c.big} sub={c.sub} who={!hideWho && c.client && c.client !== c.big ? c.client : null} date={c.due ? dateText(c.due) : null} late={c.late} onOpen={show}
            action={one ? a.main(one, show) : c.general ? <button className="ozv-btn" disabled={a.busy} onClick={() => a.approve(c.items.map((x) => x.f), (n) => `${n} documenten zijn algemene kosten`)}>{check}{a.busy ? 'Bezig…' : 'Alle akkoord'}</button> : <button className="ozv-btn" onClick={show}>Bekijken</button>} />
        })}
        {!cards.length && empty}
      </ul>
      {cur && <Drawer title={cur.big} sub={cur.sub} icon={iconOf(cur)} tone={tone ?? cur.cat} onClose={() => setOpen(null)}>
        <PointLines list={cur.items.map((x) => x.f)} a={a} />
      </Drawer>}
    </>
  )
}
