import { ErrorBoundary } from '../../core/ErrorBoundary'
import { HoursQuickAdd } from '../../core/Hours'
import { YukiHistory } from '../../core/YukiHistory'
import type { Timeline } from './KeyDates'
import { toast } from '../../core/toast'
import { Overview, PhaseSteps } from './Overview'
import { PlanningPanel } from './PlanningPanel'
import { numbersOf, useProjectPage } from './projectStatus'
import { BrochurePanel } from '../brochure/BrochurePanel'
import { DocumentsPanel } from '../documenten/DocumentsPanel'
import { NacalcPanel } from '../nacalculatie/NacalcPanel'
import { HandoverPanel } from '../oplevering/HandoverPanel'
import { Invoices } from '../facturen/Invoices'
import { QuotePanel } from '../offerte/QuotePanel'
import { ProjectCost } from './ProjectCost'
import { ProductionPanel } from './ProductionPanel'
import { Orders } from '../bestellingen/Orders'
import { openNew } from '../../core/NewMenu'
import { MailDocs } from '../bestellingen/MailDocs'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { supabase } from '../../core/supabase'
import { DataTable } from '../../core/DataTable'
import { ErrorBox, Loading } from '../../core/ui'
import { fmtDate, fmtEur, fmtInt } from '../../core/format'
import { Compare } from './Compare'
import { VersionStats } from './tabs/Overzicht'
import { PhaseSelect, usePhases } from '../../core/projects'
import { Icon, type IconName } from '../../core/icons'
import { Help, IconBtn, PageHead, Tiles, type Tone } from '../../core/kit'
import { ProjectThumb, useProjectImages } from '../../core/ProjectThumb'
import { PHASE_ICON } from './ProjectList'
import { ClientPanel } from './ClientPanel'
import { SurveyPanel } from './SurveyPanel'
import { MailList } from '../../core/MailList'
import { LeadActions } from './LeadActions'
import { EventFeed } from '../../core/EventFeed'

export type Version = {
  id: string
  version: number
  received_at: string
  exported_at: string | null
  scene_title: string | null
  n_cabinets: number
  n_parts: number
  n_errors: number
  n_warnings: number
}

/**
 * Eén rij (8/11/2026, Olivier: de tabbladen stonden los van de fasebalk en waren bij elke fase dezelfde):
 * Overzicht · de 6 fasen · Dossier. Een fase aantikken toont haar stappen (PhaseSteps; enkel lezen als het niet de huidige fase is)
 * en het werk van die fase. De fase van het project wijzigen kan enkel met "Fase wijzigen".
 * ?tab= mag een tabblad of een onderdeel zijn (oude links zoals ?tab=offerte, ?tab=kost, ?tab=geld blijven werken).
 */
const PHASE_TABS: [string, string, string][] = [
  ['aanvraag', 'lead', 'Aanvraag'], ['ontwerp', 'design', 'Ontwerp'], ['offerte', 'quote', 'Offerte'],
  ['voorbereiding', 'signed', 'Voorbereiding'], ['productie', 'production', 'Productie'], ['plaatsing', 'installation', 'Plaatsing'],
]
const TAB_IDS = ['overzicht', ...PHASE_TABS.map(([id]) => id), 'dossier']
const STAGE_OF: Record<string, string> = Object.fromEntries(PHASE_TABS.map(([id, st]) => [id, st]))
const MAIN_OF: Record<string, string> = {
  vragenlijst: 'aanvraag',
  versies: 'ontwerp', kost: 'ontwerp', brochure: 'ontwerp',
  offerte: 'offerte',
  bestellingen: 'voorbereiding', facturen: 'voorbereiding',
  productie: 'productie',
  opdrachten: 'plaatsing', oplevering: 'plaatsing', nacalculatie: 'plaatsing',
  mails: 'dossier', documenten: 'dossier', tijdlijn: 'dossier',
}
/** oude tabbladen (tot 8/11/2026) */
const LEGACY: Record<string, string> = { planning: 'overzicht', geld: 'kost', uitvoering: 'bestellingen' }
/** Welk onderdeel open staat als je een tabblad kiest */
function defaultSub(tab: string, stage: string | null) {
  if (tab === 'aanvraag') return 'vragenlijst'
  if (tab === 'ontwerp') return 'versies'
  if (tab === 'offerte') return 'offerte'
  if (tab === 'voorbereiding') return 'bestellingen'
  if (tab === 'productie') return 'productie'
  if (tab === 'plaatsing') return stage === 'closed' ? 'oplevering' : 'opdrachten'
  if (tab === 'dossier') return 'mails'
  return ''
}

type Step = { id: string; label: string; icon: IconName; tone: Tone; status?: string; bad?: boolean }
/** De onderdelen van een tabblad, in de volgorde waarin je werkt; elk met een korte status. */
const Steps = ({ items, active, onPick }: { items: Step[]; active: string; onPick: (id: string) => void }) => (
  <Tiles small label="Onderdelen" active={active} onPick={onPick} items={items.map((s) => ({ key: s.id, label: s.label, icon: s.icon, tone: s.tone, note: s.status }))} />
)

export function ProjectDetail() {
  const { code = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const focus = params.get('focus')
  // alles van deze pagina in één verzoek (RPC project_page), onthouden per project: een ander tabblad vraagt niets opnieuw op
  const page = useProjectPage(code)
  const pd = page.data
  const pq = { reload: page.reload, error: page.error }
  // iets nieuws gemaakt via "+ Nieuw" of "+ Te doen": de pagina opnieuw laden
  useEffect(() => { const on = () => page.reload(); window.addEventListener('nieuw-created', on); return () => window.removeEventListener('nieuw-created', on) }, [page.reload]) // eslint-disable-line react-hooks/exhaustive-deps
  const ph = usePhases()
  const project = pd?.project ?? undefined
  // 5 tabbladen (6 nov 2026; waren er 14). ?tab= mag een tabblad of een onderdeel zijn (oude links zoals ?tab=offerte blijven werken).
  // tab Planning is opgegaan in het Overzicht (5 nov): ?tab=planning toont het Overzicht.
  const raw0 = params.get('tab') ?? (focus === 'survey' ? 'vragenlijst' : focus === 'mails' ? 'mails' : 'overzicht')
  const raw = LEGACY[raw0] ?? raw0
  const tab = MAIN_OF[raw] ?? (TAB_IDS.includes(raw) ? raw : 'overzicht')
  const sub = MAIN_OF[raw] ? raw : defaultSub(tab, project?.stage ?? null)
  const setTab = (t: string) => setParams(t === 'overzicht' ? {} : { tab: t }, { replace: true })
  const nums = { data: pd ? numbersOf(pd) : null }
  // gsm: het gekozen tabblad in beeld schuiven (enkel de rij tabbladen, niet de pagina)
  const tabsRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const n = tabsRef.current, el = n?.querySelector<HTMLElement>('button.on')
    if (n && el) n.scrollLeft += el.getBoundingClientRect().left - n.getBoundingClientRect().left - (n.clientWidth - el.clientWidth) / 2
  }, [tab])
  // datums (deadline, start werken, plaatsing) bewaren op het project, daarna de pagina opnieuw laden
  const saveDates = async (patch: Partial<Timeline> & { intro_at?: string | null }) => {
    const { error } = await supabase.from('projects').update(patch).eq('project_code', code)
    if (error) toast(error.message, 'err'); else { toast('Bewaard'); page.reload() }
  }
  const tl = { t: pd?.timeline ?? null, gates: pd?.gates ?? [], save: saveDates, load: page.reload }
  // klantgegevens: klein blok onder de kop; opent vanzelf als je komt om een ontbrekend veld in te vullen (?focus=email …)
  const clientFocus = focus && !['fase', 'survey', 'mails', 'datums', 'prijzen'].includes(focus) ? focus : null
  const [showClient, setShowClient] = useState(false)
  const [addHours, setAddHours] = useState(false)
  const versions = pd?.versions ?? []
  const [a, setA] = useState<number | null>(null)
  const [b, setB] = useState<number | null>(null)
  const va = versions.find((v) => v.version === (a ?? versions[1]?.version))
  const vb = versions.find((v) => v.version === (b ?? versions[0]?.version))

  const images = useProjectImages(project ? [code] : [])
  const wa = (project?.client_phone ?? '').replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, '').replace(/^0/, '32')
  const n = nums.data
  const t = tl.t
  const stage = project?.stage ?? ''
  const after = (s: string) => ['installation', 'closed'].includes(stage) || (s === 'production' && stage === 'production')
  const day = (d: string) => new Date(d + 'T12:00').toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' })
  // korte status bij elk onderdeel; de stap waar het project nu zit, staat open
  const STEPS: Record<string, Step[]> = {
    aanvraag: [
      { id: 'vragenlijst', icon: 'chat', tone: 'klant', label: 'Wensen van de klant', status: project?.survey_status === 'submitted' ? 'vragenlijst ingediend' : project?.survey_status === 'open' ? 'vragenlijst bezig' : 'vragenlijst en intake' },
    ],
    ontwerp: [
      { id: 'versies', icon: 'pen', tone: 'klant', label: 'Ontwerpen', status: versions.length ? `${versions.length} ${versions.length === 1 ? 'versie' : 'versies'} · nieuwste v${versions[0].version}` : 'nog geen ontwerp' },
      { id: 'kost', icon: 'tag', tone: 'prijs', label: 'Kostprijs', status: !n ? '' : n.nCost ? `${fmtEur(n.cost)}${n.noPrice ? ` · ${n.noPrice} zonder prijs` : ''}` : 'nog niet berekend', bad: !!n?.noPrice },
      { id: 'brochure', icon: 'image', tone: 'mails', label: 'Brochure', status: 'voor de klant, zonder prijzen' },
    ],
    offerte: [
      { id: 'offerte', icon: 'doc', tone: 'prijs', label: 'Offerte', status: !n ? '' : n.quote ? [n.quote.number, n.quote.status, n.quote.total_incl != null ? fmtEur(n.quote.total_incl) : null].filter(Boolean).join(' · ') : 'nog geen offerte' },
    ],
    voorbereiding: [
      { id: 'bestellingen', icon: 'cart', tone: 'bestellen', label: 'Bestellingen', status: !n ? '' : !n.orders.n ? 'nog geen bestellingen' : [n.orders.toOrder ? `${n.orders.toOrder} te bestellen` : null, n.orders.late ? `${n.orders.late} te laat` : null, `${n.orders.inside} van ${n.orders.n} binnen`].filter(Boolean).join(' · '), bad: !!n?.orders.late },
      { id: 'facturen', icon: 'euro', tone: 'betalen', label: 'Facturen', status: !n ? '' : n.nInv ? `${fmtEur(n.paid)} van ${fmtEur(n.inv)} betaald` : 'na de offerte' },
    ],
    productie: [
      { id: 'productie', icon: 'saw', tone: 'taken', label: 'Productie', status: !n?.partner ? (after('production') ? 'productiepakket' : 'productiepakket en partner') : n.partner.picked_up_at ? 'opgehaald' : n.partner.ready_at ? 'klaar bij de partner' : n.partner.status === 'doorgegeven' ? (n.partner.pickup_date ? `ophalen ${day(n.partner.pickup_date)}` : 'ophaaldatum ontbreekt') : 'nog niet doorgegeven', bad: n?.partner?.status === 'doorgegeven' && !n.partner.pickup_date && !n.partner.ready_at },
    ],
    plaatsing: [
      { id: 'opdrachten', icon: 'hammer', tone: 'bestellen', label: 'Plaatsing', status: [t?.install_start ? `plaatsing ${day(t.install_start)}` : t?.target_install_week ? `plaatsing week ${t.target_install_week.split('-W')[1]}` : 'nog geen plaatsingsdatum', n?.jobsAhead ? `${n.jobsAhead} ${n.jobsAhead === 1 ? 'opdracht' : 'opdrachten'}` : null].filter(Boolean).join(' · ') },
      { id: 'oplevering', icon: 'check', tone: 'ophalen', label: 'Oplevering', status: stage === 'closed' ? 'opgeleverd' : stage === 'installation' ? 'PV en werkpunten' : 'na de plaatsing' },
      { id: 'nacalculatie', icon: 'chart', tone: 'prijs', label: 'Nacalculatie', status: stage === 'closed' ? 'klaar om na te kijken' : 'na de plaatsing' },
    ],
    dossier: [
      { id: 'mails', icon: 'mail', tone: 'mails', label: 'Mails' },
      { id: 'documenten', icon: 'folder', tone: 'bestellen', label: 'Documenten' },
      { id: 'tijdlijn', icon: 'clock', tone: 'taken', label: 'Activiteit' },
    ],
  }
  let body: ReactNode = null
  if (project && ph.data) {
    if (tab === 'overzicht') body = null
    else if (sub === 'mails') body = <MailList project={code} limit={60} />
    else if (sub === 'brochure') body = <BrochurePanel project={code} />
    else if (sub === 'documenten') body = <DocumentsPanel project={code} />
    else if (sub === 'nacalculatie') body = <NacalcPanel project={code} />
    else if (sub === 'oplevering') body = <HandoverPanel project={code} />
    else if (sub === 'facturen') body = <><Invoices project={code} /><div className="panel"><h2>In Yuki <Help>Facturen en betalingen uit de boekhouding die bij dit project horen: het offertenummer staat in de omschrijving (bv. "Voorschotfactuur" + offertenummer) of het is een factuur van de app. Andere facturen van deze klant tellen niet mee.</Help></h2><YukiHistory clientId={project.client_id} project={code} /></div></>
    else if (sub === 'offerte') body = <QuotePanel project={code} />
    else if (sub === 'kost') body = <ProjectCost project={code} onQuote={() => setTab('offerte')} />
    else if (sub === 'productie') body = <ProductionPanel project={code} />
    else if (sub === 'bestellingen') body = <><Orders project={code} /><div className="panel"><h2>Uit de mailbox <Help>Orderbevestigingen, facturen en leveringsbons van leveranciers die aan dit project gekoppeld zijn (bijlage gelezen). Na te kijken: Bestellen, tegel Mailbox.</Help></h2><MailDocs project={code} /></div></>
    else if (sub === 'vragenlijst') body = <><LeadActions p={project} onDone={pq.reload} /><IntakeCard code={code} /><SurveyPanel code={code} focus={focus === 'survey'} /></>
    else if (sub === 'opdrachten') body = <PlanningPanel project={project} />
    else if (sub === 'tijdlijn') body = <EventFeed project={code} title="Tijdlijn" limit={40} />
    else if (sub === 'versies') body = (
      <>
        {versions[0] && <><VersionStats dvId={versions[0].id} /></>}
        {versions.length === 0 ? <p className="muted">Nog geen ontwerp uit PaletteCAD. Gebruik projectcode <b>{code}</b> in het veld "Project" en klik op de knop Supabase.</p> : (
          <DataTable
            rows={versions}
            filter={false}
            rowKey={(r) => r.id}
            columns={[
              { key: 'version', label: 'Versie', render: (r) => <Link to={`/projecten/${encodeURIComponent(code)}/v/${r.version}`}>v{r.version}</Link> },
              { key: 'received_at', label: 'Ontvangen', render: (r) => fmtDate(r.received_at) },
              { key: 'scene_title', label: 'Tekening' },
              { key: 'n_parts', label: 'Onderdelen', align: 'right', render: (r) => fmtInt(r.n_parts) },
              { key: 'n_errors', label: 'Fouten', align: 'right' },
              { key: 'n_warnings', label: 'Aandachtspunten', align: 'right' },
            ]}
          />
        )}
        {versions.length > 1 && va && vb && (
          <>
            <h2>Vergelijken</h2>
            <div className="toolbar">
              <select value={va.version} onChange={(e) => setA(Number(e.target.value))}>{versions.map((v) => <option key={v.id} value={v.version}>v{v.version}</option>)}</select>
              <span>met</span>
              <select value={vb.version} onChange={(e) => setB(Number(e.target.value))}>{versions.map((v) => <option key={v.id} value={v.version}>v{v.version}</option>)}</select>
            </div>
            <Compare from={va} to={vb} />
          </>
        )}
      </>
    )
    if (tab === 'overzicht') body = (
      <>
        {['lead', 'intake', 'survey', 'measuring'].includes(project.phase) && <LeadActions p={project} onDone={pq.reload} />}
        {project.stage === 'lead' && <IntakeCard code={code} />}
        <Overview project={project} page={pd!} t={tl.t} gates={tl.gates} nums={nums.data} saveDates={tl.save} onTab={(t) => setTab(t)} onSaved={page.reload} />
      </>
    )
    else body = <>
      {STAGE_OF[tab] && <PhaseSteps project={project} page={pd!} gates={tl.gates} stage={STAGE_OF[tab]} onTab={setTab} onSaved={page.reload} onDates={() => setParams({ focus: 'datums' }, { replace: true })} />}
      {STEPS[tab].length > 1 && <Steps items={STEPS[tab]} active={sub} onPick={setTab} />}
      {body}
    </>
  }

  return (
    <section className="pd">
      <div className="pd-top">
        <PageHead media={project && <ProjectThumb url={images[code]} title={project.title} />} back={{ to: '/projecten', label: 'Projecten' }} title={project?.client_name ?? project?.title ?? code} sub={project && [project.client_name ? project.title : null, project.site_city, code].filter(Boolean).join(', ')}>
          {project && <>
            {project.client_phone && <IconBtn icon="phone" label="Bellen" href={`tel:${project.client_phone}`} />}
            {project.client_phone && wa && <IconBtn icon="chat" label="WhatsApp" href={`https://wa.me/${wa}`} newTab />}
            {project.client_email && <IconBtn icon="mail" label="Mailen" href={`mailto:${project.client_email}?subject=${encodeURIComponent(`Je project bij Vonstruct (${code})`)}`} />}
            <IconBtn icon="person" label="Klantgegevens" on={showClient || !!clientFocus} onClick={() => setShowClient(!showClient)} />
            <IconBtn icon="cal" label="Afspraak maken" onClick={() => setParams({ tab: 'overzicht', nieuw: 'afspraak' }, { replace: true })} />
            <IconBtn icon="clock" label="Uren ingeven" onClick={() => setAddHours(true)} />
            <button className="primary" onClick={() => openNew({ kind: 'todo', project: code })}><Icon n="plus" w={2.2} />Te doen</button>
          </>}
        </PageHead>
      </div>
      {project && (showClient || clientFocus) && <div className="pd-client"><ClientPanel project={project} focus={clientFocus} onSaved={pq.reload} /></div>}
      <div className={'pd-nav' + (focus === 'fase' ? ' focus' : '')}>
        <nav className="pd-tabs pd-phases" aria-label="Overzicht, fasen en dossier van het project" ref={tabsRef}>
          {TAB_IDS.map((id) => {
            const o = n?.open[id]
            const badge = o && tab !== id ? <span className={'k-n' + (o.urgent ? ' late' : '')} title={`${o.n} open ${o.n === 1 ? 'punt' : 'punten'}`}>{o.n}</span> : null
            const ph = PHASE_TABS.find(([x]) => x === id)
            if (!ph) return <button key={id} className={'plain' + (tab === id ? ' on' : '')} onClick={() => setTab(id)}><Icon n={id === 'overzicht' ? 'home' : 'folder'} /><b>{id === 'overzicht' ? 'Overzicht' : 'Dossier'}</b>{badge}</button>
            const g = tl.gates.find((x) => x.stage === ph[1])
            const cur = tl.gates.find((x) => !x.passed)
            const closed = !['lead', 'design', 'quote', 'signed', 'production', 'installation'].includes(stage)
            const st = g?.passed ? 'done' : g && g === cur && !closed ? 'now' : ''
            return (
              <button key={id} className={'ph ' + st + (tab === id ? ' on' : '')} onClick={() => setTab(id)} title={g?.gate_label ?? undefined}>
                <Icon n={st === 'done' ? 'check' : PHASE_ICON[ph[1]]} w={st === 'done' ? 2.4 : 1.8} />
                <b>{g?.label ?? ph[2]}</b>{badge}
                {g?.due && st !== 'done' && <small>{g.due.slice(8, 10)}/{g.due.slice(5, 7)}</small>}
              </button>
            )
          })}
        </nav>
        {project && ph.data && <label className="ov-phase pd-phase">{!['lead', 'design', 'quote', 'signed', 'production', 'installation'].includes(stage) ? <b>{project.phase_label}</b> : <span className="muted small">Fase wijzigen</span>}<PhaseSelect p={project} phases={ph.data} onSaved={page.reload} /></label>}
      </div>
      {focus === 'fase' && <p className="notice">Kies rechts bij "Fase wijzigen" de fase waarin het project nu zit.</p>}
      <ErrorBox error={page.error} />
      {!pd ? (page.loading ? <Loading /> : null) : !project ? <p className="muted">Project {code} niet gevonden.</p> : <div className="pd-body"><ErrorBoundary key={tab + '/' + sub} title="Dit onderdeel kon niet getoond worden">{body}</ErrorBoundary></div>}
      {addHours && <HoursQuickAdd project={code} onClose={() => setAddHours(false)} onSaved={page.reload} />}
    </section>
  )
}

/** Samenvatting van de Intake-agent (nieuwe aanvraag of vragenlijst): wat de klant wil, wat ontbreekt, volgende stap. */
function IntakeCard({ code }: { code: string }) {
  const [x, setX] = useState<{ intake_summary: string | null; intake_missing: string | null; intake_next: string | null; intake_at: string | null } | null>(null)
  useEffect(() => { supabase.from('projects').select('intake_summary,intake_missing,intake_next,intake_at').eq('project_code', code).maybeSingle().then(({ data }) => setX(data as never)) }, [code])
  if (!x?.intake_summary) return null
  return (
    <section className="panel intake-card">
      <div className="intake-head"><b>Intake</b><span className="muted small">samengevat door VON · {x.intake_at ? new Date(x.intake_at).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' }) : ''}</span></div>
      <p className="intake-sum">{x.intake_summary}</p>
      {x.intake_missing && <p className="small"><b>Ontbreekt:</b> {x.intake_missing}</p>}
      {x.intake_next && <p className="small"><b>Volgende stap:</b> {x.intake_next}</p>}
    </section>
  )
}
