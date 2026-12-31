import { useEffect, useState } from 'react'
import { supabase } from '../core/supabase'
import { QuoteDoc, printQuote, quoteTotals, initialChoice, toggleChoice } from '../core/QuoteDoc'
import { QuoteSign, QUOTE_T as T, dd, eur, isExpired, type PQuote } from './QuoteSign'
import type { Lang } from './i18n'

/** Offertes in het klantenportaal: bekijken, afdrukken, opties kiezen en ondertekenen. Via portal_my_quotes. */
export function Quotes({ lang, preview = false, initial }: { lang: Lang; preview?: boolean; initial?: string | null }) {
  const t = T[lang]
  const [rows, setRows] = useState<PQuote[] | null>(null)
  const [open, setOpen] = useState<string | null>(initial ?? null)
  const load = () => { if (preview) return setRows([]); supabase.rpc('portal_my_quotes').then(({ data }) => setRows((data as PQuote[]) ?? [])) }
  useEffect(load, [preview])
  if (!rows?.length) return null
  const q = rows.find((r) => r.id === open)
  if (q) return <QuoteView q={q} lang={lang} onBack={() => setOpen(null)} onDone={load} />
  return (
    <>
      <h2 className="portal-h">{t.title}</h2>
      <div className="pquotes">
        {rows.map((r) => {
          const tot = quoteTotals(r.lines ?? [], initialChoice(r.lines ?? []))
          return (
            <button key={r.id} className={'pquote ' + r.status} onClick={() => setOpen(r.id)}>
              <span className="pquote-st">{t.status[r.status] ?? r.status}</span>
              <b>{r.number}</b><span>{r.title}</span>
              <span className="pquote-tot">{eur(tot.incl, lang)}</span>
              <span className="muted">{r.status === 'verstuurd' ? t.valid(dd(r.valid_until, lang)) : t.open} →</span>
            </button>
          )
        })}
      </div>
    </>
  )
}

function QuoteView({ q, lang, onBack, onDone }: { q: PQuote; lang: Lang; onBack: () => void; onDone: () => void }) {
  const t = T[lang]
  const lines = q.lines ?? []
  const open = q.status === 'verstuurd' && !isExpired(q)
  const [choice, setChoice] = useState<Set<string>>(() => initialChoice(lines))
  return (
    <div className="pquote-view">
      <div className="pquote-bar"><button className="portal-link" onClick={onBack}>{t.back}</button><button onClick={printQuote}>{t.print}</button></div>
      <div className="qpreview"><QuoteDoc q={q} lines={lines} company={q.company ?? {}} lang={lang} btw6={q.btw6} choice={q.status === 'verstuurd' ? choice : null} onToggle={open ? (l) => setChoice(toggleChoice(lines, choice, l)) : undefined} signature={q.signature} /></div>
      <QuoteSign q={q} choice={choice} lang={lang} onDone={onDone} />
    </div>
  )
}
