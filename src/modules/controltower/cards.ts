import type { IconName } from '../../core/icons'
import { isSystem } from '../../core/today'
import { cleanTitle, isoToday, type Flag } from './ControlTower'

/**
 * Van een punt (app_today) naar een kaart op het Overzicht: in welke tegel, groot = van wie (leverancier, klant, afzender), klein = wat.
 * Nieuwe soort punt = één case in `big`; zonder case komt de titel zelf op de kaart.
 */
export type CatKey = 'klant' | 'mails' | 'prijs' | 'bestellen' | 'ophalen' | 'betalen' | 'taken'
export const CATS: { key: CatKey; label: string; icon: IconName }[] = [
  { key: 'klant', label: 'Klant', icon: 'person' }, { key: 'mails', label: 'Mails', icon: 'mail' }, { key: 'prijs', label: 'Prijs', icon: 'tag' },
  { key: 'bestellen', label: 'Bestellen', icon: 'cart' }, { key: 'ophalen', label: 'Ophalen', icon: 'box' }, { key: 'betalen', label: 'Betalen', icon: 'euro' },
  { key: 'taken', label: 'Taken', icon: 'clip' }, // enkel zichtbaar als er een taak is die nergens anders bij hoort
]

export const catOf = (f: Flag): CatKey => {
  const byTheme: Record<string, CatKey> = { bestellingen: 'bestellen', facturen: 'betalen', klanten: 'klant' }
  switch (f.kind) {
    case 'ophalen': return 'ophalen'
    case 'bestelling': return f.title.startsWith('Ophalen') ? 'ophalen' : 'bestellen'
    case 'levertijd': case 'inkoop_docs': case 'partner': case 'partner_email': return 'bestellen'
    case 'mail_antwoord': return 'mails'
    case 'prijzen': case 'kosten': case 'optimalisatie': case 'stuklijst_fout': case 'stuklijst_opm': case 'leverancier': return 'prijs'
    case 'aankoopfactuur': case 'factuur': case 'nacalculatie': case 'regel': return 'betalen'
    case 'controle': return /^(Offerte|Klant)/.test(f.title) ? 'klant' : f.title.startsWith('Bestelling') ? 'bestellen' : 'betalen'
    case 'von_voorstel': return f.proposal_kind === 'mail' || f.proposal_kind === 'mail_reply' ? 'mails' : byTheme[f.category] ?? 'klant'
    case 'taak': case 'taak_buiten': return byTheme[f.category] ?? (f.project_code ? 'klant' : 'taken')
    default: return 'klant'
  }
}

/** Naam van een firma zonder rechtsvorm; een nummer dat achter de naam plakt gaat weg. */
export const shop = (s: string) => {
  let t = s.replace(/\s+\S*\d\S*$/, '').trim()
  for (let p = ''; p !== t;) { p = t; t = t.replace(/[\s,]+(b\.?v\.?(b\.?a\.?)?|n\.?v\.?|v\.?o\.?f\.?|gmbh|s\.?r\.?l\.?|belux|benelux|belgie|belgium|nederland|centres)\.?$/i, '').trim() }
  return t || s.trim()
}
export const supplierKey = (s: string) => shop(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
const euro = (s: string | null | undefined) => s?.match(/€\s?[\d.]+(,\d{2})?/)?.[0] ?? ''
const NODOC = /: geen project$/

/** [groot, klein] */
const big = (f: Flag): [string, string] => {
  const t = cleanTitle(f), n = t.match(/^\d+/)?.[0]
  const after = (re: RegExp, sub: string): [string, string] | null => { const m = t.match(re); return m ? [shop(m[1]), sub] : null }
  switch (f.kind) {
    case 'ophalen': return [f.title, f.detail ?? '']
    case 'bestelling': return after(/^Ophalen bij (.+)$/, 'ophalen') ?? after(/^Geleverd\? (.+)$/, 'geleverd?') ?? after(/^Komt te laat: (.+)$/, 'komt te laat') ?? after(/^Te laat.*?: (.+)$/, 'te laat besteld') ?? after(/^Bestellen bij (.+)$/, 'bestellen') ?? [t, '']
    case 'levertijd': return after(/^Levertijd onbekend: (.+)$/, 'levertijd?') ?? [t, '']
    case 'inkoop_docs': return [`${n ?? ''} documenten`.trim(), 'uit je mailbox']
    case 'prijzen': return [`${n ?? ''} prijzen`.trim(), 'ontbreken']
    case 'stuklijst_fout': return [`${n ?? ''} fouten`.trim(), 'stuklijst']
    case 'leverancier': return after(/^Prijzen (.+?) \d+ dagen oud$/, 'prijslijst te oud') ?? [t, '']
    case 'aankoopfactuur': { const m = t.match(/^(?:Betalen: )?(.+?)\s+(€\s?[\d.,]+)$/); return m ? [shop(m[1]), m[2]] : [t, ''] }
    case 'controle': return after(/^Aankoop: (.+?) mogelijk dubbel/, 'mogelijk dubbel') ?? after(/^Aankoop: (.+?) al \d+ dagen/, 'lang vervallen') ?? [f.client_name ?? t, f.client_name ? t : '']
    case 'mail_antwoord': {
      const i = t.indexOf(' – '), who = i > 0 ? t.slice(0, i) : t
      return [who.includes('@') ? who.split('@')[1].replace(/\.\w+$/, '') : shop(who), i > 0 ? t.slice(i + 3) : '']
    }
    case 'von_voorstel': {
      const p = f.proposal_title ?? t
      if (NODOC.test(p)) return [shop(p.replace(NODOC, '')), euro(f.proposal_summary)]
      const link = p.match(/^(.+?) koppelen aan \d+$/)
      if (link) return [shop(link[1]), `koppelen ${euro(f.proposal_summary)}`.trim()]
      const ord = p.match(/^Bestelling (.+?)(?: \(\d+\))? bijwerken$/) ?? p.match(/^Bestelling (.+?): toevoegen$/)
      if (ord) return [shop(ord[1]), p.endsWith('toevoegen') ? 'bestelling toevoegen' : /expected_at/.test(f.proposal_summary ?? '') ? 'nieuwe datum' : 'bestelling bijwerken']
      return [f.client_name ?? 'VON', p]
    }
    default: {
      const s = t.replace(/^Controle: /, '')
      if (f.client_name) return [f.client_name, s.endsWith(': ' + f.client_name) ? s.slice(0, -f.client_name.length - 2) : s]
      const i = s.indexOf(': ')
      return i >= 6 && i <= 45 ? [s.slice(0, i), s.slice(i + 2)] : s.length > 45 ? ['Taak', s] : [s, '']
    }
  }
}

export type Entry = { f: Flag; big: string; sub: string }
export type Card = { id: string; cat: CatKey; big: string; sub: string; client: string | null; due: string | null; late: boolean; items: Entry[]; general?: boolean }
const dueOf = (f: Flag) => {
  if (f.due_date) return f.due_date
  const m = f.kind === 'aankoopfactuur' ? f.detail?.match(/(\d\d)\/(\d\d)\/(\d{4})/) : null
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}

/** `known` = leveranciers met een bestelling (zo vindt een taak in vrije tekst haar leverancier); `perSupplier` = alles van één leverancier en project samen, ook mails. */
export function toCards(flags: Flag[], known: string[] = [], perSupplier = false): Card[] {
  const today = isoToday()
  const list = flags.filter((f) => f.prio < 3 && !isSystem(f)).map((f) => { const [b, s] = big(f); return { f, big: b, sub: s, cat: catOf(f), task: f.kind === 'taak' || f.kind === 'taak_buiten' } })
  // een taak in vrije tekst: staat er een bekende leverancier in, dan hoort ze bij die kaart
  const names = new Map<string, string>(known.map((n) => [supplierKey(n), n]))
  for (const x of list) if (!x.task && ['mails', 'bestellen', 'ophalen', 'betalen'].includes(x.cat) && x.f.kind !== 'inkoop_docs' && x.big.length >= 4 && x.big !== x.f.client_name && x.big !== 'VON') names.set(supplierKey(x.big), x.big)
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const by = new Map<string, Card>()
  for (const x of list) {
    if (x.task && (x.cat === 'bestellen' || x.cat === 'betalen')) {
      let at = Infinity
      const text = cleanTitle(x.f).replace(/^Controle: /, '')
      for (const n of names.values()) { const i = text.search(new RegExp(`(?<![\\p{L}\\p{N}])${esc(n)}(?![\\p{L}])`, 'iu')); if (i >= 0 && i < at) { at = i; x.big = n } }
      if (at < Infinity) x.sub = text
    }
    const nodoc = x.f.kind === 'von_voorstel' && NODOC.test(x.f.proposal_title ?? '')
    const g = x.big === 'Taak' ? 'los:' + x.f.ref : nodoc ? 'geenproject' : x.f.kind === 'leverancier' ? 'prijslijst' : x.cat === 'klant' ? (x.task ? 'taak:' + supplierKey(x.big) : x.f.kind + ':' + (x.f.ref ?? x.f.project_code ?? x.big)) : `${supplierKey(x.big)}:${x.cat === 'prijs' ? x.f.project_code ?? '' : ''}`
    const id = perSupplier && x.big !== 'Taak' ? `bestellen|${supplierKey(x.big)}` : `${x.cat}|${g}`, due = dueOf(x.f), late = x.f.prio === 1 || (!!due && due <= today)
    const c = by.get(id)
    if (c) { c.items.push({ f: x.f, big: x.big, sub: x.sub }); c.late ||= late; if (due && (!c.due || due < c.due)) c.due = due; if (c.client !== x.f.client_name) c.client = null }
    else by.set(id, { id, cat: x.cat, big: x.big, sub: x.sub, client: x.f.client_name, due, late, items: [{ f: x.f, big: x.big, sub: x.sub }], general: nodoc })
  }
  const WORD: Record<CatKey, string> = { klant: 'punten', mails: 'mails', prijs: 'punten', bestellen: 'punten', ophalen: 'pakjes', betalen: 'punten', taken: 'taken' }
  for (const c of by.values()) {
    const n = c.items.length
    if (n < 2) continue
    if (c.general) { c.big = `${n} documenten`; c.sub = 'algemene kosten'; c.client = null }
    else if (c.id === 'prijs|prijslijst') { c.big = `${n} prijslijsten`; c.sub = 'te oud' }
    else {
      const inv = c.items.find((e) => e.f.kind === 'aankoopfactuur')
      c.sub = perSupplier ? `${n} punten` : inv ? `${inv.sub}, nakijken` : c.items.every((e) => e.sub === c.items[0].sub) ? `${c.items[0].sub} (${n})` : `${n} ${c.items.every((e) => e.f.kind.startsWith('taak')) ? 'taken' : WORD[c.cat]}`
    }
  }
  return [...by.values()].sort((a, b) => Number(b.late) - Number(a.late) || (a.due ?? '9').localeCompare(b.due ?? '9'))
}
