import { useEffect, useState } from 'react'
import logo from '../assets/vonstruct-logo.webp'
import { supabase } from './supabase'
import { Icon } from './icons'
import { QuoteDoc, initialChoice, lineAmount, lineOn, quoteTotals, toggleChoice, type Company, type QDoc, type QLine, type QSignature } from './QuoteDoc'

/** Klantenbrochure (zonder prijzen): renders, kasten, materialen met publieke naam/decorbeeld/onderhoud, lades, toestellen. Data = RPC brochure_data(code).
 * Renders = gerenderde aanzichten uit de Exposé van het tekenprogramma; kastbeelden en kleuren worden bij elke upload getekend (31/12/2026). */
export type Brochure = {
  project_code: string; title: string | null; intro: string | null; client: string | null; published: boolean; company: Company
  renders: { title: string; path: string }[]
  cabinets: { name: string; width: number; depth: number; height: number; image: string | null; text: string | null }[]
  materials: { name: string; family: string | null; description: string | null; care: string | null; image: string | null; technical: string; worktop?: boolean }[]
  drawers: Drawers | null
  appliances: Product[]
}
export type Product = { id: number | null; kind: string; title: string; match: string; lines?: string[]; used?: boolean; description: string | null; specs?: [string, string][]; raw_specs?: string | null; image?: string | null; photo?: boolean; built_in?: boolean; url?: string | null; doc?: string | null; power_w?: number | null }
export type Drawers = { n: number; buiten?: number; binnen?: number; brands: string | null; images?: { kast?: string; buiten?: string; binnen?: string }; title?: string | null; description?: string | null; specs?: [string, string][] }
/** Beelden uit de tekening zelf (RPC brochure_drawing): renders per standpunt en vooraanzichten met maten, dicht en open. */
export type Drawing = {
  views: { title: string; path: string; hidden: boolean }[]
  walls: { title: string; width: number; height: number; closed: string; open: string; hidden: boolean }[]
  own: boolean; status?: string | null; message?: string | null; file?: string | null; saved_at?: string | null
}
/** Offerte bij de presentatie (RPC brochure_offer): zelfde regels als de echte offerte, met rubriek. mode = welke prijzen de klant ziet. */
export type OLine = QLine & { chapter: string; note?: 'info' | 'bespreken' | 'inbegrepen' | null }
export type OQuote = QDoc & { id: string; status: string; lines: OLine[]; company: Company | null; btw6?: string | null; signature?: QSignature | null }
export type Offer = { mode: 'geen' | 'totaal' | 'rubriek'; quote: OQuote | null }
type L = 'nl' | 'en' | 'de'
const CH = ['kasten', 'lades', 'werkblad', 'toestel', 'sanitair', 'overig', 'dienst'] as const
const O = {
  nl: { ch: { kasten: 'Kasten en fronten', lades: 'Lades', werkblad: 'Werkblad', toestel: 'Toestellen', sanitair: 'Sanitair', overig: 'Extra', dienst: 'Ontwerp, plaatsing en transport' } as Record<string, string>, excl: 'excl. btw', incl: 'incl. btw', bespreken: 'apart af te spreken', inbegrepen: 'inbegrepen', choose: 'Maak je keuze', add: 'Optioneel', chosen: 'Gekozen', pick: 'Kies deze', on: 'Toegevoegd', off: 'Toevoegen', over: 'Overzicht', sum: 'Totaal excl. btw', vat: (r: number) => `Btw ${r} %`, total: 'Totaal incl. btw', yours: 'Jouw totaal', sign: 'Naar ondertekenen', full: (n: string) => `Volledige offerte ${n} met alle regels en voorwaarden`, know: { included: 'Inbegrepen', excluded: 'Niet inbegrepen', planning: 'Planning', payment: 'Betaling', warranty: 'Garantie' } as Record<string, string>, same: 'zelfde prijs' },
  en: { ch: { kasten: 'Cabinets and fronts', lades: 'Drawers', werkblad: 'Worktop', toestel: 'Appliances', sanitair: 'Sanitary', overig: 'Extra', dienst: 'Design, installation and transport' } as Record<string, string>, excl: 'excl. VAT', incl: 'incl. VAT', bespreken: 'to be agreed separately', inbegrepen: 'included', choose: 'Make your choice', add: 'Optional', chosen: 'Chosen', pick: 'Choose this', on: 'Added', off: 'Add', over: 'Overview', sum: 'Total excl. VAT', vat: (r: number) => `VAT ${r} %`, total: 'Total incl. VAT', yours: 'Your total', sign: 'Go to signing', full: (n: string) => `Full quotation ${n} with all lines and terms`, know: { included: 'Included', excluded: 'Not included', planning: 'Planning', payment: 'Payment', warranty: 'Warranty' } as Record<string, string>, same: 'same price' },
  de: { ch: { kasten: 'Schränke und Fronten', lades: 'Schubladen', werkblad: 'Arbeitsplatte', toestel: 'Geräte', sanitair: 'Sanitär', overig: 'Extra', dienst: 'Entwurf, Montage und Transport' } as Record<string, string>, excl: 'exkl. MwSt.', incl: 'inkl. MwSt.', bespreken: 'separat zu vereinbaren', inbegrepen: 'inbegriffen', choose: 'Treffen Sie Ihre Wahl', add: 'Optional', chosen: 'Gewählt', pick: 'Dieses wählen', on: 'Hinzugefügt', off: 'Hinzufügen', over: 'Übersicht', sum: 'Summe exkl. MwSt.', vat: (r: number) => `MwSt. ${r} %`, total: 'Gesamt inkl. MwSt.', yours: 'Ihr Gesamtbetrag', sign: 'Zur Unterschrift', full: (n: string) => `Vollständiges Angebot ${n} mit allen Positionen und Bedingungen`, know: { included: 'Inbegriffen', excluded: 'Nicht inbegriffen', planning: 'Planung', payment: 'Zahlung', warranty: 'Garantie' } as Record<string, string>, same: 'gleicher Preis' },
}
const money = (v: number, l: L) => '€ ' + v.toLocaleString(l === 'de' ? 'de-DE' : l === 'en' ? 'en-GB' : 'nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
const T = {
  nl: { doc: 'Jouw ontwerp', for: 'voor', views: 'Jouw ruimte', walls: 'Maten en binnenkant', prov: 'Voorlopige maten in mm. De eindmaten volgen na de opmeting.', closed: 'Dicht', open: 'Open', cab: 'De kasten', mat: 'Materialen', top: 'Werkblad', care: 'Onderhoud', drawers: 'Lades', nDrawers: (n: number) => `${n} lades met zachte sluiting`, app: 'Toestellen en sanitair', outer: 'Buitenlade', inner: 'Binnenlade', outerT: 'Met het front van je keuken. Je trekt ze rechtstreeks open.', innerT: 'Zit achter een deur. Zo blijft de voorkant rustig en benut je de volle hoogte.', used: 'Tweedehands', builtIn: 'Zit achter het front van je keuken', sheet: 'Technische fiche', more: 'Meer info', dims: 'B × D × H' },
  en: { doc: 'Your design', for: 'for', views: 'Your space', walls: 'Dimensions and interior', prov: 'Provisional dimensions in mm. Final dimensions follow after the site survey.', closed: 'Closed', open: 'Open', cab: 'The cabinets', mat: 'Materials', top: 'Worktop', care: 'Care', drawers: 'Drawers', nDrawers: (n: number) => `${n} soft-close drawers`, app: 'Appliances and sanitary', outer: 'Drawer with front', inner: 'Inner drawer', outerT: 'With the front of your kitchen. Opens directly.', innerT: 'Sits behind a door, so the front stays calm and the full height is used.', used: 'Second-hand', builtIn: 'Hidden behind your kitchen front', sheet: 'Technical sheet', more: 'More info', dims: 'W × D × H' },
  de: { doc: 'Ihr Entwurf', for: 'für', views: 'Ihr Raum', walls: 'Maße und Innenansicht', prov: 'Vorläufige Maße in mm. Die endgültigen Maße folgen nach dem Aufmaß.', closed: 'Geschlossen', open: 'Offen', cab: 'Die Schränke', mat: 'Materialien', top: 'Arbeitsplatte', care: 'Pflege', drawers: 'Schubladen', nDrawers: (n: number) => `${n} Schubladen mit Soft-Close`, app: 'Geräte und Sanitär', outer: 'Schublade mit Front', inner: 'Innenschublade', outerT: 'Mit der Front Ihrer Küche. Öffnet direkt.', innerT: 'Liegt hinter einer Tür. So bleibt die Front ruhig und die volle Höhe wird genutzt.', used: 'Gebraucht', builtIn: 'Hinter der Küchenfront verborgen', sheet: 'Technisches Datenblatt', more: 'Mehr Infos', dims: 'B × T × H' },
}

export function Img({ path, alt, className }: { path: string; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(path.startsWith('http') ? path : null)
  useEffect(() => { if (!path.startsWith('http')) supabase.storage.from('project-uploads').createSignedUrl(path, 3600).then(({ data }) => setUrl(data?.signedUrl ?? null)) }, [path])
  return url ? <img src={url} alt={alt} className={className} /> : <div className={(className ?? '') + ' bro-ph'} />
}

function Specs({ rows }: { rows?: [string, string][] }) {
  if (!rows?.length) return null
  return <dl className="bro-specs">{rows.map(([k, v], i) => <div key={i}>{k && <dt>{k}</dt>}<dd>{v}</dd></div>)}</dl>
}
/** Lades: uitleg + kast met open lades, daaronder buiten- en binnenlade elk met een eigen beeld. */
function DrawerPart({ d, t }: { d: Drawers; t: (typeof T)[L] }) {
  const kinds = ([['buiten', d.buiten, t.outer, t.outerT], ['binnen', d.binnen, t.inner, t.innerT]] as const).filter(([, n]) => n)
  return <>
    <section className="bro-prod big">
      {d.images?.kast && <figure><Img path={d.images.kast} alt={t.drawers} /></figure>}
      <div><h3>{d.title ?? d.brands ?? t.nDrawers(d.n)}</h3><p>{d.description ?? t.nDrawers(d.n)}</p><Specs rows={d.specs} /></div>
    </section>
    {kinds.length > 0 && <div className="bro-two">{kinds.map(([k, n, name, text]) => (
      <figure key={k}>{d.images?.[k] && <Img path={d.images[k]!} alt={name} />}<figcaption><b>{n} × {name}</b><span>{text}</span></figcaption></figure>
    ))}</div>}
  </>
}

type Ctx = { lang: L; mode: Offer['mode']; lines: OLine[]; choice: Set<string> | null; items: Product[]; toggle?: (l: OLine) => void }
const cents = (v: number) => Math.round(v * 100) / 100
const sumOf = (ls: OLine[], choice: Set<string> | null) => cents(ls.filter((l) => lineOn(l, choice)).reduce((a, l) => a + lineAmount(l), 0))
/** Rubriek van een regel: volgens de database, anders de soort van het product; een keuzegroep blijft samen. */
function chapterOf(l: OLine, all: OLine[], items: Product[]) {
  const one = (x: OLine) => x.chapter !== 'overig' ? x.chapter : (items.find((i) => i.lines?.includes(x.title))?.kind ?? 'overig')
  if (l.opt_kind !== 'keuze') return one(l)
  return all.filter((x) => x.opt_kind === 'keuze' && (x.opt_group ?? '') === (l.opt_group ?? '')).map(one).find((k) => k !== 'overig') ?? 'overig'
}

function ProductCard({ a, t, children, dim }: { a: Product; t: (typeof T)[L]; children?: React.ReactNode; dim?: boolean }) {
  return (
    <section className={'bro-prod' + (dim ? ' dim' : '')}>
      {a.image ? <figure className={a.photo ? 'photo' : ''}><Img path={a.image} alt={a.title} />{a.built_in && !a.photo && <figcaption>{t.builtIn}</figcaption>}</figure> : <div className="bro-noimg"><Icon n={a.kind === 'sanitair' ? 'drop' : 'oven'} /></div>}
      <div>
        <h3>{a.title}{a.used && <small>{t.used}</small>}</h3>
        {a.description && <p>{a.description}</p>}
        <Specs rows={a.specs} />
        {(a.doc || a.url) && /^https?:/.test(a.doc ?? a.url ?? '') && <a className="bro-doc" href={a.doc ?? a.url!} target="_blank" rel="noreferrer"><Icon n={a.doc ? 'doc' : 'link'} />{a.doc ? t.sheet : t.more}</a>}
        {children}
      </div>
    </section>
  )
}

/** Prijs van een regel: per rubriek het bedrag, bij een keuze ook het verschil met wat nu gekozen is. */
function LinePrice({ l, c }: { l: OLine; c: Ctx }) {
  const o = O[c.lang], on = lineOn(l, c.choice), amt = lineAmount(l)
  if (l.note === 'info') return null
  if (l.note) return <b className="bro-pr">{o[l.note]}</b>
  let diff: string | null = null
  if (l.opt_kind === 'keuze' && !on) {
    const now = c.lines.find((x) => x.opt_kind === 'keuze' && (x.opt_group ?? '') === (l.opt_group ?? '') && lineOn(x, c.choice))
    const d = cents(amt - (now ? lineAmount(now) : 0))
    diff = d === 0 ? o.same : (d > 0 ? '+ ' : '− ') + money(Math.abs(d), c.lang)
  } else if (l.opt_kind === 'optie' && !on) diff = '+ ' + money(amt, c.lang)
  if (c.mode === 'rubriek') return <b className="bro-pr">{l.opt_kind === 'optie' && !on ? null : money(amt, c.lang)}{diff && <small>{diff}</small>}</b>
  return diff ? <b className="bro-pr"><small>{diff}</small></b> : null
}
function PickButton({ l, c }: { l: OLine; c: Ctx }) {
  if (!l.opt_kind) return null
  const o = O[c.lang], on = lineOn(l, c.choice), one = l.opt_kind === 'keuze'
  const label = one ? (on ? o.chosen : o.pick) : (on ? o.on : o.off)
  if (!c.toggle) return on ? <span className="bro-pickbtn on"><Icon n="check" />{label}</span> : null
  return <button type="button" className={'bro-pickbtn' + (on ? ' on' : '')} role={one ? 'radio' : 'checkbox'} aria-checked={on} aria-label={`${label}: ${l.title}`} onClick={() => c.toggle!(l)}><Icon n={on ? 'check' : 'plus'} />{label}</button>
}
function OfferLine({ l, c, t }: { l: OLine; c: Ctx; t: (typeof T)[L] }) {
  const a = c.items.find((i) => i.lines?.includes(l.title)), on = lineOn(l, c.choice)
  const foot = <div className="bro-act"><PickButton l={l} c={c} /><LinePrice l={l} c={c} /></div>
  if (a) return <ProductCard a={{ ...a, title: l.opt_kind && a.lines!.length > 1 ? l.title : a.title }} t={t} dim={!!l.opt_kind && !on}>{foot}</ProductCard>
  return (
    <div className={'bro-line' + (l.opt_kind && !on ? ' dim' : '')}>
      <div><b>{Number(l.qty) > 1 && l.note !== 'info' ? `${Number(l.qty)} × ` : ''}{l.title}</b>{l.description && <p>{l.description}</p>}</div>
      {foot}
    </div>
  )
}
/** Regels van één rubriek: vaste regels, dan opties, dan per keuzegroep een kader "Maak je keuze". */
function OfferLines({ ls, c, t }: { ls: OLine[]; c: Ctx; t: (typeof T)[L] }) {
  const o = O[c.lang]
  // na ondertekenen of zonder keuze: enkel wat gekozen is
  const shown = c.toggle ? ls : ls.filter((l) => lineOn(l, c.choice))
  const done = new Set<string>()
  return <div className="bro-prods">{shown.map((l, i) => {
    if (l.opt_kind !== 'keuze' || !c.toggle) return <OfferLine key={l.id ?? i} l={l} c={c} t={t} />
    const g = l.opt_group ?? ''
    if (done.has(g)) return null
    done.add(g)
    return <section key={'g' + g} className="bro-choice" role="radiogroup" aria-label={g || o.choose}><h3>{o.choose}{g ? ': ' + g : ''}</h3>{shown.filter((x) => x.opt_kind === 'keuze' && (x.opt_group ?? '') === g).map((x) => <OfferLine key={x.id} l={x} c={c} t={t} />)}</section>
  })}</div>
}

/** Presentatie: beelden, maten en per rubriek uitleg. Met offerte (mode ≠ geen): prijs per rubriek of enkel het totaal, keuzes en overzicht.
 *  footer = ondertekenen (portaal) of proef (beheer). */
export function BrochureDoc({ b, drawing, offer, lang = 'nl', live = false, choice: outer, onChoice, footer }: {
  b: Brochure; drawing?: Drawing | null; offer?: Offer | null; lang?: L; live?: boolean; choice?: Set<string>; onChoice?: (c: Set<string>) => void; footer?: React.ReactNode
}) {
  const t = T[lang], o = O[lang]
  // eigen opgeladen beelden gaan voor op de automatische renders
  const views = b.renders.length ? b.renders : (drawing?.views ?? []).filter((v) => !v.hidden)
  const walls = (drawing?.walls ?? []).filter((w) => !w.hidden)
  const hero = views[0]
  const q = offer && offer.mode !== 'geen' ? offer.quote : null
  const lines = q?.lines ?? []
  const choice = q && live ? outer ?? initialChoice(lines) : null
  const c: Ctx = { lang, mode: offer?.mode ?? 'geen', lines, choice, items: b.appliances, toggle: q && live && onChoice ? (l) => onChoice(toggleChoice(lines, choice!, l)) : undefined }
  const by = Object.fromEntries(CH.map((k) => [k, lines.filter((l) => chapterOf(l, lines, b.appliances) === k)])) as Record<string, OLine[]>
  const used = new Set(lines.map((l) => l.title))
  const rest = (kind: string) => b.appliances.filter((a) => (a.kind === 'sanitair' ? 'sanitair' : 'toestel') === kind && !(a.lines ?? []).some((x) => used.has(x)))
  const mats = (top: boolean) => b.materials.filter((m) => !!m.worktop === top)
  const has: Record<string, boolean> = { kasten: b.cabinets.length > 0 || mats(false).length > 0, lades: !!b.drawers && b.drawers.n > 0, werkblad: mats(true).length > 0, toestel: rest('toestel').length > 0, sanitair: rest('sanitair').length > 0 }
  const chapters = CH.filter((k) => has[k] || by[k].length)
  const tot = quoteTotals(lines, choice)
  const matGrid = (list: Brochure['materials']) => list.length > 0 && (
    <div className="bro-mats">
      {list.map((m, i) => (
        <div key={i} className="bro-mat">
          {m.image ? <Img path={m.image} alt={m.name} /> : <div className="bro-swatch" />}
          <div><b>{m.name}</b>{m.family && <small>{m.family}</small>}{m.description && <p>{m.description}</p>}{m.care && <p><i>{t.care}:</i> {m.care}</p>}</div>
        </div>
      ))}
    </div>
  )
  const body = (k: string) => {
    if (k === 'kasten') return <>
      {b.cabinets.length > 0 && <div className="bro-grid">
        {b.cabinets.map((x, i) => (
          <div key={i} className="bro-card">
            {x.image ? <Img path={x.image} alt={x.name} /> : <div className="bro-box" style={{ aspectRatio: `${Math.max(x.width, 200)} / ${Math.max(x.height, 200)}` }} />}
            <b>{x.name}</b><small>{t.dims}: {x.width} × {x.depth} × {x.height} mm</small>{x.text && <small>{x.text}</small>}
          </div>
        ))}
      </div>}
      {mats(false).length > 0 && <h3 className="bro-sub">{t.mat}</h3>}{matGrid(mats(false))}
    </>
    if (k === 'lades') return b.drawers && b.drawers.n > 0 ? <DrawerPart d={b.drawers} t={t} /> : null
    if (k === 'werkblad') return matGrid(mats(true))
    return null
  }
  const know = (['included', 'excluded', 'planning', 'payment', 'warranty'] as const).filter((k) => q?.[k])
  return (
    <article className={'qdoc bro' + (q ? ' priced' : '')}>
      <header className="bro-cover">
        {hero && <Img path={hero.path} alt={hero.title} className="bro-hero" />}
        <div className="bro-cover-text">
          <img src={logo} alt="Vonstruct" className="qdoc-logo" />
          <h1>{t.doc}</h1>
          <p>{b.title}{b.client ? ` · ${t.for} ${b.client}` : ''}</p>
        </div>
      </header>
      <nav className="bro-nav" aria-label={o.over}>{chapters.map((k) => <button key={k} type="button" onClick={() => go('bro-' + k)}>{o.ch[k]}</button>)}{q && <button type="button" onClick={() => go('bro-overzicht')}>{o.over}</button>}</nav>
      {b.intro && <p className="qdoc-text bro-intro">{b.intro}</p>}
      {views.length > 0 && <>
        <h2 className="bro-h">{t.views}</h2>
        <div className="bro-gallery">{views.map((r) => <Img key={r.path} path={r.path} alt={r.title} />)}</div>
      </>}
      {walls.length > 0 && <>
        <h2 className="bro-h">{t.walls}</h2>
        <p className="bro-note">{t.prov}</p>
        {walls.map((w) => (
          <div key={w.title} className={'bro-wall' + (w.width / w.height > 1.5 ? ' wide' : '')}>
            <figure><Img path={w.closed} alt={`${w.title}, ${t.closed}`} /><figcaption>{t.closed}</figcaption></figure>
            <figure><Img path={w.open} alt={`${w.title}, ${t.open}`} /><figcaption>{t.open}</figcaption></figure>
          </div>
        ))}
      </>}
      {chapters.map((k) => (
        <section key={k} id={'bro-' + k} className="bro-ch">
          <h2 className="bro-h"><span>{o.ch[k]}</span>{c.mode === 'rubriek' && by[k].length > 0 && <b>{money(sumOf(by[k], choice), lang)}<small>{o.excl}</small></b>}</h2>
          {body(k)}
          {by[k].length > 0 && <OfferLines ls={by[k]} c={c} t={t} />}
          {(k === 'toestel' || k === 'sanitair') && rest(k).length > 0 && <div className="bro-prods more">{rest(k).map((a, i) => <ProductCard key={i} a={a} t={t} />)}</div>}
        </section>
      ))}
      {q && (
        <section id="bro-overzicht" className="bro-ch">
          <h2 className="bro-h"><span>{o.over}</span></h2>
          <table className="bro-over"><tbody>
            {c.mode === 'rubriek' && CH.filter((k) => by[k].length).map((k) => <tr key={k}><td>{o.ch[k]}</td><td>{money(sumOf(by[k], choice), lang)}</td></tr>)}
            <tr className="sum"><td>{o.sum}</td><td>{money(tot.excl, lang)}</td></tr>
            {tot.vats.map((v) => <tr key={v.rate}><td>{o.vat(v.rate)}</td><td>{money(v.vat, lang)}</td></tr>)}
            <tr className="grand"><td>{o.total}</td><td>{money(tot.incl, lang)}</td></tr>
          </tbody></table>
          {know.length > 0 && <div className="bro-know">{know.map((k) => <div key={k}><b>{o.know[k]}</b>{k === 'included' || k === 'excluded' ? <ul>{(q[k] ?? '').split('\n').filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}</ul> : <p>{q[k]}</p>}</div>)}</div>}
          <details className="bro-full"><summary>{o.full(q.number ?? '')}</summary><QuoteDoc q={q} lines={lines} company={q.company ?? b.company ?? {}} lang={lang} btw6={q.btw6} choice={choice} onToggle={c.toggle as ((l: QLine) => void) | undefined} signature={q.signature} /></details>
          {footer}
        </section>
      )}
      <footer className="qdoc-foot"><span>{b.company?.adres}</span><span>{b.company?.web}</span><span>{b.company?.telefoon}</span><span>{b.company?.email}</span></footer>
      {q && live && <div className="bro-bar"><span>{o.yours} <small>{o.incl}</small></span><b aria-live="polite">{money(tot.incl, lang)}</b><button type="button" onClick={() => go('ondertekenen')}>{o.sign}</button></div>}
    </article>
  )
}
