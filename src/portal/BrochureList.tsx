import { useEffect, useState } from 'react'
import { supabase } from '../core/supabase'
import { BrochureDoc, type Brochure, type Drawing, type Offer } from '../core/BrochureDoc'
import { initialChoice, printQuote } from '../core/QuoteDoc'
import { QuoteSign, isExpired, type PQuote } from './QuoteSign'
import type { Lang } from './i18n'

/** Klantenportaal: gepubliceerde brochure(s) "Jouw ontwerp". */
const T = { nl: { title: 'Jouw ontwerp', open: 'Bekijk je ontwerp', back: '← Terug', print: 'Afdrukken / PDF' }, en: { title: 'Your design', open: 'View your design', back: '← Back', print: 'Print / PDF' }, de: { title: 'Ihr Entwurf', open: 'Entwurf ansehen', back: '← Zurück', print: 'Drucken / PDF' } }
export function BrochureList({ lang, preview = false }: { lang: Lang; preview?: boolean }) {
  const [rows, setRows] = useState<{ project_code: string; title: string | null }[]>([])
  const [open, setOpen] = useState<Brochure | null>(null)
  const [drawing, setDrawing] = useState<Drawing | null>(null)
  const [offer, setOffer] = useState<Offer | null>(null)
  const [choice, setChoice] = useState<Set<string>>(new Set())
  const load = async (code: string) => {
    const p = { p_code: code }
    const [a, d, f] = await Promise.all([supabase.rpc('brochure_data', p), supabase.rpc('brochure_drawing', p), supabase.rpc('brochure_offer', p)])
    const of = (f.data as Offer) ?? null
    setDrawing((d.data as Drawing) ?? null); setOffer(of); setChoice(initialChoice(of?.quote?.lines ?? []))
    if (a.data) setOpen(a.data as Brochure)
  }
  const q = offer?.quote as unknown as PQuote | null
  const live = !!q && q.status === 'verstuurd' && !isExpired(q)
  // keuze meteen bewaren: blijft staan op een ander toestel en Vonstruct ziet ze
  const pick = (c: Set<string>) => { setChoice(c); if (q) supabase.rpc('portal_quote_choice', { p_id: q.id, p_selected: [...c] }).then(() => {}) }
  useEffect(() => { if (!preview) supabase.rpc('portal_my_brochures').then(({ data }) => setRows((data as never) ?? [])) }, [preview])
  if (!rows.length) return null
  const t = T[lang]
  if (open) return (
    <div className="pquote-view">
      <div className="pquote-bar"><button className="portal-link" onClick={() => setOpen(null)}>{t.back}</button><button onClick={printQuote}>{t.print}</button></div>
      <div className="qpreview"><BrochureDoc b={open} drawing={drawing} offer={offer} lang={lang} live={live} choice={choice} onChoice={pick} footer={q && offer?.mode !== 'geen' ? <QuoteSign q={q} choice={choice} lang={lang} onDone={() => load(open.project_code)} /> : null} /></div>
    </div>
  )
  return (
    <section className="aftercare">
      <h2 className="portal-h">{t.title}</h2>
      <div className="pquotes">{rows.map((r) => (
        <button key={r.project_code} className="pquote aanvaard" onClick={() => load(r.project_code)}>
          <span className="pquote-st">{r.project_code}</span><b>{r.title}</b><span /><span /><span className="muted">{t.open} →</span>
        </button>
      ))}</div>
    </section>
  )
}
