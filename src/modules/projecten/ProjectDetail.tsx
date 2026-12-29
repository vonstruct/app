import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { supabase } from '../../core/supabase'
import { toast } from '../../core/toast'
import { ErrorBoundary } from '../../core/ErrorBoundary'
import { EventFeed } from '../../core/EventFeed'
import { Icon } from '../../core/icons'
import { Drawer, IconBtn, PageHead, Pills } from '../../core/kit'
import { MailList } from '../../core/MailList'
import { openNew } from '../../core/NewMenu'
import { PhaseSelect, usePhases } from '../../core/projects'
import { ProjectThumb, useProjectImages } from '../../core/ProjectThumb'
import { ErrorBox, Loading } from '../../core/ui'
import { MailDocs } from '../bestellingen/MailDocs'
import { isLate } from '../bestellingen/groups'
import { BrochurePanel } from '../brochure/BrochurePanel'
import { DocumentsPanel } from '../documenten/DocumentsPanel'
import { PointCards, usePointActions, useRooms } from '../punten/points'
import { ClientPanel } from './ClientPanel'
import type { Timeline } from './KeyDates'
import { PHASE_ICON } from './ProjectList'
import { useProjectPage } from './projectStatus'
import { StepChecks, useAgendaTicks } from './StepChecks'
import { StepWork } from './StepWork'
import { flowOf, openStep, PHASES, resolve, SELF, type Side } from './steps'

/**
 * Projectpagina (29/12/2026): kop → 6 fasen → hoogstens 4 stappen → het werk van die stap. Ze opent op de stap waar het project nu zit.
 * Geen aparte lijst "te doen": elk punt staat in zijn stap, alles over een leverancier in zijn kaart (Bestellen), mails en documenten achter de ronde knoppen.
 * Welke stappen en welke afvinkpunten: steps.ts. Welk werk: StepWork.tsx. Alle gegevens in één verzoek (project_page), onthouden per project.
 * ?tab=<stap> (oude namen blijven werken), ?paneel=mails|documenten|klant.
 */
export function ProjectDetail() {
  const { code = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const page = useProjectPage(code), pd = page.data, project = pd?.project ?? undefined
  const phases = usePhases(), rooms = useRooms(code), a = usePointActions()
  useEffect(() => { const on = () => page.reload(); window.addEventListener('nieuw-created', on); return () => window.removeEventListener('nieuw-created', on) }, [page.reload]) // eslint-disable-line react-hooks/exhaustive-deps
  useAgendaTicks(code, pd, page.reload)
  const flow = useMemo(() => (pd?.project ? flowOf(pd, pd.gates, rooms.rest) : null), [pd, rooms.rest])
  const focus = params.get('focus'), at = flow ? resolve(flow, params.get('tab'), focus) : null
  const side = (params.get('paneel') as Side | null) ?? at?.side ?? null
  const step = flow?.steps.find((s) => s.id === at!.step), phase = step?.phase
  // wat vanzelf afvinkt en nog open is, zie je aan de stap zelf; enkel tonen wat je kan afvinken of wanneer het klaar was
  const byHand = new Set((pd?.templates ?? []).filter((t) => !t.auto_rule || ['agenda', 'measures_known'].includes(t.auto_rule)).map((t) => t.id))
  const checks = (step?.checks ?? []).filter((c) => c.done || c.na || byHand.has(c.template_id))
  const go = (tab: string) => setParams({ tab }, { replace: true })
  const setSide = (s: Side | null) => setParams({ ...(step ? { tab: step.id } : {}), ...(s ? { paneel: s } : {}) }, { replace: true })
  const saveProject = async (patch: Partial<Timeline> & { intro_at?: string | null }) => {
    const { error } = await supabase.from('projects').update(patch).eq('project_code', code)
    if (error) toast(error.message, 'err'); else { toast('Bewaard'); page.reload() }
  }
  const images = useProjectImages(project ? [code] : [])
  const wa = (project?.client_phone ?? '').replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, '').replace(/^0/, '32')
  // gsm: de gekozen fase in beeld schuiven (enkel de rij, niet de pagina)
  const bar = useRef<HTMLElement>(null)
  useEffect(() => {
    const n = bar.current, el = n?.querySelector<HTMLElement>('button.on')
    if (n && el) n.scrollLeft += el.getBoundingClientRect().left - n.getBoundingClientRect().left - (n.clientWidth - el.clientWidth) / 2
  }, [phase])
  // leveranciers: wat er nieuw is of te laat, telt bij de stap Bestellen
  const hot = rooms.orders.filter((c) => c.kind === 'loose' || c.kind === 'pickup' || isLate(c) || (c.kind === 'order' && c.news.length > 0))
  const count = (id: string, pts: { prio: number }[]) => ({ n: pts.length + (id === 'bestellen' ? hot.length : 0), late: pts.some((f) => f.prio === 1) || (id === 'bestellen' && hot.some(isLate)) })
  const Badge = ({ n, late }: { n: number; late: boolean }) => (n ? <span className={'k-n' + (late ? ' late' : '')} title={`${n} open`}>{n}</span> : null)

  return (
    <section className="pd">
      <div className="pd-top">
        <PageHead media={project && <ProjectThumb url={images[code]} name={project.client_name ?? project.title} />} back={{ to: '/overzicht', label: 'Overzicht' }} title={project?.client_name ?? project?.title ?? code}
          sub={project && [project.client_name ? project.title : null, project.site_city, code].filter(Boolean).join(', ')}>
          {project && <>
            {project.client_phone && <IconBtn icon="phone" label="Bellen" href={`tel:${project.client_phone}`} />}
            {project.client_phone && wa && <IconBtn icon="chat" label="WhatsApp" href={`https://wa.me/${wa}`} newTab />}
            <span className="k-badged"><IconBtn icon="mail" label="Mails" onClick={() => setSide('mails')} /><Badge n={rooms.mails.length} late={rooms.mails.some((f) => f.prio === 1)} /></span>
            <IconBtn icon="folder" label="Documenten" onClick={() => setSide('documenten')} />
            <IconBtn icon="person" label="Klant" onClick={() => setSide('klant')} />
            <button className="primary pd-todo" aria-label="Te doen toevoegen" onClick={() => openNew({ kind: 'todo', project: code })}><Icon n="plus" w={2.2} /><span>Te doen</span></button>
          </>}
        </PageHead>
      </div>
      <ErrorBox error={page.error} />
      {!pd ? (page.loading ? <Loading /> : null) : !project || !flow || !step ? <p className="muted">Project {code} niet gevonden.</p> : <>
        {project.phase_active === false && <p className="notice">{project.phase_label}</p>}
        <nav className="pf" aria-label="Fasen" ref={bar}>
          {flow.phases.map((p, i) => {
            const own = flow.steps.filter((s) => s.phase === p.id), b = p.id === 'voorbereiding' ? count('bestellen', own.flatMap((s) => s.points)) : p
            return (
              <button key={p.id} className={p.state + (phase === p.id ? ' on' : '')} aria-current={phase === p.id ? 'step' : undefined} onClick={() => go(openStep(flow, p.id))}>
                <Icon n={p.state === 'done' ? 'check' : PHASE_ICON[PHASES[i].stage]} w={p.state === 'done' ? 2.4 : 1.8} /><b>{p.label}</b>
                {p.due && p.state !== 'done' && <small>{p.due.slice(8, 10)}/{p.due.slice(5, 7)}</small>}
                <Badge n={b.n} late={b.late} />
              </button>
            )
          })}
        </nav>
        <nav className="pst" aria-label="Stappen">
          {flow.steps.filter((s) => s.phase === phase).map((s) => (
            <button key={s.id} className={s.state + (s.id === step.id ? ' on' : '')} aria-current={s.id === step.id ? 'step' : undefined} onClick={() => go(s.id)}>
              <Icon n={s.state === 'done' ? 'check' : s.icon} w={s.state === 'done' ? 2.4 : 1.8} /><b>{s.label}</b><Badge {...count(s.id, s.points)} />
            </button>
          ))}
        </nav>
        <div className="pd-body">
          <PointCards key={step.id} list={step.points.filter((f) => !SELF.has(f.kind))} a={a} hideWho tone="prijs" />
          <ErrorBoundary key={'w' + step.id} title="Dit onderdeel kon niet getoond worden">
            <StepWork step={step.id} project={project} page={pd} go={go} reload={page.reload} saveProject={saveProject} />
          </ErrorBoundary>
          {checks.length > 0 && <section className="panel st-box"><StepChecks project={project} page={pd} checks={checks} later={step.state === 'later'} onSaved={page.reload} /></section>}
        </div>
      </>}
      {project && side === 'mails' && <Drawer wide title="Mails" sub={project.client_name} icon="mail" tone="mails" onClose={() => setSide(null)}>
        <PointCards list={rooms.mails} a={a} tone="mails" hideWho /><MailList project={code} limit={60} />
      </Drawer>}
      {project && side === 'documenten' && <Drawer wide title="Documenten" sub={project.client_name} icon="folder" tone="bestellen" onClose={() => setSide(null)}><Files code={code} first={params.get('tab') === 'tijdlijn' ? 'activiteit' : 'documenten'} /></Drawer>}
      {project && side === 'klant' && <Drawer title={project.client_name ?? 'Klant'} sub={project.title} icon="person" onClose={() => setSide(null)}>
        <ClientPanel project={project} focus={focus && focus !== 'fase' ? focus : null} onSaved={page.reload} />
        {phases.data && <label className="pd-fase">Fase van het project<PhaseSelect p={project} phases={phases.data} onSaved={page.reload} /></label>}
      </Drawer>}
      {a.el}
    </section>
  )
}

function Files({ code, first }: { code: string; first: 'documenten' | 'activiteit' }) {
  const [v, setV] = useState<'documenten' | 'leveranciers' | 'brochure' | 'activiteit'>(first)
  return <>
    <Pills label="Documenten" active={v} onPick={setV} items={[{ key: 'documenten', label: 'Tekeningen en foto’s' }, { key: 'leveranciers', label: 'Leveranciers' }, { key: 'brochure', label: 'Brochure' }, { key: 'activiteit', label: 'Activiteit' }]} />
    {v === 'documenten' ? <DocumentsPanel project={code} /> : v === 'leveranciers' ? <MailDocs project={code} /> : v === 'brochure' ? <BrochurePanel project={code} /> : <EventFeed project={code} title="Activiteit" limit={40} />}
  </>
}
