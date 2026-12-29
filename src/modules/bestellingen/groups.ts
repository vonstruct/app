import type { TileItem } from '../../core/kit'
import { cleanTitle, type Flag } from '../controltower/ControlTower'
import { catOf, shop, supplierKey, toCards, type Card } from '../controltower/cards'
import type { Delivery, Order, PartnerOrder } from './store'

/**
 * Elk ding één keer (29/12/2026): één kaart per leverancier, per project en per stand. Alles wat daarover binnenkomt (mails, documenten,
 * voorstellen van VON, taken van de agents) hangt aan die kaart (`news`) en staat nergens anders. Wat bij geen bestelling hoort,
 * wordt één kaart per leverancier bij "Nakijken". Gebruikt door Bestellen, de projectpagina, het Overzicht en Mails (dezelfde telling).
 */
export type Rubriek = 'bestellen' | 'onderweg' | 'ophalen' | 'binnen' | 'nakijken'
export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' })
export const how = (o: Order): Delivery => o.delivery ?? 'levering'
export const picker = (o: Order) => (how(o) === 'klant' ? 'Klant' : how(o) === 'onderaannemer' ? (o.pickup_by || 'Onderaannemer') : '')
const gone = (o: Order) => o.status === 'geannuleerd' || o.urgency === 'vervallen'
const rubOf = (o: Order): Rubriek => (o.status === 'te bestellen' ? 'bestellen' : o.status === 'geleverd' || gone(o) ? 'binnen' : how(o) === 'ophalen' ? 'ophalen' : 'onderweg')

/** [tekst, bad | warn | ok | muted | ''] */
export const statusOf = (o: Order): [string, string] => {
  if (o.status === 'geannuleerd') return ['Geannuleerd', 'muted']
  if (o.urgency === 'vervallen') return ['Niet meer nodig', 'muted']
  if (o.status === 'te bestellen') return ({ 'te laat': ['Te laat', 'bad'], 'nu bestellen': ['Nu bestellen', 'warn'], 'levertijd onbekend': ['Levertijd onbekend', 'warn'] } as Record<string, [string, string]>)[o.urgency] ?? ['Te bestellen', '']
  if (o.status === 'geleverd') return [how(o) === 'levering' ? 'Binnen' : how(o) === 'ophalen' ? 'Opgehaald' : `${picker(o)} heeft opgehaald`, 'ok']
  if (o.urgency === 'komt te laat') return ['Komt te laat', 'bad']
  if (how(o) === 'ophalen') return o.urgency === 'op te halen' ? [o.expected_at && o.expected_at <= today() ? 'Ligt klaar' : 'Nu ophalen', 'warn'] : [o.urgency === 'tijdens plaatsing' ? 'Ophalen tijdens plaatsing' : 'Later ophalen', '']
  if (how(o) !== 'levering') return [`${picker(o)} haalt op`, '']
  if (o.urgency === 'tijdens plaatsing') return ['Komt tijdens plaatsing', '']
  if (o.urgency === 'levering te laat') return ['Geleverd?', 'bad']
  if (o.shipped_at) return ['Verzonden', '']
  return [o.status === 'besteld' ? 'Besteld' : 'Bevestigd', '']
}
export const partnerStatus = (po: PartnerOrder): [string, string] => {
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
/**
 * Wat er besteld is: de artikels zelf (app_orders.items_text, duurste eerst); uit een mail zonder artikellijnen: de artikels uit de mail (niet het onderwerp).
 */
export const whatOf = (o: Order): { main: string; sub: string } => {
  const cats = (o.categories ?? []).join(', ')
  const extra = o.note?.startsWith('Aanvulling') ? 'aanvulling (kwam er later bij)' : ''
  if (o.n_lines > 0) return { main: o.items_text || cats || 'artikels', sub: [cats, `${o.n_lines} ${o.n_lines === 1 ? 'artikel' : 'artikels'}`, extra].filter(Boolean).join(' · ') }
  const parts = (o.note ?? '').replace(/^Uit mail:\s*/, '').split(' · ').map((x) => x.trim()).filter(Boolean)
  const main = (parts.length > 1 ? parts.slice(1).join(' · ') : cats || parts[0]) || 'eigen bestelling'
  return { main, sub: main !== cats ? cats : '' }
}

export type OrderCard = { id: string; kind: 'order'; rub: Rubriek; name: string; project: string; client: string | null; orders: Order[]; date: string | null; bad: boolean; amount: number | null; news: Flag[] }
export type PartnerCard = { id: string; kind: 'partner'; rub: 'onderweg' | 'ophalen'; po: PartnerOrder; subs: Order[]; client: string | null; bad: boolean; date: string | null; amount: number }
export type PickupCard = { id: string; kind: 'pickup'; rub: 'ophalen'; f: Flag }
export type LooseCard = { id: string; kind: 'loose'; rub: 'nakijken'; card: Card }
export type AnyCard = OrderCard | PartnerCard | PickupCard | LooseCard

const UNKNOWN = /^\(?(onbekend|producent)\)?$/i
const same = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a)))
const dateOf = (o: Order, r: Rubriek) => (r === 'bestellen' ? o.order_by ?? o.needed_by : r === 'binnen' ? o.delivered_at : o.expected_at ?? o.needed_by)
const since = () => new Date(Date.now() - 14 * 864e5).toLocaleDateString('sv-SE')
/** punten die enkel de stand van een bestelling herhalen: die staat al op de kaart zelf */
const ECHO = new Set(['bestelling', 'levertijd', 'inkoop_docs'])
const isGeneral = (f: Flag) => f.kind === 'von_voorstel' && /: geen project$/.test(f.proposal_title ?? '')

export type Bundle = { cards: AnyCard[]; /** punten die al op een kaart van Bestellen staan */ used: Set<Flag> }
export function bundle(orders: Order[], partners: PartnerOrder[], flags: Flag[], opts: { project?: string; old?: boolean } = {}): Bundle {
  const mine = <T extends { project_code: string | null }>(l: T[]) => (opts.project ? l.filter((x) => x.project_code === opts.project) : l)
  const groups = new Map<string, OrderCard>()
  for (const o of mine(orders)) {
    const rub = rubOf(o)
    // via de partner: hoort bij zijn productie; tenzij die nog niet doorgegeven is en jij het zelf al bestelde
    if (o.via_partner && (rub === 'bestellen' || partners.some((p) => p.project_code === o.project_code && p.status === 'doorgegeven'))) continue
    if (rub === 'binnen' && !opts.old && (gone(o) || (o.delivered_at ?? '') < since())) continue
    const key = UNKNOWN.test(o.supplier.trim()) ? '?' : supplierKey(o.supplier)
    const hit = [...groups.values()].find((g) => g.project === o.project_code && g.rub === rub && (g.id.split('|')[2] === key || (key !== '?' && same(g.id.split('|')[2], key))))
    const bad = statusOf(o)[1] === 'bad', date = dateOf(o, rub)
    if (hit) { hit.orders.push(o); hit.bad ||= bad; if (date && (!hit.date || date < hit.date)) hit.date = date; if (o.amount != null) hit.amount = (hit.amount ?? 0) + Number(o.amount) }
    else { const id = `${o.project_code}|${rub}|${key}`; groups.set(id, { id, kind: 'order', rub, name: key === '?' ? 'Leverancier onbekend' : shop(o.supplier), project: o.project_code, client: o.client_name, orders: [o], date, bad, amount: o.amount == null ? null : Number(o.amount), news: [] }) }
  }
  const list = [...groups.values()], used = new Set<Flag>(), rest: Flag[] = [], pickups: PickupCard[] = []
  const names = [...new Set([...orders.map((o) => shop(o.supplier)), ...flags.filter((f) => f.kind === 'ophalen').map((f) => shop(f.title))].filter((n) => n.length >= 4 && !UNKNOWN.test(n)))]
  // elk punt over een leverancier: van wie is het, en bij welke bestelling van dat project hoort het
  for (const c of toCards(mine(flags), names)) for (const { f, big } of c.items) {
    const cat = catOf(f)
    if (ECHO.has(f.kind) || (f.kind === 'partner' && partners.some((p) => p.project_code === f.project_code && p.status === 'doorgegeven'))) { used.add(f); continue }
    if (f.kind === 'partner' || f.kind === 'partner_email') continue
    if (f.kind === 'ophalen') {
      used.add(f)
      // hetzelfde pakje als een bestelling die je ophaalt: één kaart
      const same1 = list.find((g) => g.rub === 'ophalen' && g.project === f.project_code && same(supplierKey(g.name), supplierKey(f.title)))
      if (same1) same1.news.push(f); else pickups.push({ id: 'pk' + f.ref, kind: 'pickup', rub: 'ophalen', f })
      continue
    }
    const k = supplierKey(big), known = names.some((n) => same(supplierKey(n), k))
    if (isGeneral(f) || !(cat === 'bestellen' || (cat === 'mails' && known))) continue
    used.add(f)
    const own = list.filter((g) => g.project === f.project_code && g.rub !== 'binnen' && same(supplierKey(g.name), k))
    const g = own.find((x) => x.rub !== 'bestellen') ?? own[0]
    if (g) g.news.push(f); else rest.push(f)
  }
  const loose = toCards(rest, names, true).map((card): LooseCard => ({ id: 'l' + card.id, kind: 'loose', rub: 'nakijken', card }))
  const pcs = mine(partners).filter((po) => !po.picked_up_at).map((po): PartnerCard => {
    const subs = orders.filter((o) => o.via_partner && o.project_code === po.project_code && o.ordered_by === po.partner && !gone(o))
    return { id: `p${po.project_code}${po.partner}`, kind: 'partner', rub: po.ready_at ? 'ophalen' : 'onderweg', po, subs, client: subs[0]?.client_name ?? null, bad: partnerStatus(po)[1] === 'bad', date: po.pickup_date, amount: subs.reduce((t, o) => t + Number(o.amount ?? 0), 0) }
  }).filter((x) => x.po.status === 'doorgegeven')
  const rank = (c: AnyCard) => (c.kind === 'order' || c.kind === 'partner' ? (c.bad ? 0 : c.kind === 'order' && c.news.length ? 1 : 2) : 1)
  const when = (c: AnyCard) => (c.kind === 'pickup' ? c.f.due_date : c.kind === 'loose' ? c.card.due : c.date) ?? '9'
  return { used, cards: [...list, ...pcs, ...pickups, ...loose].sort((a, b) => rank(a) - rank(b) || (a.rub === 'binnen' ? when(b).localeCompare(when(a)) : when(a).localeCompare(when(b)))) }
}

export const isLate = (c: AnyCard) => (c.kind === 'pickup' ? !!c.f.due_date && c.f.due_date <= today() : c.kind === 'loose' ? c.card.late : c.rub !== 'binnen' && (c.bad || (c.kind === 'order' && c.rub !== 'bestellen' && !!c.orders.some((o) => o.expected_at && o.expected_at <= today() && !['geleverd'].includes(o.status) && how(o) === 'levering'))))
/** De tegels van Bestellen met hun telling. */
export function orderTiles(cards: AnyCard[], docs = 0): TileItem<Rubriek>[] {
  const of = (r: Rubriek) => { const l = cards.filter((c) => c.rub === r); return { n: l.length, late: l.some(isLate) } }
  const nk = of('nakijken')
  return [
    { key: 'bestellen', label: 'Te bestellen', icon: 'cart', tone: 'bestellen', ...of('bestellen') },
    { key: 'onderweg', label: 'Onderweg', icon: 'truck', tone: 'mails', ...of('onderweg') },
    { key: 'ophalen', label: 'Ophalen', icon: 'box', tone: 'ophalen', ...of('ophalen') },
    { key: 'binnen', label: 'Binnen', icon: 'check', tone: 'taken' },
    { key: 'nakijken', label: 'Nakijken', icon: 'eye', tone: 'prijs', n: nk.n + (docs ? 1 : 0), late: nk.late },
  ]
}
export const firstTile = (t: TileItem<Rubriek>[]) => (t.find((x) => x.late) ?? t.find((x) => x.n) ?? t[0]).key
export const newsTitle = (f: Flag) => (f.kind === 'von_voorstel' ? f.proposal_title ?? cleanTitle(f) : cleanTitle(f))
