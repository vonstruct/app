import { useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../core/supabase'
import { useQuery } from '../../core/useQuery'
import { ErrorBox, Loading } from '../../core/ui'
import { fmtEur } from '../../core/format'
import { toast } from '../../core/toast'
import { DateInput } from '../../core/DateInput'
import { Icon } from '../../core/icons'
import { Help, Tiles, type TileItem } from '../../core/kit'

/**
 * Bestellingen per leverancier (tabel `orders`, view `app_orders` berekent "bestellen vóór" uit
 * nodig-op − levertermijn − buffer). Lijst aanmaken/bijwerken uit de kosten = RPC `orders_generate`.
 * Met `project`: enkel dat project (tab Bestellingen op de projectpagina), anders alle projecten (Planning).
 */
type Order = {
  id: string; project_code: string; supplier: string; ordered_by: string | null; categories: string[] | null
  status: string; needed_by: string | null; needed_by_manual: boolean; lead_days: number | null; lead_days_eff: number
  order_by: string | null; ordered_at: string | null; expected_at: string | null; delivered_at: string | null
  reference: string | null; amount: number | null; n_lines: number; note: string | null; urgency: string; manual?: boolean
  client_name: string | null; project_title: string | null
  shipped_at?: string | null; actual_amount?: number | null; n_docs?: number
  needed_src?: string | null; expected_src?: string | null; lead_src?: string | null
  delivery?: Delivery | null; pickup_by?: string | null; items_text?: string | null
  /** einde plaatsing als het tot dan mag binnenkomen (niet voor platen/kanten); order_by_last = uiterlijk bestellen */
  ok_until?: string | null; order_by_last?: string | null
  /** besteld door een partner: hoort bij de productie door de partner, niet bij de gewone bestellingen */
  via_partner?: boolean
}
/** Productie bij een partner (app_partner_orders): de partner bestelt platen en kanten, zaagt, freest en kant af; jij haalt op. */
type PartnerOrder = {
  project_code: string; partner: string; id: string | null; status: string; sent_at: string | null
  pickup_date: string | null; pickup_default: boolean; pickup_slot: string | null; pickup_answer: string | null
  ready_at: string | null; picked_up_at: string | null; n_open: number; n_ordered: number; n_in: number
  send_by: string | null; late: boolean
}
const partnerStatus = (po: PartnerOrder): [string, string] => {
  if (po.picked_up_at) return ['Opgehaald', 'ok']
  if (po.status !== 'doorgegeven') return ['Nog doorgeven', po.send_by && po.send_by < today() ? 'bad' : 'warn']
  if (po.pickup_answer === 'probleem') return ['Ophalen lukt niet', 'bad']
  if (po.late) return ['Materiaal te laat', 'bad']
  if (po.ready_at) return ['Klaar om op te halen', 'warn']
  if (po.n_open > 0) return [`${po.partner} bestelt nog`, '']
  if (po.n_ordered > 0) return ['Materiaal besteld', '']
  if (po.n_in > 0) return ['In productie', '']
  return ['Doorgegeven', '']
}
const subStatus = (o: Order) => (o.status === 'geleverd' ? 'binnen' : o.status === 'te bestellen' ? 'nog te bestellen' : 'besteld' + (o.expected_at ? ', verwacht ' + dd(o.expected_at) : ''))
/** Hoe een bestelling binnenkomt (7 nov 2026): de leverancier levert, ik haal op, de klant of een onderaannemer haalt op. */
type Delivery = 'levering' | 'ophalen' | 'klant' | 'onderaannemer'
const DELIVERY: [Delivery, string][] = [['levering', 'Levering'], ['ophalen', 'Ik haal op'], ['klant', 'Klant haalt op'], ['onderaannemer', 'Onderaannemer haalt op']]
const how = (o: Order): Delivery => o.delivery ?? 'levering'
const picker = (o: Order) => (how(o) === 'klant' ? 'Klant' : how(o) === 'onderaannemer' ? (o.pickup_by || 'Onderaannemer') : '')
type Line = { id: string; category: string | null; description: string | null; article_no: string | null; qty: number | null; unit: string | null; total: number | null }

const STATUSES = ['te bestellen', 'besteld', 'bevestigd', 'geleverd', 'geannuleerd']
const d = (v: string | null) => (v ? new Date(v + 'T12:00').toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' }) : '—')
const today = () => new Date().toLocaleDateString('sv-SE')
/** Inkoop in rubrieken (7 nov 2026): te bestellen · op te halen · besteld · binnen; geannuleerd en vervallen enkel bij "Alles". */
type Rub = { key: string; label: string; dateLabel: string; sort: (a: Order, b: Order) => number }
const URANK = ['te laat', 'nu bestellen', 'levertijd onbekend', 'geen deadline', 'later']
const RUBRIEKEN: Rub[] = [
  { key: 'bestellen', label: 'Te bestellen', dateLabel: 'Bestellen vóór', sort: (a, b) => (URANK.indexOf(a.urgency) - URANK.indexOf(b.urgency)) || (a.needed_by ?? '9').localeCompare(b.needed_by ?? '9') },
  { key: 'ophalen', label: 'Op te halen', dateLabel: 'Klaar op', sort: (a, b) => (a.expected_at ?? a.needed_by ?? '9').localeCompare(b.expected_at ?? b.needed_by ?? '9') },
  { key: 'onderweg', label: 'Besteld', dateLabel: 'Verwacht', sort: (a, b) => (a.expected_at ?? '9').localeCompare(b.expected_at ?? '9') },
  { key: 'binnen', label: 'Binnen', dateLabel: 'Binnen op', sort: (a, b) => (b.delivered_at ?? '').localeCompare(a.delivered_at ?? '') },
  { key: 'af', label: 'Geannuleerd of vervallen', dateLabel: '', sort: (a, b) => a.supplier.localeCompare(b.supplier) },
]
const rubriekOf = (o: Order) => (o.status === 'geannuleerd' || o.urgency === 'vervallen' ? 'af' : o.status === 'te bestellen' ? 'bestellen' : o.status === 'geleverd' ? 'binnen' : how(o) === 'ophalen' ? 'ophalen' : 'onderweg')
const statusOf = (o: Order): [string, string] => {
  if (o.status === 'geannuleerd') return ['Geannuleerd', 'muted']
  if (o.urgency === 'vervallen') return ['Niet meer nodig', 'muted']
  if (o.status === 'te bestellen') return ({ 'te laat': ['Te laat', 'bad'], 'nu bestellen': ['Nu bestellen', 'warn'], 'levertijd onbekend': ['Levertijd onbekend', 'warn'] } as Record<string, [string, string]>)[o.urgency] ?? ['Te bestellen', '']
  if (o.status === 'geleverd') return [how(o) === 'levering' ? 'Binnen' : how(o) === 'ophalen' ? 'Opgehaald' : `${picker(o)} heeft opgehaald`, 'ok']
  if (o.urgency === 'komt te laat') return ['Komt te laat', 'bad']
  if (how(o) === 'ophalen') return o.urgency === 'op te halen' ? [o.expected_at && o.expected_at <= today() ? 'Ligt klaar' : 'Nu ophalen', 'warn'] : [o.urgency === 'tijdens plaatsing' ? 'Ophalen tijdens plaatsing' : 'Later ophalen', '']
  if (how(o) !== 'levering') return [`${picker(o)} haalt op`, '']
  if (o.urgency === 'tijdens plaatsing') return ['Komt tijdens plaatsing', '']
  if (o.urgency === 'levering te laat') return ['Geleverd?', 'warn']
  if (o.shipped_at) return ['Verzonden', '']
  return [o.status === 'besteld' ? 'Besteld' : 'Bevestigd', '']
}
/**
 * Wat er besteld is (7 nov 2026: meteen de artikels zelf). main = "2 × naam · 178 m naam" (app_orders.items_text, duurste eerst),
 * sub = rubrieken · aantal artikels · aanvulling. Bestelling uit een mail zonder artikellijnen: de artikels uit de mail (niet het onderwerp).
 */
const whatOf = (o: Order): { main: string; sub: string } => {
  const cats = (o.categories ?? []).join(', ')
  const extra = o.note?.startsWith('Aanvulling') ? 'aanvulling (kwam er later bij)' : ''
  if (o.n_lines > 0) return { main: o.items_text || cats || 'artikels', sub: [cats, `${o.n_lines} ${o.n_lines === 1 ? 'artikel' : 'artikels'}`, extra].filter(Boolean).join(' · ') }
  const parts = (o.note ?? '').replace(/^Uit mail:\s*/, '').split(' · ').map((x) => x.trim()).filter(Boolean)
  const main = (parts.length > 1 ? parts.slice(1).join(' · ') : cats || parts[0]) || 'eigen bestelling'
  return { main, sub: main !== cats ? cats : '' }
}
const dd = (v: string | null | undefined) => (v ? new Date(v + 'T12:00').toLocaleDateString('nl-BE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—')

/** Waar een datum vandaan komt: feit (uit mail, ingevuld, planning) of aanname (regel). */
export function Src({ s }: { s?: string | null }) {
  if (!s) return null
  const assumed = s.startsWith('aanname')
  return <span className={'src-tag' + (assumed ? ' assumed' : '')} title={assumed ? 'Berekend uit een regel (aanname), geen feit' : 'Feit'}>{s}</span>
}

/** Alle bestellingen (of die van één project) en de productie bij partners. De lijst van alle projecten blijft even bewaard, zodat wisselen van tegel niets opnieuw laadt. */
let seen: { q: Order[]; p: PartnerOrder[] } | null = null
export function useOrders(project?: string) {
  const q = useQuery<Order[]>(() => {
    let r = supabase.from('app_orders').select('*')
    if (project) r = r.eq('project_code', project)
    return r.order('order_by', { ascending: true, nullsFirst: false })
  }, [project])
  const pq = useQuery<PartnerOrder[]>(() => {
    let r = supabase.from('app_partner_orders').select('project_code,partner,id,status,sent_at,pickup_date,pickup_default,pickup_slot,pickup_answer,ready_at,picked_up_at,n_open,n_ordered,n_in,send_by,late')
    if (project) r = r.eq('project_code', project)
    return r.order('pickup_date', { ascending: true, nullsFirst: false })
  }, [project])
  if (!project && q.data && pq.data) seen = { q: q.data, p: pq.data }
  const orders = q.data ?? (project ? null : seen?.q ?? null), partners = pq.data ?? (project ? null : seen?.p ?? null)
  return { orders, partners, error: q.error ?? pq.error, reload: q.reload }
}
type Data = ReturnType<typeof useOrders>

export type Rubriek = 'bestellen' | 'ophalen' | 'onderweg' | 'partner' | 'binnen'
const since = () => new Date(Date.now() - 14 * 864e5).toLocaleDateString('sv-SE')
/** binnen = de laatste 14 dagen; `all` = ook oudere, geannuleerde en vervallen */
const inRub = (o: Order, r: Rubriek, all: boolean) => {
  if (o.via_partner) return false
  const k = rubriekOf(o)
  return k === r ? r !== 'binnen' || all || (o.delivered_at ?? '') >= since() : r === 'binnen' && all && k === 'af'
}
const partnerRows = (d: Data) => (d.partners ?? []).filter((po) => !po.picked_up_at || po.picked_up_at.slice(0, 10) >= since()).map((po) => ({
  po, subs: (d.orders ?? []).filter((o) => o.via_partner && o.project_code === po.project_code && o.ordered_by === po.partner && o.status !== 'geannuleerd' && o.urgency !== 'vervallen'),
})).filter((x) => x.subs.length || x.po.id)

/** De tegels van Bestellen, met hoeveel er in zit en of er iets te laat is. */
export function orderTiles(d: Data): TileItem<Rubriek>[] {
  const of = (r: Rubriek) => { const l = (d.orders ?? []).filter((o) => inRub(o, r, false)); return { n: l.length, late: l.some((o) => statusOf(o)[1] === 'bad') } }
  const pr = partnerRows(d)
  return [
    { key: 'bestellen', label: 'Te bestellen', icon: 'cart', tone: 'bestellen', ...of('bestellen') },
    { key: 'ophalen', label: 'Ophalen', icon: 'box', tone: 'ophalen', ...of('ophalen') },
    { key: 'onderweg', label: 'Onderweg', icon: 'truck', tone: 'mails', ...of('onderweg') },
    { key: 'partner', label: 'Productie', icon: 'saw', tone: 'taken', n: pr.length, late: pr.some((x) => partnerStatus(x.po)[1] === 'bad') },
    { key: 'binnen', label: 'Binnen', icon: 'check', tone: 'klant', n: of('binnen').n },
  ]
}
export const firstTile = (t: TileItem<Rubriek>[]) => (t.find((x) => x.late) ?? t.find((x) => x.n) ?? t[0]).key

/** Bestellingen op de projectpagina: tegels + kaarten + lijst uit de kosten. */
export function Orders({ project }: { project: string }) {
  const d = useOrders(project)
  const [pick, setPick] = useState<Rubriek | null>(null)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const generate = async () => {
    setBusy(true)
    const { data, error } = await supabase.rpc('orders_generate', { p_code: project })
    setBusy(false)
    if (error) toast(error.message, 'err'); else { toast(`${data} bestellingen bijgewerkt uit de kosten`); d.reload() }
  }
  if (!d.orders) return d.error ? <ErrorBox error={d.error} /> : <Loading />
  const tiles = orderTiles(d), rub = pick ?? firstTile(tiles)
  return (
    <div>
      <div className="k-acts k-bar">
        <button className="primary" disabled={busy} onClick={generate}><Icon n="refresh" />{busy ? 'Bezig…' : d.orders.length ? 'Bijwerken' : 'Bestellijst maken'}</button>
        <button onClick={() => setAdding((a) => !a)}><Icon n="plus" />Eigen bestelling</button>
        <Help>De bestellijst komt uit de kosten van de laatste ontwerpversie. Bijwerken past enkel aan wat nog niet besteld is.</Help>
      </div>
      {adding && <NewOrder project={project} onDone={() => { setAdding(false); d.reload() }} />}
      <Tiles items={tiles} active={rub} onPick={setPick} label="Bestellingen" />
      <OrderList d={d} rub={rub} project={project} />
    </div>
  )
}

/** De kaarten van één tegel: groot = leverancier, klein = wat, datum, bedrag en één knop. Kaart aantikken = alle gegevens. */
export function OrderList({ d, rub, project }: { d: Data; rub: Rubriek; project?: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const [ordering, setOrdering] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const save = async (id: string, patch: Partial<Order>) => {
    const { error } = await supabase.from('orders').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) toast(error.message, 'err'); else { toast('Bewaard'); d.reload() }
  }
  const setStatus = (o: Order, status: string) => {
    const p: Partial<Order> = { status }
    if (status === 'besteld' && !o.ordered_at) p.ordered_at = today()
    if (status === 'geleverd' && !o.delivered_at) p.delivered_at = today()
    save(o.id, p)
  }
  const tile = orderTiles(d).find((t) => t.key === rub)!
  const chip = (v: string | null | undefined, late: boolean) => v && <span className={'ozv-date' + (late ? ' late' : '')}>{v.slice(8, 10)}/{v.slice(5, 7)}</span>
  const rows = (d.orders ?? []).filter((o) => inRub(o, rub, all)).sort(RUBRIEKEN.find((r) => r.key === rub)?.sort)
  const pr = rub === 'partner' ? partnerRows(d) : []

  const card = (o: Order) => {
    const [lbl, cls] = statusOf(o), r = rubriekOf(o), isOpen = open === o.id, form = ordering === o.id, what = whatOf(o)
    const date = r === 'bestellen' ? o.order_by ?? o.needed_by : r === 'binnen' ? o.delivered_at : o.expected_at ?? o.needed_by
    const plain = ['Te bestellen', 'Besteld', 'Binnen', 'Opgehaald'].includes(lbl)
    return (
      <li key={o.id} className={'ozv-item' + (isOpen || form ? ' open' : '')}>
        <div className="ozv-top">
          <button className="ozv-head" aria-expanded={isOpen} onClick={() => { setOrdering(null); setOpen(isOpen ? null : o.id) }}>
            <span className="ozv-ico"><Icon n={tile.icon} /></span>
            <span className="ozv-txt"><b>{o.supplier}</b><span>{what.main}</span>{(!project || !plain) && <span className={'ozv-who' + (cls === 'bad' ? ' bad-text' : '')}>{[plain ? null : lbl, project ? null : o.client_name ?? o.project_code].filter(Boolean).join(' · ')}</span>}</span>
            {chip(date, cls === 'bad')}
          </button>
          <div className="ozv-foot">
            <b>{o.amount != null ? fmtEur(o.amount) : ''}</b>
            {r === 'bestellen' ? <button className="ozv-btn" aria-expanded={form} onClick={() => { setOpen(null); setOrdering(form ? null : o.id) }}>{!form && <Icon n="check" w={2.4} />}{form ? 'Sluiten' : 'Besteld'}</button>
              : r === 'ophalen' || r === 'onderweg' ? <button className="ozv-btn" onClick={() => setStatus(o, 'geleverd')}><Icon n="check" w={2.4} />{how(o) === 'levering' ? 'Geleverd' : 'Opgehaald'}</button>
              : <button className="ozv-btn" onClick={() => setOpen(isOpen ? null : o.id)}>{isOpen ? 'Sluiten' : 'Bekijken'}</button>}
          </div>
        </div>
        {form && <OrderedForm o={o} onCancel={() => setOrdering(null)} onSave={(pt) => { setOrdering(null); save(o.id, { status: 'besteld', ordered_at: o.ordered_at ?? today(), ...pt }) }} />}
        {isOpen && <>
          <dl className="k-facts">
            {!project && <div><dt>Project</dt><dd><Link to={`/projecten/${o.project_code}?tab=bestellingen`}>{o.client_name ?? o.project_code}</Link></dd></div>}
            <div><dt>Nodig op</dt><dd>{dd(o.needed_by)}</dd>{o.needed_src && <small>{o.needed_src}{o.ok_until ? `, mag tot ${dd(o.ok_until)}` : ''}</small>}</div>
            {r === 'bestellen' ? <div><dt>Bestellen vóór</dt><dd>{dd(o.order_by)}</dd>{o.order_by_last && <small>uiterlijk {dd(o.order_by_last)}</small>}</div>
              : r === 'binnen' ? <div><dt>Binnen op</dt><dd>{dd(o.delivered_at)}</dd></div>
              : <div><dt>{how(o) === 'levering' ? 'Verwacht' : 'Klaar op'}</dt><dd>{dd(o.expected_at)}</dd>{o.expected_at && o.expected_src && <small>{o.expected_src}</small>}</div>}
            {what.sub && <div><dt>Soort</dt><dd>{what.sub}</dd></div>}
          </dl>
          <OrderDetail o={o} onSave={(pt) => save(o.id, pt)} onStatus={(st) => setStatus(o, st)} />
        </>}
      </li>
    )
  }

  /** Productie bij de partner: wat de partner bestelt en wanneer je ophaalt; Openen = projectpagina, Productie. */
  const partnerCard = ({ po, subs }: { po: PartnerOrder; subs: Order[] }) => {
    const [lbl, cls] = partnerStatus(po), k = 'po:' + po.project_code + po.partner, isOpen = open === k
    const amount = subs.reduce((t, o) => t + Number(o.amount ?? 0), 0)
    return (
      <li key={k} className={'ozv-item' + (isOpen ? ' open' : '')}>
        <div className="ozv-top">
          <button className="ozv-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : k)}>
            <span className="ozv-ico"><Icon n="saw" /></span>
            <span className="ozv-txt"><b>{po.partner}</b><span>{lbl}</span>{!project && <span className="ozv-who">{subs[0]?.client_name ?? po.project_code}</span>}</span>
            {chip(po.picked_up_at?.slice(0, 10) ?? po.pickup_date, cls === 'bad')}
          </button>
          <div className="ozv-foot"><b>{amount ? fmtEur(amount) : ''}</b><Link className="ozv-btn" to={`/projecten/${po.project_code}?tab=productie`}>Openen</Link></div>
        </div>
        {isOpen && (
          <div className="table-wrap"><table>
            <thead><tr><th>Leverancier</th><th>Wat</th><th>Status</th><th className="num">Bedrag</th></tr></thead>
            <tbody>{subs.map((o) => <tr key={o.id}><td>{o.supplier}</td><td>{o.items_text ?? whatOf(o).main}</td><td>{subStatus(o)}</td><td className="num">{fmtEur(o.amount)}</td></tr>)}</tbody>
          </table></div>
        )}
      </li>
    )
  }

  return (
    <div className="inko">
      <ErrorBox error={d.error} />
      <ul className={`ozv-list flush c-${tile.tone}`} aria-label={tile.label}>
        {rub === 'partner' ? pr.map(partnerCard) : rows.map(card)}
        {!(rub === 'partner' ? pr : rows).length && <li className="ozv-empty"><Icon n="check" w={2.4} />{rub === 'binnen' ? 'Niets de laatste 14 dagen' : 'Klaar'}</li>}
      </ul>
      {rub === 'binnen' && <button className="k-more" onClick={() => setAll(!all)}>{all ? 'Enkel de laatste 14 dagen' : 'Ook oudere en geannuleerde'}</button>}
    </div>
  )
}

/** Bestelling die niet uit de kosten komt (toestellen, sanitair, elektro …): `orders.manual = true`. */
function NewOrder({ project, onDone }: { project: string; onDone: () => void }) {
  const [f, setF] = useState({ supplier: '', reference: '', status: 'besteld', ordered_at: today(), expected_at: '', amount: '', note: '' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = async () => {
    if (!f.supplier.trim()) return toast('Leverancier ontbreekt', 'err')
    const { data: need } = await supabase.rpc('project_needed_by', { p_code: project })
    const { error } = await supabase.from('orders').insert({
      project_code: project, supplier: f.supplier.trim(), ordered_by: 'Vonstruct', manual: true, status: f.status,
      reference: f.reference || null, ordered_at: f.status === 'te bestellen' ? null : f.ordered_at || null, expected_at: f.expected_at || null,
      amount: f.amount ? Number(f.amount.replace(',', '.')) : null, note: f.note || null, needed_by: need ?? null, n_lines: 0,
    })
    if (error) toast(error.message.includes('duplicate') ? 'Er bestaat al een bestelling bij deze leverancier voor dit project' : error.message, 'err')
    else { toast('Bestelling toegevoegd'); onDone() }
  }
  return (
    <div className="order-row open"><div className="order-detail">
      <p className="muted small">Een bestelling die niet uit de kosten komt, bv. toestellen of sanitair.</p>
      <div className="order-fields">
        <label>Leverancier<input value={f.supplier} onChange={set('supplier')} list="order-suppliers" /></label>
        <label>Status<select value={f.status} onChange={set('status')}>{STATUSES.slice(0, 4).map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Bestelnummer<input value={f.reference} onChange={set('reference')} /></label>
        <label>Besteld op<DateInput value={f.ordered_at} onChange={set('ordered_at')} /></label>
        <label>Verwacht op<DateInput value={f.expected_at} onChange={set('expected_at')} /></label>
        <label>Bedrag (€)<input value={f.amount} onChange={set('amount')} inputMode="decimal" /></label>
        <label>Wat<input value={f.note} onChange={set('note')} placeholder="bv. oven en kookplaat" /></label>
      </div>
      <SupplierList />
      <button className="primary" onClick={save}>Toevoegen</button>
    </div></div>
  )
}
function SupplierList() {
  const q = useQuery<{ name: string }[]>(() => supabase.from('suppliers').select('name').order('name'), [])
  return <datalist id="order-suppliers">{(q.data ?? []).map((s) => <option key={s.name} value={s.name} />)}</datalist>
}

const qtyTxt = (l: Line) => (l.qty != null ? Number(l.qty).toLocaleString('nl-BE', { maximumFractionDigits: 2 }) : '') + (l.unit ? ' ' + l.unit : '')
function copyList(o: Order, lines: Line[]) {
  const txt = [`Bestelling ${o.supplier} – project ${o.project_code}${o.reference ? ' – ' + o.reference : ''}`, '',
    ...lines.map((l) => [qtyTxt(l), l.article_no ?? '', l.description ?? ''].join('\t'))].join('\n')
  navigator.clipboard.writeText(txt).then(() => toast('Lijst gekopieerd'), () => toast('Kopiëren lukt niet', 'err'))
}
function printList(o: Order, lines: Line[]) {
  const esc = (v: unknown) => String(v ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)
  const w = window.open('', '_blank')
  if (!w) return toast('Pop-up geblokkeerd', 'err')
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Bestelling ${esc(o.supplier)} ${esc(o.project_code)}</title>
<style>body{font:13px Arial,sans-serif;margin:28px;color:#1d1d1b}h1{font-size:18px;margin:0 0 4px}table{border-collapse:collapse;width:100%;margin-top:14px}td,th{border-bottom:1px solid #ccc;padding:5px 6px;text-align:left}.n{text-align:right;white-space:nowrap}.m{color:#666}</style>
<h1>Bestelling ${esc(o.supplier)}</h1><div class="m">Vonstruct · project ${esc(o.project_code)}${o.client_name ? ' · ' + esc(o.client_name) : ''}${o.reference ? ' · bestelnr ' + esc(o.reference) : ''} · nodig op ${esc(o.needed_by ?? '—')}</div>
<table><tr><th class="n">Aantal</th><th>Art.nr</th><th>Omschrijving</th><th>Rubriek</th></tr>
${lines.map((l) => `<tr><td class="n">${esc(qtyTxt(l))}</td><td>${esc(l.article_no)}</td><td>${esc(l.description)}</td><td class="m">${esc(l.category)}</td></tr>`).join('')}</table>
<script>setTimeout(()=>print(),300)</script>`)
  w.document.close()
}

/** Na "Besteld": hoe komt het binnen, wie haalt op, bestelnummer en (als je het weet) wanneer het klaar is of geleverd wordt. */
function OrderedForm({ o, onSave, onCancel }: { o: Order; onSave: (p: Partial<Order>) => void; onCancel: () => void }) {
  const [f, setF] = useState({ delivery: how(o), pickup_by: o.pickup_by ?? '', reference: o.reference ?? '', expected_at: o.expected_at ?? '' })
  return (
    <form className="inko-form" onSubmit={(e) => { e.preventDefault(); onSave({ delivery: f.delivery, pickup_by: f.delivery === 'onderaannemer' ? (f.pickup_by.trim() || null) : null, reference: f.reference.trim() || null, expected_at: f.expected_at || null }) }}>
      <div className="inko-form-how">
        <span className="lbl">Hoe komt het binnen?</span>
        <DeliveryPick value={f.delivery} onPick={(v) => setF({ ...f, delivery: v })} />
      </div>
      <div className="inko-form-fields">
        {f.delivery === 'onderaannemer' && <label>Welke onderaannemer<SubInput value={f.pickup_by} onChange={(v) => setF({ ...f, pickup_by: v })} /></label>}
        <label>Bestelnummer<input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder="als je het hebt" /></label>
        <label>{f.delivery === 'levering' ? 'Levering verwacht op' : 'Klaar om op te halen op'}<DateInput value={f.expected_at} onChange={(e) => setF({ ...f, expected_at: e.target.value })} /></label>
      </div>
      <div className="inko-form-acts">
        <button type="submit" className="primary">Bewaren als besteld</button>
        <button type="button" onClick={onCancel}>Annuleren</button>
      </div>
    </form>
  )
}
function DeliveryPick({ value, onPick }: { value: Delivery; onPick: (v: Delivery) => void }) {
  return (
    <div className="seg inko-how" role="radiogroup" aria-label="Hoe komt het binnen?">
      {DELIVERY.map(([k, label]) => <button type="button" key={k} role="radio" aria-checked={value === k} className={value === k ? 'on' : ''} onClick={() => onPick(k)}>{label}</button>)}
    </div>
  )
}
/** Naam van de onderaannemer: kiezen uit Relaties of vrij typen. */
function SubInput({ value, onChange, onBlur }: { value: string; onChange: (v: string) => void; onBlur?: () => void }) {
  const subs = useQuery<{ name: string }[]>(() => supabase.from('subcontractors').select('name').order('name'), [])
  return <>
    <input list="inko-subs" value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} placeholder="naam" />
    <datalist id="inko-subs">{(subs.data ?? []).map((s) => <option key={s.name} value={s.name} />)}</datalist>
  </>
}

function OrderDetail({ o, onSave, onStatus }: { o: Order; onSave: (p: Partial<Order>) => void; onStatus: (s: string) => void }) {
  const lines = useQuery<Line[]>(() => supabase.from('order_lines').select('id,category,description,article_no,qty,unit,total').eq('order_id', o.id).eq('active', true).order('category'), [o.id])
  // artikel dat je liggen hebt: op voorraad zetten → telt mee in de kost, de open bestellijsten worden vanzelf bijgewerkt
  const canStock = o.status === 'te bestellen' && !o.manual
  const toStock = async (l: Line) => {
    const { error } = await supabase.rpc('stock_set', { p_article_no: l.article_no ?? '', p_description: l.description ?? '', p_supplier: o.supplier, p_active: true })
    toast(error ? 'Niet gelukt: ' + error.message : `${l.description}: op voorraad. Telt mee in de kost, komt niet meer op een bestellijst (terugzetten: Rekenregels → Prijzen → Op voorraad).`, error ? 'err' : 'ok')
    lines.reload()
  }
  const commit = (key: keyof Order, type: string, raw: string) => {
    const v = raw === '' ? null : type === 'number' ? Number(raw) : raw
    if (v === (o[key] ?? null)) return
    if (key === 'needed_by' && v == null) {
      // leeg = weer automatisch uit de planning
      supabase.rpc('project_needed_by', { p_code: o.project_code }).then(({ data }) => onSave({ needed_by: (data as string | null) ?? null, needed_by_manual: false }))
      return
    }
    onSave({ [key]: v, ...(key === 'needed_by' ? { needed_by_manual: true } : {}) } as Partial<Order>)
  }
  // datums als DD/MM/YYYY (DateInput), niet het formaat van de browser
  const field = (label: string, key: keyof Order, type = 'date') => (
    <label>
      {label}
      {type === 'date'
        ? <DateInput defaultValue={(o[key] as string | null) ?? ''} onBlur={(e) => commit(key, type, e.target.value)} />
        : <input type={type} defaultValue={(o[key] as string | number | null) ?? ''} onBlur={(e) => commit(key, type, e.target.value)} />}
    </label>
  )
  // eerst wat er besteld wordt (artikels), dan de mails, dan de gegevens van de bestelling
  const list = lines.data ?? []
  return (
    <div className="order-detail">
      <div className="inko-detail-head">
        <h4>Wat er besteld wordt{list.length ? ` · ${list.length} ${list.length === 1 ? 'artikel' : 'artikels'}` : ''}</h4>
        {list.length > 0 && <span className="order-actions">
          <button onClick={() => copyList(o, list)}>Lijst kopiëren</button>
          <button onClick={() => printList(o, list)}>Afdrukken / PDF</button>
        </span>}
      </div>
      {o.note?.startsWith('Aanvulling') && <p className="small inko-note">Aanvulling: deze artikels kwamen in de kosten bij nadat de eerste bestelling bij {o.supplier} al geplaatst was.</p>}
      {lines.loading ? <Loading /> : list.length ? (
        <table className="order-lines">
          <thead><tr><th className="num">Aantal</th><th>Artikel</th><th className="hide-sm">Art.nr</th><th className="hide-sm">Rubriek</th><th className="num">Totaal</th>{canStock && <th />}</tr></thead>
          <tbody>
            {list.map((l) => (
              <tr key={l.id}><td className="num">{qtyTxt(l)}</td><td>{l.description}</td><td className="muted hide-sm">{l.article_no}</td><td className="muted hide-sm">{l.category}</td>
                <td className="num">{fmtEur(l.total)}</td>
                {canStock && <td><button className="link small" title="Heb ik liggen: telt mee in de kost, niet meer bestellen (ook in volgende projecten)" onClick={() => toStock(l)}>op voorraad</button></td>}</tr>
            ))}
          </tbody>
        </table>
      ) : <p className="small">{o.note ? o.note.replace(/^Uit mail:\s*/, '') : 'Geen artikellijst: een eigen bestelling. Zet wat het is bij Notitie.'}</p>}
      <OrderMails orderId={o.id} />
      <h4 className="inko-detail-sub">Bestelling</h4>
      <div className="seg">
        {STATUSES.map((s) => <button key={s} className={o.status === s ? 'on' : ''} onClick={() => onStatus(s)}>{s}</button>)}
      </div>
      <div className="inko-form-how">
        <span className="lbl">Hoe komt het binnen?</span>
        <DeliveryPick value={how(o)} onPick={(v) => v !== how(o) && onSave({ delivery: v, ...(v !== 'onderaannemer' ? { pickup_by: null } : {}) })} />
        {how(o) === 'onderaannemer' && <PickupBy o={o} onSave={onSave} />}
      </div>
      <div className="order-fields">
        {field('Nodig op', 'needed_by')}
        {field('Levertermijn (werkdagen)', 'lead_days', 'number')}
        {field('Besteld op', 'ordered_at')}
        {field('Verzonden op', 'shipped_at' as keyof Order)}
        {field(how(o) === 'levering' ? 'Verwacht op' : 'Klaar op', 'expected_at')}
        {field(how(o) === 'levering' ? 'Geleverd op' : 'Opgehaald op', 'delivered_at')}
        {field('Bestelnummer', 'reference', 'text')}
        {field('Notitie', 'note', 'text')}
      </div>
      <p className="muted small">Bestellen doe je zelf bij de leverancier; klik daarna op "Besteld".{o.needed_by_manual ? ' Datum "nodig op" met de hand gezet (leeg maken = weer automatisch uit de planning).' : ''}</p>
    </div>
  )
}

function PickupBy({ o, onSave }: { o: Order; onSave: (p: Partial<Order>) => void }) {
  const [v, setV] = useState(o.pickup_by ?? '')
  return <label className="inko-pickup">Wie<SubInput value={v} onChange={setV} onBlur={() => (v.trim() || null) !== (o.pickup_by ?? null) && onSave({ pickup_by: v.trim() || null })} /></label>
}

/** Mails en bijlagen uit de mailbox die bij deze bestelling horen (mail_documents.order_id). */
function OrderMails({ orderId }: { orderId: string }) {
  type Md = { id: string; kind: string | null; stage: string | null; doc_number: string | null; storage_path: string | null; name: string | null; total_excl: number | null; total_incl: number | null; mail_messages: { subject: string | null; at: string; web_link: string | null } | null }
  const q = useQuery<Md[]>(() => supabase.from('mail_documents').select('id,kind,stage,doc_number,storage_path,name,total_excl,total_incl,mail_messages(subject,at,web_link)').eq('order_id', orderId) as never, [orderId])
  const rows = (q.data ?? []).sort((a, b) => (a.mail_messages?.at ?? '').localeCompare(b.mail_messages?.at ?? ''))
  if (!rows.length) return null
  const open = async (x: Md) => {
    if (!x.storage_path) { if (x.mail_messages?.web_link) window.open(x.mail_messages.web_link, '_blank'); return }
    const w = window.open('', '_blank')
    const { data } = await supabase.functions.invoke('mail-docs', { body: { action: 'url', doc_id: x.id } })
    if (data?.url && w) w.location.href = data.url; else w?.close()
  }
  return (
    <div className="order-mails small">
      <div className="muted">Uit de mailbox</div>
      {rows.map((x) => (
        <div key={x.id} className="order-mail">
          <span>{d(x.mail_messages?.at?.slice(0, 10) ?? null)}</span>
          <span className="jo-pill">{x.stage ?? x.kind}</span>
          <span className="om-subj">{x.mail_messages?.subject}</span>
          {(x.total_excl ?? x.total_incl) != null && <span>{fmtEur(x.total_excl ?? x.total_incl)}</span>}
          <button className="link small" onClick={() => open(x)}>{x.storage_path ? 'bijlage' : 'mail'}</button>
        </div>
      ))}
    </div>
  )
}
