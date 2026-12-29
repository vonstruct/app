import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { supabase } from '../../core/supabase'
import { DateTimeInput } from '../../core/DateInput'
import { fmtDate } from '../../core/format'
import { HoursQuickAdd } from '../../core/Hours'
import { Icon } from '../../core/icons'
import { Drawer, Help } from '../../core/kit'
import type { ProjectRow } from '../../core/projects'
import { useQuery } from '../../core/useQuery'
import { YukiHistory } from '../../core/YukiHistory'
import { Orders } from '../bestellingen/Orders'
import { BrochurePanel } from '../brochure/BrochurePanel'
import { Invoices } from '../facturen/Invoices'
import { NacalcPanel } from '../nacalculatie/NacalcPanel'
import { QuotePanel } from '../offerte/QuotePanel'
import { HandoverPanel } from '../oplevering/HandoverPanel'
import { Compare } from './Compare'
import { DatesForm, localDt, type Timeline } from './KeyDates'
import { LeadActions } from './LeadActions'
import { PartnerOrderPanel } from './PartnerOrderPanel'
import { PlanningPanel } from './PlanningPanel'
import { ProductionPanel } from './ProductionPanel'
import type { ProjectPage, Version } from './projectStatus'
import { QuoteGaps } from './QuoteGaps'
import { RecalcButton } from './RecalcButton'
import { SurveyPanel } from './SurveyPanel'
import { versionTabs, VERSION_TAB_ALIAS } from './tabs'
import { Controle } from './tabs/Controle'
import { Projectkosten } from './tabs/Kosten'
import { VersionStats } from './tabs/Overzicht'

type Props = { step: string; project: ProjectRow; page: ProjectPage; go: (tab: string) => void; reload: () => void; saveProject: (p: Partial<Timeline> & { intro_at?: string | null }) => Promise<void> }

/** Het werk van één stap (steps.ts): telkens één ding, met wat je er nodig hebt. */
export function StepWork({ step, project, page, go, reload, saveProject }: Props) {
  const code = project.project_code
  switch (step) {
    case 'kennismaking': return <><Intro project={project} save={saveProject} /><IntakeCard code={code} /></>
    case 'vragenlijst': return <><LeadActions p={project} onDone={reload} part="portaal" /><SurveyPanel code={code} focus={false} /></>
    case 'go': return <LeadActions p={project} onDone={reload} part="go" />
    case 'tekening': return <Drawing code={code} versions={page.versions} />
    case 'kleuren': return <BrochurePanel project={code} />
    case 'kosten': return page.versions.length ? <CostSheet versions={page.versions} reload={reload} /> : <NoDrawing code={code} />
    case 'aanvullen': return <QuoteGaps project={code} onQuote={() => go('versturen')} onSaved={reload} />
    case 'versturen': case 'getekend': return <QuotePanel project={code} />
    case 'voorschot': return <Money project={project} />
    case 'factuur': return <><Money project={project} /><NacalcPanel project={code} /></>
    case 'bestellen': return <Orders project={code} />
    case 'materiaal': return <Orders project={code} start="onderweg" />
    case 'datum': return page.timeline ? <section className="panel"><DatesForm t={page.timeline} save={saveProject} /></section> : null
    case 'pakket': return <ProductionPanel project={code} />
    case 'klaar': case 'ophalen': return <Partner code={code} go={go} has={!!page.partner} />
    case 'plaatsen': return <Install project={project} />
    case 'oplevering': case 'puntjes': return <HandoverPanel project={code} />
    default: return null
  }
}

/** Wanneer was of is de kennismaking? */
function Intro({ project, save }: { project: ProjectRow; save: Props['saveProject'] }) {
  const cur = localDt(project.intro_at)
  const [v, setV] = useState(cur)
  return (
    <section className="panel st-form">
      <label>Kennismaking<DateTimeInput value={v} onChange={(e) => setV(e.target.value)} /></label>
      {v !== cur && <button className="primary" onClick={() => save({ intro_at: v ? new Date(v).toISOString() : null })}>Bewaren</button>}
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
      <div className="intake-head"><b>Wat de klant wil</b><span className="muted small">samengevat door VON{x.intake_at ? ', ' + new Date(x.intake_at).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' }) : ''}</span></div>
      <p className="intake-sum">{x.intake_summary}</p>
      {x.intake_missing && <p className="small"><b>Ontbreekt:</b> {x.intake_missing}</p>}
      {x.intake_next && <p className="small"><b>Volgende stap:</b> {x.intake_next}</p>}
    </section>
  )
}

const NoDrawing = ({ code }: { code: string }) => <section className="panel"><p className="muted">Nog geen ontwerp uit PaletteCAD. Vul projectcode <b>{code}</b> in bij "Project" en klik op de knop Supabase.</p></section>

/** De laatste tekening: aantallen en wat je moet nakijken; oudere versies en vergelijken op vraag. */
function Drawing({ code, versions }: { code: string; versions: Version[] }) {
  const [more, setMore] = useState(false)
  const [a, setA] = useState<number | null>(null), [b, setB] = useState<number | null>(null)
  const v = versions[0]
  if (!v) return <NoDrawing code={code} />
  const va = versions.find((x) => x.version === (a ?? versions[1]?.version)), vb = versions.find((x) => x.version === (b ?? v.version))
  const pick = (val: number, set: (n: number) => void, label: string) => <select aria-label={label} value={val} onChange={(e) => set(Number(e.target.value))}>{versions.map((x) => <option key={x.id} value={x.version}>v{x.version} · {fmtDate(x.received_at)}</option>)}</select>
  return (
    <>
      <section className="panel">
        <h2>Versie {v.version} <small className="muted">{fmtDate(v.received_at)}</small></h2>
        <VersionStats dvId={v.id} />
      </section>
      <section className="panel"><Controle dvId={v.id} compact /></section>
      {versions.length > 1 && <button className="k-more" aria-expanded={more} onClick={() => setMore(!more)}><Icon n="clock" />{more ? 'Vergelijken sluiten' : 'Vergelijken met een oudere versie'}</button>}
      {more && va && vb && <section className="panel"><div className="toolbar">{pick(va.version, setA, 'Van versie')}<span>met</span>{pick(vb.version, setB, 'Naar versie')}</div><Compare from={va} to={vb} /></section>}
    </>
  )
}

/** Alle kosten op één blad: elke rubriek klapt open; "details" = alles van die rubriek (tekening, formaten, keuzes) in het paneel. */
function CostSheet({ versions, reload }: { versions: Version[]; reload: () => void }) {
  const [params, setParams] = useSearchParams()
  const asked = versions.find((x) => String(x.version) === params.get('v')) ?? versions[0]
  const [ver, setVer] = useState(0)
  const r0 = params.get('rubriek') ?? '', rub = versionTabs.find((t) => t.id === (VERSION_TAB_ALIAS[r0] ?? r0))
  const set = (p: { v?: number; rubriek?: string | null }) => setParams((o) => {
    if (p.v != null) { if (p.v === versions[0].version) o.delete('v'); else o.set('v', String(p.v)) }
    if (p.rubriek !== undefined) { if (p.rubriek) o.set('rubriek', p.rubriek); else o.delete('rubriek') }
    o.set('tab', 'kosten'); return o
  }, { replace: true })
  const Detail = rub?.component
  return (
    <section className="panel cost-sheet">
      <div className="k-acts k-bar">
        <select aria-label="Versie van het ontwerp" value={asked.version} onChange={(e) => set({ v: Number(e.target.value) })}>{versions.map((x) => <option key={x.id} value={x.version}>Versie {x.version} · {fmtDate(x.received_at)}</option>)}</select>
        <button onClick={() => set({ rubriek: 'kasten' })}><Icon n="kast" />Kasten</button>
        <RecalcButton dvId={asked.id} onDone={() => { setVer((x) => x + 1); reload() }} />
      </div>
      <Projectkosten key={asked.id + ver} dvId={asked.id} onRubriek={(t) => set({ rubriek: t })} />
      {rub && Detail && <Drawer wide title={rub.label} sub={`Versie ${asked.version}`} icon={rub.icon} tone="prijs" onClose={() => { set({ rubriek: null }); setVer((x) => x + 1) }}><Detail key={ver} dvId={asked.id} /></Drawer>}
    </section>
  )
}

function Money({ project }: { project: ProjectRow }) {
  return <>
    <Invoices project={project.project_code} />
    <section className="panel"><h2>In Yuki <Help>Facturen en betalingen uit de boekhouding die bij dit project horen: het offertenummer staat in de omschrijving, of het is een factuur van de app.</Help></h2><YukiHistory clientId={project.client_id} project={project.project_code} /></section>
  </>
}

/** Productie bij de partner: klaar en ophalen. */
function Partner({ code, go, has }: { code: string; go: (tab: string) => void; has: boolean }) {
  const tm = useQuery<boolean>(async () => {
    const { data, error } = await supabase.from('rule_settings').select('value').eq('key', 'productie_testmodus').maybeSingle()
    return { data: (data as { value: { aan?: boolean } } | null)?.value?.aan !== false, error }
  }, [])
  if (!has) return <section className="panel"><p className="muted">Er is nog niets doorgegeven aan de productiepartner.</p><button onClick={() => go('pakket')}>Naar Pakket</button></section>
  return <PartnerOrderPanel project={code} test={tm.data !== false} />
}

function Install({ project }: { project: ProjectRow }) {
  const [hours, setHours] = useState(false)
  return <>
    <PlanningPanel project={project} />
    <div className="k-acts"><button onClick={() => setHours(true)}><Icon n="clock" />Uren ingeven</button></div>
    {hours && <HoursQuickAdd project={project.project_code} onClose={() => setHours(false)} onSaved={() => undefined} />}
  </>
}
