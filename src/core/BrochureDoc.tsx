import { useEffect, useState } from 'react'
import logo from '../assets/vonstruct-logo.webp'
import { supabase } from './supabase'
import { Icon } from './icons'
import type { Company } from './QuoteDoc'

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
export type Product = { id: number | null; kind: string; title: string; match: string; used?: boolean; description: string | null; specs?: [string, string][]; raw_specs?: string | null; image?: string | null; photo?: boolean; built_in?: boolean; url?: string | null; doc?: string | null; power_w?: number | null }
export type Drawers = { n: number; buiten?: number; binnen?: number; brands: string | null; images?: { kast?: string; buiten?: string; binnen?: string }; title?: string | null; description?: string | null; specs?: [string, string][] }
/** Beelden uit de tekening zelf (RPC brochure_drawing): renders per standpunt en vooraanzichten met maten, dicht en open. */
export type Drawing = {
  views: { title: string; path: string; hidden: boolean }[]
  walls: { title: string; width: number; height: number; closed: string; open: string; hidden: boolean }[]
  own: boolean; status?: string | null; message?: string | null; file?: string | null; saved_at?: string | null
}
type L = 'nl' | 'en' | 'de'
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
    <h2 className="bro-h">{t.drawers}</h2>
    <section className="bro-prod big">
      {d.images?.kast && <figure><Img path={d.images.kast} alt={t.drawers} /></figure>}
      <div><h3>{d.title ?? d.brands ?? t.nDrawers(d.n)}</h3><p>{d.description ?? t.nDrawers(d.n)}</p><Specs rows={d.specs} /></div>
    </section>
    {kinds.length > 0 && <div className="bro-two">{kinds.map(([k, n, name, text]) => (
      <figure key={k}>{d.images?.[k] && <Img path={d.images[k]!} alt={name} />}<figcaption><b>{n} × {name}</b><span>{text}</span></figcaption></figure>
    ))}</div>}
  </>
}

export function BrochureDoc({ b, drawing, lang = 'nl' }: { b: Brochure; drawing?: Drawing | null; lang?: L }) {
  const t = T[lang]
  // eigen opgeladen beelden gaan voor op de automatische renders
  const views = b.renders.length ? b.renders : (drawing?.views ?? []).filter((v) => !v.hidden)
  const walls = (drawing?.walls ?? []).filter((w) => !w.hidden)
  const hero = views[0]
  return (
    <article className="qdoc bro">
      <header className="bro-cover">
        {hero && <Img path={hero.path} alt={hero.title} className="bro-hero" />}
        <div className="bro-cover-text">
          <img src={logo} alt="Vonstruct" className="qdoc-logo" />
          <h1>{t.doc}</h1>
          <p>{b.title}{b.client ? ` · ${t.for} ${b.client}` : ''}</p>
        </div>
      </header>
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
      {b.cabinets.length > 0 && <>
        <h2 className="bro-h">{t.cab}</h2>
        <div className="bro-grid">
          {b.cabinets.map((c, i) => (
            <div key={i} className="bro-card">
              {c.image ? <Img path={c.image} alt={c.name} /> : <div className="bro-box" style={{ aspectRatio: `${Math.max(c.width, 200)} / ${Math.max(c.height, 200)}` }} />}
              <b>{c.name}</b><small>{t.dims}: {c.width} × {c.depth} × {c.height} mm</small>{c.text && <small>{c.text}</small>}
            </div>
          ))}
        </div>
      </>}
      {b.materials.length > 0 && <>
        <h2 className="bro-h">{t.mat}</h2>
        <div className="bro-mats">
          {b.materials.map((m, i) => (
            <div key={i} className="bro-mat">
              {m.image ? <Img path={m.image} alt={m.name} /> : <div className="bro-swatch" />}
              <div><b>{m.name}</b>{m.worktop && <small>{t.top}</small>}{m.family && <small>{m.family}</small>}{m.description && <p>{m.description}</p>}{m.care && <p><i>{t.care}:</i> {m.care}</p>}</div>
            </div>
          ))}
        </div>
      </>}
      {b.drawers && b.drawers.n > 0 && <DrawerPart d={b.drawers} t={t} />}
      {b.appliances.length > 0 && <>
        <h2 className="bro-h">{t.app}</h2>
        <div className="bro-prods">
          {b.appliances.map((a, i) => (
            <section key={i} className="bro-prod">
              {a.image ? <figure className={a.photo ? 'photo' : ''}><Img path={a.image} alt={a.title} />{a.built_in && !a.photo && <figcaption>{t.builtIn}</figcaption>}</figure> : <div className="bro-noimg"><Icon n={a.kind === 'sanitair' ? 'drop' : 'oven'} /></div>}
              <div>
                <h3>{a.title}{a.used && <small>{t.used}</small>}</h3>
                {a.description && <p>{a.description}</p>}
                <Specs rows={a.specs} />
                {(a.doc || a.url) && /^https?:/.test(a.doc ?? a.url ?? '') && <a className="bro-doc" href={a.doc ?? a.url!} target="_blank" rel="noreferrer"><Icon n={a.doc ? 'doc' : 'link'} />{a.doc ? t.sheet : t.more}</a>}
              </div>
            </section>
          ))}
        </div>
      </>}
      <footer className="qdoc-foot"><span>{b.company?.adres}</span><span>{b.company?.web}</span><span>{b.company?.telefoon}</span><span>{b.company?.email}</span></footer>
    </article>
  )
}
