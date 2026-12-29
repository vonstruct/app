import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../core/supabase'
import { useQuery } from '../../core/useQuery'
import { ErrorBox, Loading } from '../../core/ui'
import { fmtEur } from '../../core/format'
import { toast } from '../../core/toast'
import { DateInput } from '../../core/DateInput'
import { Icon } from '../../core/icons'
import { Card, Drawer, Help, Tiles } from '../../core/kit'
import { dateText, PointLines, usePointActions, usePoints } from '../punten/points'
import { bundle, firstTile, how, isLate, newsTitle, orderTiles, partnerStatus, statusOf, today, whatOf, type AnyCard, type OrderCard, type Rubriek } from './groups'
import { reloadOrders, useOrders, type Delivery, type Order } from './store'

/**
 * Bestellingen (29/12/2026): één kaart per leverancier; aantikken opent het paneel rechts met wat er nieuw is (mails, documenten, voorstellen),
 * de artikels en de gegevens van de bestelling. Welke kaart waar staat: groups.ts. De gegevens: store.ts.
 */
const DELIVERY: [Delivery, string][] = [['levering', 'Levering'], ['ophalen', 'Ik haal op'], ['klant', 'Klant haalt op'], ['onderaannemer', 'Onderaannemer haalt op']]
type Line = { id: string; category: string | null; description: string | null; article_no: string | null; qty: number | null; unit: string | null; total: number | null }
const STATUSES = ['te bestellen', 'besteld', 'bevestigd', 'geleverd', 'geannuleerd']
const d = (v: string | null) => (v ? new Date(v + 'T12:00').toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' }) : '—')
const dd = (v: string | null | undefined) => (v ? new Date(v + 'T12:00').toLocaleDateString('nl-BE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—')
const subStatus = (o: Order) => (o.status === 'geleverd' ? 'binnen' : o.status === 'te bestellen' ? 'nog te bestellen' : 'besteld' + (o.expected_at ? ', verwacht ' + dd(o.expected_at) : ''))

/** Bestellingen in een project: tegels, kaarten en de bestellijst uit de kosten. */
export function Orders({ project, start }: { project: string; start?: Rubriek }) {
  const s = useOrders(), p = usePoints()
  const [pick, setPick] = useState<Rubriek | null>(start ?? null)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const cards = useMemo(() => bundle(s.orders ?? [], s.partners ?? [], p.flags, { project, old: true }).cards, [s.orders, s.partners, p.flags, project])
  const generate = async () => {
    setBusy(true)
    const { data, error } = await supabase.rpc('orders_generate', { p_code: project })
    setBusy(false)
    if (error) toast(error.message, 'err'); else { toast(`${data} bestellingen bijgewerkt uit de kosten`); s.reload() }
  }
  if (!s.orders) return s.error ? <ErrorBox error={s.error} /> : <Loading />
  const tiles = orderTiles(cards).filter((t) => t.key !== 'nakijken' || t.n), rub = tiles.find((t) => t.key === pick)?.key ?? firstTile(tiles)
  return (
    <div>
      <Tiles small items={tiles} active={rub} onPick={setPick} label="Bestellingen" />
      <OrderCards cards={cards.filter((c) => c.rub === rub)} rub={rub} project={project} />
      <div className="k-acts k-bar k-below">
        <button disabled={busy} onClick={generate}><Icon n="refresh" />{busy ? 'Bezig…' : cards.length ? 'Lijst bijwerken' : 'Bestellijst maken'}</button>
        <button onClick={() => setAdding(true)}><Icon n="plus" />Eigen bestelling</button>
        <Help>De bestellijst komt uit de kosten van de laatste ontwerpversie. Bijwerken past enkel aan wat nog niet besteld is.</Help>
      </div>
      <BoughtLines project={project} />
      {adding && <Drawer title="Eigen bestelling" icon="cart" tone="bestellen" onClose={() => setAdding(false)}><NewOrder project={project} onDone={() => { setAdding(false); s.reload() }} /></Drawer>}
    </div>
  )
}

const RUB: Record<Rubriek, { icon: 'cart' | 'truck' | 'box' | 'check' | 'eye'; tone: 'bestellen' | 'mails' | 'ophalen' | 'taken' | 'prijs' }> = {
  bestellen: { icon: 'cart', tone: 'bestellen' }, onderweg: { icon: 'truck', tone: 'mails' }, ophalen: { icon: 'box', tone: 'ophalen' }, binnen: { icon: 'check', tone: 'taken' }, nakijken: { icon: 'eye', tone: 'prijs' },
}

export function OrderCards({ cards, rub, project, empty }: { cards: AnyCard[]; rub: Rubriek; project?: string; empty?: string | null }) {
  const s = useOrders(), a = usePointActions()
  const [open, setOpen] = useState<string | null>(null)
  const [form, setForm] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const { icon, tone } = RUB[rub]
  const save = async (id: string, patch: Partial<Order>) => {
    const { error } = await supabase.from('orders').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) toast(error.message, 'err'); else { toast('Bewaard'); s.reload() }
    return !error
  }
  const setStatus = (o: Order, status: string) => {
    const p: Partial<Order> = { status }
    if (status === 'besteld' && !o.ordered_at) p.ordered_at = today()
    if (status === 'geleverd' && !o.delivered_at) p.delivered_at = today()
    return save(o.id, p)
  }
  /** meteen klaar, met "Ongedaan maken" */
  const inside = async (o: Order, c: OrderCard) => {
    const pk = c.news.filter((f) => f.kind === 'ophalen' && f.ref).map((f) => f.ref!)
    const pickups = (done: boolean) => (pk.length ? supabase.from('pickups').update({ done_at: done ? new Date().toISOString() : null, done_by: done ? 'Olivier' : null }).in('id', pk).then(() => undefined) : undefined)
    if (!(await setStatus(o, 'geleverd'))) return
    await pickups(true)
    a.show(how(o) === 'levering' ? 'Geleverd' : 'Opgehaald', () => { save(o.id, { status: o.status, delivered_at: o.delivered_at }); pickups(false) })
  }
  const close = () => { setOpen(null); setForm(null) }
  const row = (c: AnyCard) => {
    const show = () => { setForm(null); setOpen(c.id) }
    if (c.kind === 'pickup') return <Card key={c.id} icon="box" tone={tone} big={c.f.title} sub={c.f.detail} who={!project && c.f.client_name} date={c.f.due_date && dateText(c.f.due_date)} late={isLate(c)} onOpen={show} action={a.main(c.f)} />
    if (c.kind === 'loose') { const one = c.card.items.length === 1 ? c.card.items[0].f : null; return <Card key={c.id} icon={icon} tone={tone} big={c.card.big} sub={c.card.sub} who={!project && c.card.client} date={c.card.due && dateText(c.card.due)} late={c.card.late} onOpen={show} action={one ? a.main(one, show) : <button className="ozv-btn" onClick={show}>Bekijken</button>} /> }
    if (c.kind === 'partner') {
      const [lbl, cls] = partnerStatus(c.po)
      return <Card key={c.id} icon="saw" tone={tone} big={c.po.partner} sub={<span className={cls === 'bad' ? 'bad-text' : ''}>{lbl}</span>} who={!project && (c.client ?? c.po.project_code)} date={c.date && dateText(c.date)} late={c.bad} amount={c.amount ? fmtEur(c.amount) : null} onOpen={show}
        action={<Link className="ozv-btn" to={`/projecten/${c.po.project_code}?tab=productie`}>Openen</Link>} />
    }
    const o = c.orders[0], [lbl, cls] = statusOf(o), what = [...new Set(c.orders.map((x) => whatOf(x).main))].join(' · ')
    const plain = ['Te bestellen', 'Besteld', 'Bevestigd', 'Binnen', 'Opgehaald'].includes(lbl), one = c.orders.length === 1
    return <Card key={c.id} icon={icon} tone={tone} big={c.name} sub={what} dot={c.news.length || undefined} date={c.date && dateText(c.date)} late={isLate(c)} amount={c.amount != null ? fmtEur(c.amount) : null} onOpen={show}
      who={<>{!plain && <span className={cls === 'bad' ? 'bad-text' : ''}>{lbl}</span>}{!plain && !project && ' · '}{!project && (c.client ?? c.project)}</>}
      action={!one ? <button className="ozv-btn" onClick={show}>Bekijken</button>
        : rub === 'bestellen' ? <button className="ozv-btn" onClick={() => { setOpen(c.id); setForm(o.id) }}><Icon n="check" w={2.4} />Besteld</button>
        : rub === 'binnen' ? <button className="ozv-btn" onClick={show}>Bekijken</button>
        : <button className="ozv-btn" onClick={() => inside(o, c)}><Icon n="check" w={2.4} />{how(o) === 'levering' ? 'Geleverd' : 'Opgehaald'}</button>} />
  }
  const c = cards.find((x) => x.id === open)
  // "binnen": op de pagina Bestellen de laatste 14 dagen, de rest op vraag
  const older = rub === 'binnen' && all && !project ? bundle(s.orders ?? [], [], [], { old: true }).cards.filter((x) => x.rub === 'binnen') : cards
  const cur = c ?? older.find((x) => x.id === open)
  return (
    <>
      <ul className={`ozv-list flush c-${tone}`}>
        {older.map(row)}
        {!older.length && empty !== null && <li className="ozv-empty"><Icon n="check" w={2.4} />{empty ?? 'Klaar'}</li>}
      </ul>
      {rub === 'binnen' && !project && <button className="k-more" onClick={() => setAll(!all)}>{all ? 'Enkel de laatste 14 dagen' : 'Ook oudere'}</button>}
      {cur?.kind === 'order' && <Drawer wide title={cur.name} sub={<>{!project && <Link to={`/projecten/${cur.project}`}>{cur.client ?? cur.project}</Link>}{!project && ' · '}{statusOf(cur.orders[0])[0]}</>} icon={icon} tone={tone} onClose={close}>
        <OrderPanel c={cur} form={form} setForm={setForm} a={a} save={save} setStatus={setStatus} />
      </Drawer>}
      {cur?.kind === 'partner' && <Drawer wide title={cur.po.partner} sub={partnerStatus(cur.po)[0]} icon="saw" tone={tone} onClose={close}>
        <div className="table-wrap"><table>
          <thead><tr><th>Leverancier</th><th>Wat</th><th>Status</th><th className="num">Bedrag</th></tr></thead>
          <tbody>{cur.subs.map((o) => <tr key={o.id}><td>{o.supplier}</td><td>{o.items_text ?? whatOf(o).main}</td><td>{subStatus(o)}</td><td className="num">{fmtEur(o.amount)}</td></tr>)}</tbody>
        </table></div>
      </Drawer>}
      {cur?.kind === 'pickup' && <Drawer title={cur.f.title} sub={cur.f.client_name} icon="box" tone={tone} onClose={close}><PointLines list={[cur.f]} a={a} /><div className="k-acts">{a.main(cur.f)}</div></Drawer>}
      {cur?.kind === 'loose' && <Drawer title={cur.card.big} sub={cur.card.client} icon={icon} tone={tone} onClose={close}><PointLines list={cur.card.items.map((x) => x.f)} a={a} /></Drawer>}
      {a.el}
    </>
  )
}

/** Alles over één leverancier in één project: wat er nieuw is, dan elke bestelling. */
function OrderPanel({ c, form, setForm, a, save, setStatus }: { c: OrderCard; form: string | null; setForm: (v: string | null) => void; a: ReturnType<typeof usePointActions>; save: (id: string, p: Partial<Order>) => Promise<boolean>; setStatus: (o: Order, st: string) => void }) {
  return (
    <>
      {c.news.length > 0 && <section className="k-news"><h3>Nieuw</h3><PointLines list={[...c.news].sort((x, y) => newsTitle(x).localeCompare(newsTitle(y)))} a={a} /></section>}
      {c.orders.map((o) => (
        <section key={o.id} className="op-order">
          {c.orders.length > 1 && <h3>{o.supplier}{o.reference ? ` ${o.reference}` : ''} <small className="muted">{statusOf(o)[0]}</small></h3>}
          {o.status === 'te bestellen' && (form === o.id
            ? <OrderedForm o={o} onCancel={() => setForm(null)} onSave={(pt) => { setForm(null); save(o.id, { status: 'besteld', ordered_at: o.ordered_at ?? today(), ...pt }) }} />
            : <button className="primary" onClick={() => setForm(o.id)}><Icon n="check" w={2.4} />Besteld</button>)}
          <OrderDetail o={o} onSave={(pt) => { save(o.id, pt) }} onStatus={(st) => setStatus(o, st)} />
        </section>
      ))}
    </>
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
    <div className="order-detail">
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
    </div>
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
  // de tekening kent het merk, gekocht wordt soms bij een andere winkel: dan hoort dit bij die bestelling
  const [via, setVia] = useState<string>('hier')
  const placed = usePlaced(o)
  const other = async () => { if (await markBought(o.id, via === 'heb' ? null : via)) onCancel() }
  const [f, setF] = useState({ delivery: how(o), pickup_by: o.pickup_by ?? '', reference: o.reference ?? '', expected_at: o.expected_at ?? '' })
  return (
    <form className="inko-form" onSubmit={(e) => { e.preventDefault(); if (via !== 'hier') { other(); return } onSave({ delivery: f.delivery, pickup_by: f.delivery === 'onderaannemer' ? (f.pickup_by.trim() || null) : null, reference: f.reference.trim() || null, expected_at: f.expected_at || null }) }}>
      <div className="inko-form-how">
        <span className="lbl">Waar gekocht?</span>
        <div className="seg inko-how" role="radiogroup" aria-label="Waar gekocht?">
          {[{ id: 'hier', label: /^\(?(onbekend|producent)\)?$/i.test(o.supplier) ? 'Nieuwe bestelling' : o.supplier }, ...placed, { id: 'heb', label: 'Heb ik al' }].map((x) => <button type="button" key={x.id} role="radio" aria-checked={via === x.id} className={via === x.id ? 'on' : ''} onClick={() => setVia(x.id)}>{x.label}</button>)}
        </div>
      </div>
      {via === 'hier' && <><div className="inko-form-how">
        <span className="lbl">Hoe komt het binnen?</span>
        <DeliveryPick value={f.delivery} onPick={(v) => setF({ ...f, delivery: v })} />
      </div>
      <div className="inko-form-fields">
        {f.delivery === 'onderaannemer' && <label>Welke onderaannemer<SubInput value={f.pickup_by} onChange={(v) => setF({ ...f, pickup_by: v })} /></label>}
        <label>Bestelnummer<input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder="als je het hebt" /></label>
        <label>{f.delivery === 'levering' ? 'Levering verwacht op' : 'Klaar om op te halen op'}<DateInput value={f.expected_at} onChange={(e) => setF({ ...f, expected_at: e.target.value })} /></label>
      </div></>}
      <div className="inko-form-acts">
        <button type="submit" className="primary">{via === 'hier' ? 'Bewaren als besteld' : 'Bewaren'}</button>
        <button type="button" onClick={onCancel}>Annuleren</button>
      </div>
    </form>
  )
}
/** De bestellingen van hetzelfde project die al geplaatst zijn (waar dit artikel ook bij kan zitten). */
function usePlaced(o: Order) {
  const s = useOrders()
  const l = (s.orders ?? []).filter((x) => x.project_code === o.project_code && x.id !== o.id && ['besteld', 'bevestigd', 'geleverd'].includes(x.status))
  return l.map((x) => ({ id: x.id, label: l.filter((y) => y.supplier === x.supplier).length > 1 && x.reference ? `${x.supplier} ${x.reference.split('/').pop()}` : x.supplier }))
}
async function markBought(order: string, via: string | null, line?: string) {
  const { error } = await supabase.rpc('order_mark_bought', { p_order: order, p_via: via, p_line: line ?? null })
  if (error) toast(error.message, 'err'); else { toast('Bewaard: komt niet meer bij Te bestellen'); reloadOrders() }
  return !error
}
type Bought = { id: number; description: string | null; order_id: string | null }
/** Artikels uit de tekening die bij deze bestelling zitten (order), of die je al had (project). Vanzelf herkend in de mails, of zelf gekozen. */
function BoughtLines({ order, project }: { order?: string; project?: string }) {
  const q = useQuery<Bought[]>(() => { const r = supabase.from('project_bought').select('id,description,order_id').eq('active', true); return (order ? r.eq('order_id', order) : r.eq('project_code', project!).is('order_id', null)).order('description') }, [order, project])
  const undo = async (b: Bought) => {
    const { error } = await supabase.rpc('project_bought_undo', { p_id: b.id })
    if (error) toast(error.message, 'err'); else { toast('Staat weer bij Te bestellen'); q.reload(); reloadOrders() }
  }
  if (!q.data?.length) return null
  return <section className="op-bought"><h4>{order ? 'Uit je tekening' : 'Heb ik al'}</h4><ul>{q.data.map((b) => <li key={b.id}><Icon n="check" w={2.4} /><span>{b.description}</span><button className="link small" onClick={() => undo(b)}>toch bestellen</button></li>)}</ul></section>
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
  const canStock = o.status === 'te bestellen'
  const placed = usePlaced(o)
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
                {canStock && <td><select className="op-pick" aria-label={`${l.description}: al gekocht?`} value="" onChange={(e) => { const v = e.target.value; if (v === 'stock') toStock(l); else if (v) markBought(o.id, v === 'heb' ? null : v, l.id).then((ok) => { if (ok) lines.reload() }) }}>
                  <option value="">Al gekocht?</option>{placed.map((x) => <option key={x.id} value={x.id}>bij {x.label}</option>)}<option value="heb">heb ik al</option><option value="stock">altijd op voorraad</option>
                </select></td>}</tr>
            ))}
          </tbody>
        </table>
      ) : <p className="small">{o.note ? o.note.replace(/^Uit mail:\s*/, '') : 'Geen artikellijst: een eigen bestelling. Zet wat het is bij Notitie.'}</p>}
      <BoughtLines order={o.id} />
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
