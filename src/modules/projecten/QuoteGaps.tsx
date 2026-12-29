import { useState } from 'react'
import { supabase } from '../../core/supabase'
import { fmtEur, fmtNum, parseAmount } from '../../core/format'
import { Icon } from '../../core/icons'
import { Drawer, Empty, Help } from '../../core/kit'
import { OwnArticleEditor } from '../../core/OwnArticle'
import { toast } from '../../core/toast'
import { ErrorBox, Loading } from '../../core/ui'
import { useQuery } from '../../core/useQuery'
import { PriceFinder } from './PriceFinder'
import { ProjectCost } from './ProjectCost'

/**
 * Offerte › Aanvullen (29/12/2026, Olivier: "de prijzen worden grotendeels uit het ontwerp gehaald, maar niet alles; het closen van de gaps zou in de offerte moeten gebeuren").
 *  1. Artikels uit de tekening zonder prijs: invullen of zoeken (bewaard als eigen prijs, ook voor volgende projecten); uitbesteed werk = de offerteprijs van de firma.
 *  2. Vaste posten die nooit in de tekening zitten (quote_line_templates, Rekenregels › Offerte), per project in projects.quote_fixed.
 * "Offerte maken" = quote_generate. Groepen, marge en btw: "Opbouw en marge" (ProjectCost).
 */
type Gap = { kind: string; id: string; description: string; supplier: string | null; article_no: string | null; qty: number | null; unit: string | null; source_ref: string | null }
type Post = { id: string; title: string; unit_price: number | null; qty: number | null; unit: string | null }
const show = (v: number | null | undefined) => (v == null ? '' : String(v).replace('.', ','))

function Amount({ value, label, placeholder, onSave }: { value: number | null; label: string; placeholder: string; onSave: (v: number) => void }) {
  const [t, setT] = useState(show(value))
  const save = () => { const v = parseAmount(t); if (v == null) return; if (Number.isNaN(v)) return toast('Vul een getal in', 'err'); if (v !== value) onSave(v) }
  return <span className="qg-in"><span aria-hidden="true">€</span><input inputMode="decimal" aria-label={label} placeholder={placeholder} value={t} onChange={(e) => setT(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} /></span>
}

export function QuoteGaps({ project, onQuote, onSaved }: { project: string; onQuote: () => void; onSaved: () => void }) {
  const g = useQuery<Gap[]>(() => supabase.from('app_project_cost').select('kind,id,description,supplier,article_no,qty,unit,source_ref').eq('project_code', project).eq('no_price', true).order('description'), [project])
  const p = useQuery<Post[]>(() => supabase.from('quote_line_templates').select('id,title,unit_price,qty,unit').eq('active', true).order('sort'), [])
  const f = useQuery<{ quote_fixed: Record<string, number> | null }>(() => supabase.from('projects').select('quote_fixed').eq('project_code', project).maybeSingle(), [project])
  const [find, setFind] = useState<Gap | null>(null)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [ver, setVer] = useState(0)
  const changed = () => { g.reload(); setVer((v) => v + 1); onSaved() }
  const setPrice = async (l: Gap, v: number, supplier = l.supplier, ref?: string | null) => {
    const { error } = l.source_ref && l.kind === 'stuklijst'
      ? await supabase.from('project_outsourcing').update({ amount: v, updated_at: new Date().toISOString() }).eq('id', Number(l.source_ref))
      : await supabase.rpc('set_manual_item', { p_article_no: l.article_no ?? '', p_description: l.description, p_supplier: supplier, p_price: v, p_origin: 'Bestellen' })
    if (error) return toast(error.message, 'err')
    if (ref) await supabase.rpc('set_manual_ref', { p_article_no: l.article_no ?? '', p_description: l.description, p_ref: ref })
    toast(`Bewaard: ${fmtEur(v)}`); setFind(null); changed()
  }
  const fixed = f.data?.quote_fixed ?? {}
  const setPost = async (id: string, v: number) => {
    // opnieuw lezen: zo gaat een bedrag dat net ervoor bewaard werd niet verloren
    const { data } = await supabase.from('projects').select('quote_fixed').eq('project_code', project).maybeSingle()
    const { error } = await supabase.from('projects').update({ quote_fixed: { ...((data as { quote_fixed: Record<string, number> | null } | null)?.quote_fixed ?? {}), [id]: v } }).eq('project_code', project)
    if (error) return toast(error.message, 'err')
    toast('Bewaard'); f.reload()
  }
  const make = async () => {
    setBusy(true)
    const { error } = await supabase.rpc('quote_generate', { p_code: project, p_margin: null })
    setBusy(false)
    if (error) return toast(error.message, 'err')
    toast('Offerte gemaakt'); onSaved(); onQuote()
  }
  if ((g.loading && !g.data) || (p.loading && !p.data) || (f.loading && !f.data)) return <Loading />
  const gaps = g.data ?? [], posts = p.data ?? []
  const open = gaps.length + posts.filter((x) => !(x.id in fixed) && !Number(x.unit_price)).length
  return (
    <>
      <ErrorBox error={g.error ?? p.error ?? f.error} />
      <section className="panel qg">
        <h2>Zonder prijs <Help>Artikels uit de tekening waarvoor geen prijs gevonden is. Wat je invult, geldt ook voor volgende projecten.</Help></h2>
        {!gaps.length ? <Empty>Alle artikels hebben een prijs</Empty> : (
          <ul className="qg-list">{gaps.map((l) => {
            const firm = l.kind === 'stuklijst' && !!l.source_ref
            return <li key={l.kind + l.id}>
              <span><b>{l.description}</b><small>{[l.qty == null ? null : `${fmtNum(l.qty, 2)} ${l.unit ?? ''}`.trim(), l.supplier, l.article_no].filter(Boolean).join(' · ')}</small></span>
              <Amount value={null} label={`Prijs van ${l.description}`} placeholder={firm ? 'totaal' : 'per stuk'} onSave={(v) => { setPrice(l, v) }} />
              {firm ? <span className="qg-none" /> : <button onClick={() => setFind(l)}><Icon n="search" />Zoeken</button>}
            </li>
          })}</ul>
        )}
      </section>
      <section className="panel qg">
        <h2>Vaste posten <Help>Werk dat niet in de tekening zit. Het bedrag geldt enkel voor dit project; de standaard en de lijst zelf pas je aan in Rekenregels, Offerte.</Help></h2>
        <ul className="qg-list">{posts.map((x) => <li key={x.id}><span><b>{x.title}</b></span><Amount key={String(fixed[x.id])} value={fixed[x.id] ?? (Number(x.unit_price) || null)} label={x.title} placeholder="bedrag" onSave={(v) => { setPost(x.id, v) }} /><span className="qg-none" /></li>)}</ul>
      </section>
      <div className="qg-foot">
        <span className={open ? '' : 'ok'}>{open ? <><b>{open}</b> nog in te vullen</> : <><Icon n="check" w={2.4} />Alles ingevuld</>}</span>
        <button className="primary" disabled={busy} onClick={make}>{busy ? 'Bezig…' : 'Offerte maken'}</button>
      </div>
      <button className="k-more" aria-expanded={more} onClick={() => setMore(!more)}><Icon n="chart" />{more ? 'Opbouw verbergen' : 'Opbouw en marge'}</button>
      {more && <ProjectCost key={ver} project={project} onQuote={onQuote} />}
      {find && <Drawer wide title={find.description} sub={find.supplier} icon="tag" tone="prijs" onClose={() => setFind(null)}>
        <PriceFinder query={find.description} articleNo={find.article_no} onPick={(h) => h.unit_price != null && setPrice(find, h.unit_price, h.supplier, h.article_no)} />
        <h3>Zelf maken of negeren</h3>
        <OwnArticleEditor articleNo={find.article_no} description={find.description} supplier={find.supplier} onSaved={(m) => { toast(m); setFind(null); changed() }} />
      </Drawer>}
    </>
  )
}
