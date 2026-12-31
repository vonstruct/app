import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../core/supabase'
import { useQuery } from '../../core/useQuery'
import { ErrorBox, Loading } from '../../core/ui'
import { toast } from '../../core/toast'
import { printQuote } from '../../core/QuoteDoc'
import { Icon } from '../../core/icons'
import { BrochureDoc, type Brochure, type Drawing } from '../../core/BrochureDoc'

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

/** Tab "Brochure": voorbeeld van de klantenbrochure (zonder prijzen), inleiding, publiceren in het portaal. */
export function BrochurePanel({ project }: { project: string }) {
  const q = useQuery<Brochure>(() => supabase.rpc('brochure_data', { p_code: project }) as never, [project])
  const dq = useQuery<Drawing>(() => supabase.rpc('brochure_drawing', { p_code: project }) as never, [project])
  const busy = dq.data?.status === 'bezig'
  useEffect(() => { if (!busy) return; const t = setInterval(() => dq.reload(), 60000); return () => clearInterval(t) }, [busy]) // eslint-disable-line react-hooks/exhaustive-deps
  const [intro, setIntro] = useState<string | null>(null)
  if (q.loading) return <Loading />
  const b = q.data
  const save = async (patch: Record<string, unknown>) => { const { error } = await supabase.from('projects').update(patch).eq('project_code', project); if (error) toast(error.message, 'err'); else { toast('Bewaard'); q.reload() } }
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
          <div className="order-actions">
            <button className="primary" onClick={() => save({ brochure_published: !b.published })}>{b.published ? 'Verbergen voor de klant' : 'Publiceren in het portaal'}</button>
            <button onClick={printQuote}>Afdrukken / PDF</button>
          </div>
          <div className="qpreview"><BrochureDoc b={b} drawing={dq.data} /></div>
        </>
      )}
    </div>
  )
}
