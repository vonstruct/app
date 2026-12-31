import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../core/supabase'
import { useQuery } from '../../core/useQuery'
import { ErrorBox, Loading } from '../../core/ui'
import { toast } from '../../core/toast'
import { initialChoice, printQuote } from '../../core/QuoteDoc'
import { QuoteSign, type PQuote } from '../../portal/QuoteSign'
import { Icon } from '../../core/icons'
import { BrochureDoc, Img, type Brochure, type Drawing, type Offer, type Product } from '../../core/BrochureDoc'

type View = { id: string; title: string; path: string }
/** Gerenderde aanzichten (Exposé): hier opladen en weghalen; zelfde lijst als Documenten, soort Render. */
function Views({ project, onChange }: { project: string; onChange: () => void }) {
  const q = useQuery<View[]>(() => supabase.from('project_documents').select('id,title,path').eq('project_code', project).eq('kind', 'Render').eq('archived', false).order('created_at'), [project])
  const [busy, setBusy] = useState('')
  const reload = () => { q.reload(); onChange() }
  const upload = async (list: FileList | null) => {
    const all = Array.from(list ?? []), files = all.filter((f) => /^image\/(png|jpe?g|webp)$/.test(f.type))
    if (all.length > files.length) toast('Enkel afbeeldingen (JPG of PNG). Bewaar een pdf eerst als afbeelding.', 'err')
    let ok = 0
    for (const [i, f] of files.entries()) {
      setBusy(`${i + 1} van ${files.length}…`)
      const path = `${project}/documenten/${crypto.randomUUID()}-${f.name.replace(/[^\w.\- ]/g, '_')}`
      const up = await supabase.storage.from('project-uploads').upload(path, f, { contentType: f.type })
      if (up.error) { toast(up.error.message, 'err'); continue }
      const { error } = await supabase.from('project_documents').insert({ project_code: project, kind: 'Render', title: f.name.replace(/\.[^.]+$/, ''), path, size_bytes: f.size, mime: f.type, show_client: true, show_sub: true })
      if (error) toast(error.message, 'err'); else ok++
    }
    setBusy('')
    if (ok) { toast(ok === 1 ? 'Aanzicht opgeladen' : `${ok} aanzichten opgeladen`); reload() }
  }
  const hide = async (d: View) => {
    if (!confirm(`"${d.title}" uit de brochure halen?`)) return
    const { error } = await supabase.from('project_documents').update({ archived: true }).eq('id', d.id)
    if (error) toast(error.message, 'err'); else reload()
  }
  return (
    <div className="bro-up">
      <label className={'bro-up-btn' + (busy ? ' busy' : '')}>
        <Icon n="plus" />{busy || 'Eigen aanzichten opladen'}
        <input type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={!!busy} onChange={(e) => { upload(e.target.files); e.target.value = '' }} />
      </label>
      {(q.data ?? []).map((d) => <span key={d.id} className="bro-up-item">{d.title}<button title="Uit de brochure halen" aria-label={`${d.title} uit de brochure halen`} onClick={() => hide(d)}>×</button></span>)}
      {!q.data?.length && !busy && <span className="muted">Optioneel: ze vervangen de automatische renders (JPG of PNG)</span>}
      <ErrorBox error={q.error} />
    </div>
  )
}

/** Beelden uit de tekening: stand + wat er in de brochure komt (aantikken = weghalen of terugzetten). */
function FromDrawing({ project, d, reload }: { project: string; d: Drawing; reload: () => void }) {
  const all = [...d.views, ...d.walls]
  const toggle = async (title: string) => {
    const hide = all.filter((x) => (x.title === title ? !x.hidden : x.hidden)).map((x) => x.title)
    const { error } = await supabase.from('projects').update({ brochure_hide: hide }).eq('project_code', project)
    if (error) toast(error.message, 'err'); else reload()
  }
  const chip = (x: { title: string; hidden: boolean }) => (
    <button key={x.title} className={'bro-pick' + (x.hidden ? '' : ' on')} aria-pressed={!x.hidden} title={x.hidden ? 'In de brochure zetten' : 'Uit de brochure halen'} onClick={() => toggle(x.title)}>
      <Icon n={x.hidden ? 'plus' : 'check'} />{x.title}
    </button>
  )
  const when = d.saved_at ? new Date(d.saved_at).toLocaleString('nl-BE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null
  return (
    <div className="bro-draw">
      {d.status === 'bezig' && <p className="notice">De beelden uit je tekening worden gemaakt. Dat duurt ongeveer een kwartier.</p>}
      {(d.status === 'fout' || d.status === 'niet gevonden') && <p className="notice">Geen beelden uit je tekening: {d.message}. Bewaar de tekening in de map van de klant op OneDrive en klik opnieuw op "Supabase".</p>}
      {when && <p className="muted small">Uit {d.file}, bewaard op {when}</p>}
      {d.views.length > 0 && <div className="bro-picks"><span className="muted small">Renders</span>{d.own ? <span className="muted small">niet gebruikt: je eigen aanzichten gaan voor</span> : d.views.map(chip)}</div>}
      {d.walls.length > 0 && <div className="bro-picks"><span className="muted small">Maten</span>{d.walls.map(chip)}</div>}
    </div>
  )
}

/** Toestellen en sanitair: echte foto en uitleg per product. Bewaard in de productlijst, dus ook voor volgende projecten. */
function Products({ items, reload }: { items: Product[]; reload: () => void }) {
  const [busy, setBusy] = useState('')
  const [edit, setEdit] = useState<string | null>(null)
  const save = async (p: Product, patch: Record<string, unknown>, msg: string) => {
    const q = p.id ? supabase.from('brochure_products').update(patch).eq('id', p.id) : supabase.from('brochure_products').insert({ kind: p.kind === 'sanitair' ? 'sanitair' : 'toestel', match: p.match.replace(/,/g, ' '), public_name: p.title, description: p.description, ...patch })
    const { error } = await q
    if (error) return toast(error.message, 'err')
    toast(msg); setEdit(null); reload()
  }
  const photo = async (p: Product, f: File | undefined) => {
    if (!f) return
    if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) return toast('Enkel afbeeldingen (JPG, PNG of WEBP).', 'err')
    setBusy(p.match)
    const path = `producten/${crypto.randomUUID()}.${f.type.split('/')[1].replace('jpeg', 'jpg')}`
    const up = await supabase.storage.from('project-uploads').upload(path, f, { contentType: f.type })
    if (up.error) toast(up.error.message, 'err'); else await save(p, { image_url: path }, 'Foto bewaard')
    setBusy('')
  }
  return (
    <div className="bro-plist">
      {items.map((p) => (
        <div key={p.match} className="bro-pitem">
          {p.image ? <Img path={p.image} alt="" /> : <div className="bro-noimg"><Icon n={p.kind === 'sanitair' ? 'drop' : 'oven'} /></div>}
          <div>
            <b>{p.title}</b>
            <span className="muted small">{p.photo ? 'eigen foto' : p.image ? 'beeld uit de tekening' : 'nog geen foto'}</span>
            <div className="acts">
              <label className={'bro-up-btn' + (busy === p.match ? ' busy' : '')}><Icon n="image" />{busy === p.match ? 'Bezig…' : 'Foto'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={!!busy} onChange={(e) => { photo(p, e.target.files?.[0]); e.target.value = '' }} /></label>
              <button aria-expanded={edit === p.match} onClick={() => setEdit(edit === p.match ? null : p.match)}>Uitleg</button>
              {p.photo && <button onClick={() => save(p, { image_url: null }, 'Foto weggehaald')}>Foto weg</button>}
              {p.url && <a href={p.url} target="_blank" rel="noreferrer">Fabrikant ↗</a>}
            </div>
          </div>
          {edit === p.match && (
            <form className="bro-pform" onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget); save(p, { public_name: String(d.get('n')).trim() || p.title, description: String(d.get('d')).trim() || null, specs: String(d.get('s')).trim() || null, power_w: d.get('w') ? Math.round(Number(d.get('w'))) : null, doc_url: String(d.get('f')).trim() || null }, 'Uitleg bewaard') }}>
              <label>Naam<input name="n" defaultValue={p.title} /></label>
              <label>Uitleg<textarea name="d" rows={4} defaultValue={p.description ?? ''} /></label>
              <label>Kenmerken, één per regel (Geluid: 39 dB). Vermogen apart, in watt.<textarea name="s" rows={5} defaultValue={p.raw_specs ?? ''} /></label>
              <label>Vermogen (W)<input name="w" type="number" min="0" defaultValue={p.power_w ?? ''} /></label>
              <label>Technische fiche (link)<input name="f" type="url" defaultValue={p.doc ?? ''} /></label>
              <button className="primary" type="submit">Bewaren</button>
            </form>
          )}
        </div>
      ))}
    </div>
  )
}

/** Tab "Brochure": voorbeeld van de klantenbrochure (zonder prijzen), inleiding, publiceren in het portaal. */
export function BrochurePanel({ project }: { project: string }) {
  const q = useQuery<Brochure>(() => supabase.rpc('brochure_data', { p_code: project }) as never, [project])
  const dq = useQuery<Drawing>(() => supabase.rpc('brochure_drawing', { p_code: project }) as never, [project])
  const oq = useQuery<Offer>(() => supabase.rpc('brochure_offer', { p_code: project }) as never, [project])
  const offer = oq.data, quote = offer?.quote ?? null
  const [choice, setChoice] = useState<Set<string> | null>(null)
  useEffect(() => { setChoice(null) }, [quote?.id])
  const live = !!quote && ['concept', 'verstuurd'].includes(quote.status)
  const picked = choice ?? initialChoice(quote?.lines ?? [])
  const busy = dq.data?.status === 'bezig'
  useEffect(() => { if (!busy) return; const t = setInterval(() => { dq.reload(); q.reload() }, 60000); return () => clearInterval(t) }, [busy]) // eslint-disable-line react-hooks/exhaustive-deps
  const [intro, setIntro] = useState<string | null>(null)
  if (q.loading) return <Loading />
  const b = q.data
  const save = async (patch: Record<string, unknown>) => { const { error } = await supabase.from('projects').update(patch).eq('project_code', project); if (error) toast(error.message, 'err'); else { toast('Bewaard'); q.reload(); oq.reload() } }
  const missing = (b?.materials ?? []).filter((m) => !m.image).length
  return (
    <div>
      <ErrorBox error={q.error} />
      {b && (
        <>
          <div className="quote-intern">
            <span><small>In het portaal</small><b>{b.published ? 'gepubliceerd' : 'niet zichtbaar'}</b></span>
            <span><small>Aanzichten</small><b>{b.renders.length || (dq.data?.views ?? []).filter((v) => !v.hidden).length}</b></span>
            <span><small>Kasten</small><b>{b.cabinets.length}</b></span>
            <span><small>Materialen zonder kleurbeeld</small><b className={missing ? 'bad-txt' : ''}>{missing}</b></span>
          </div>
          <div className="qedit-head">
            <label>Inleiding (optioneel)<textarea rows={3} defaultValue={b.intro ?? ''} onChange={(e) => setIntro(e.target.value)} onBlur={() => intro !== null && intro !== (b.intro ?? '') && save({ brochure_intro: intro || null })} /></label>
            <div className="muted small">
              <p>Namen van kasten en materialen: <Link to="/regels?sectie=Brochure">Rekenregels → Brochure</Link>.</p>
            </div>
          </div>
          <Views project={project} onChange={() => { q.reload(); dq.reload() }} />
          {dq.data && <FromDrawing project={project} d={dq.data} reload={dq.reload} />}
          {b.appliances.length > 0 && <><h3>Toestellen en sanitair</h3><p className="muted small">Foto en uitleg gelden ook voor je volgende projecten.</p><Products items={b.appliances} reload={q.reload} /></>}
          <h3>Prijzen in de presentatie</h3>
          <div className="seg bro-mode">{([['geen', 'Zonder prijzen'], ['totaal', 'Enkel het totaal'], ['rubriek', 'Prijs per rubriek']] as const).map(([k, l]) => <button key={k} className={(offer?.mode ?? 'geen') === k ? 'on' : ''} aria-pressed={(offer?.mode ?? 'geen') === k} onClick={() => save({ brochure_prices: k })}>{l}</button>)}</div>
          <p className="muted small">{!quote ? 'Er is nog geen offerte. Maak ze bij Offerte; daarna verschijnen de prijzen hier.' : quote.status === 'concept' ? `Uit ${quote.number} (concept). De klant ziet prijzen en kan tekenen zodra je de offerte verstuurt.` : quote.status === 'verstuurd' ? `Uit ${quote.number}. De klant kiest zijn opties en tekent onderaan.` : `Uit ${quote.number}, aanvaard: de prijzen staan vast.`}</p>
          <ErrorBox error={oq.error} />
          <div className="order-actions">
            <button className="primary" onClick={() => save({ brochure_published: !b.published })}>{b.published ? 'Verbergen voor de klant' : 'Publiceren in het portaal'}</button>
            <button onClick={printQuote}>Afdrukken / PDF</button>
          </div>
          <div className="qpreview"><BrochureDoc b={b} drawing={dq.data} offer={offer} live={live} choice={picked} onChoice={setChoice} footer={live && quote ? <QuoteSign q={quote as unknown as PQuote} choice={picked} lang="nl" onDone={() => {}} trial /> : null} /></div>
        </>
      )}
    </div>
  )
}
