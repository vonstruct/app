import { useMemo } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { HoursQuickAdd } from '../../core/Hours'
import { Icon } from '../../core/icons'
import { PageHead, Tiles, type TileItem } from '../../core/kit'
import { ProjectThumb, useProjectImages } from '../../core/ProjectThumb'
import { ErrorBox, Loading } from '../../core/ui'
import { gatesOf, usePhases } from '../../core/projects'
import { useActiveProjects } from '../../core/activeProjects'
import { isLate, type Rubriek } from '../bestellingen/groups'
import { useDocCount } from '../bestellingen/store'
import { PointCards, usePointActions, useRooms } from '../punten/points'
import { BigProject, Geld, Recent, usePayables, Week, useWeekEvents } from './OverzichtDelen'

/**
 * Overzicht (29/12/2026, "het moet allemaal aan elkaar hangen"): de projecten met hun volgende stap, en deuren naar de andere pagina's met wat daar ligt.
 * Daaronder (30/12/2026) de blokken uit OverzichtDelen: grote projectkaart, komende 7 dagen, geld, net gebeurd.
 * Hier staat niets dat ergens anders thuishoort; enkel losse punten zonder project of pagina staan onderaan.
 */
/** oude links naar een tegel van het vorige Overzicht */
const OLD: Record<string, string> = { ophalen: '/bestellingen?v=ophalen', bestellen: '/bestellingen', mails: '/inbox', betalen: '/geld', von: '/von' }

export function Overzicht() {
  const projects = useActiveProjects(), phases = usePhases()
  const r = useRooms(), a = usePointActions(), docs = useDocCount(), week = useWeekEvents(), pay = usePayables(), visits = week.visits
  const [params, setParams] = useSearchParams()
  const images = useProjectImages((projects.data ?? []).map((p) => p.project_code))
  const old = OLD[params.get('v') ?? '']
  // ?uren=<opdracht>: uren ingeven (punt "Uren invullen")
  const uren = params.get('uren')
  const n = useMemo(() => {
    const count = (...ks: Rubriek[]) => { const l = r.orders.filter((c) => ks.includes(c.rub)); return { n: l.length, late: l.some(isLate) } }
    return { bestellen: count('bestellen', 'nakijken'), eerst: count('bestellen').n, onderweg: count('onderweg'), ophalen: count('ophalen') }
  }, [r.orders])
  if (old) return <Navigate to={old} replace />
  const late = (l: { prio: number }[]) => l.some((f) => f.prio === 1)
  const doors: TileItem[] = [
    { key: 'bestellen', label: 'Bestellen', icon: 'cart', tone: 'bestellen', n: n.bestellen.n + (docs ? 1 : 0), late: n.bestellen.late, to: '/bestellingen?v=' + (n.eerst || !(n.bestellen.n + docs) ? 'bestellen' : 'nakijken') },
    { key: 'onderweg', label: 'Onderweg', icon: 'truck', tone: 'mails', ...n.onderweg, to: '/bestellingen?v=onderweg' },
    { key: 'ophalen', label: 'Ophalen', icon: 'box', tone: 'ophalen', ...n.ophalen, to: '/bestellingen?v=ophalen' },
    { key: 'mails', label: 'Mails', icon: 'mail', tone: 'mails', n: r.mails.length, late: late(r.mails), to: '/inbox' },
    { key: 'geld', label: 'Betalen', icon: 'euro', tone: 'betalen', n: r.pay.length, late: late(r.pay), to: '/geld' },
    { key: 'agenda', label: 'Agenda', icon: 'cal', tone: 'klant', n: visits.n, late: visits.today, to: '/agenda' },
  ]
  // nog niet geladen of mislukt: geen getal (dus ook niet "niets")
  const shown = r.ready ? doors : doors.map((d) => (d.key === 'agenda' ? d : { ...d, n: undefined, late: false }))
  const gates = gatesOf(phases.data ?? [])
  // tot twee projecten: grote kaarten met de fasen; meer: compacte kaarten naast elkaar
  const big = (projects.data?.length ?? 0) <= 2
  const active = new Set((projects.data ?? []).map((p) => p.project_code))
  // punten van een project staan in het project; enkel wat nergens anders thuishoort komt hier (prijslijsten: Beheer)
  const loose = r.rest.filter((f) => !(f.project_code && active.has(f.project_code)) && f.kind !== 'leverancier')
  return (
    <section className="ozv">
      <PageHead title="Overzicht"><Link to="/projecten" className="btn-plain">Alle projecten</Link></PageHead>
      {uren && <HoursQuickAdd jobId={uren} onClose={() => setParams({}, { replace: true })} onSaved={r.reload} />}
      <Tiles label="Wat er ligt" items={shown} />
      <div className="ob-grid">
      <div className="ob-main">
      {projects.data && phases.data ? (big ? projects.data.map((p) => {
          const mine = r.rest.filter((f) => f.project_code === p.project_code)
          return <BigProject key={p.project_id} p={p} gates={gates} image={images[p.project_code]} points={{ n: mine.length, late: late(mine) }} cards={r.orders} />
        }) : (
        <ul className="oc-grid" aria-label="Projecten">
          {projects.data.map((p) => {
            const cur = p.stage_sort ?? p.phase_sort ?? 0, mine = r.rest.filter((f) => f.project_code === p.project_code), to = `/projecten/${encodeURIComponent(p.project_code)}`
            return (
              <li key={p.project_id} className="oc">
                <Link to={to} className="oc-top">
                  <ProjectThumb url={images[p.project_code]} name={p.client_name ?? p.title} />
                  <span><b>{p.client_name ?? p.title ?? p.project_code}</b>{p.client_name && <small>{p.title}</small>}</span>
                </Link>
                <div className="oc-phase"><span className="ozv-bars" aria-hidden="true">{gates.map((g) => <i key={g.phase} className={g.sort < cur ? 'done' : g.sort === cur ? 'now' : ''} />)}</span><span>{gates.find((g) => g.sort === cur)?.label ?? p.stage_label}</span></div>
                <Link to={to} className="oc-next"><span>{p.progress?.next_item ?? 'Openen'}</span>{mine.length > 0 && <i className={'k-count' + (late(mine) ? ' late' : '')} title={`${mine.length} punten`}>{mine.length}</i>}<Icon n="go" w={2.2} /></Link>
              </li>
            )
          })}
        </ul>
      )) : projects.error || phases.error ? <ErrorBox error={projects.error ?? phases.error} /> : <Loading />}
      <Week events={week.list} failed={week.failed} cards={r.orders} pay={pay.data ?? []} projects={projects.data ?? []} />
      </div>
      <div className="ob-side"><Geld pay={pay.data ?? []} payReady={!!pay.data} /><Recent /></div>
      </div>
      {!r.ready && r.error && <div className="ozv-fail" role="alert"><b>Niet alles kon laden</b><p className="muted">Je punten zijn er nog, ze konden enkel niet getoond worden.</p><button className="ozv-again" onClick={r.reload}>Opnieuw</button></div>}
      {loose.length > 0 && <section className="oc-loose"><h2>Nog los</h2><PointCards list={loose} a={a} /></section>}
      {a.el}
    </section>
  )
}
