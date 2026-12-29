import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PROJECTEN, SectionTabs } from '../../core/Section'
import { Icon, type IconName } from '../../core/icons'
import { Empty, PageHead, Tiles } from '../../core/kit'
import { ProjectThumb, useProjectImages } from '../../core/ProjectThumb'
import { ErrorBox, Loading } from '../../core/ui'
import { useToday } from '../../core/today'
import { gatesOf, installLabel, usePhases, useProjects, type ProjectRow } from '../../core/projects'
import { openNew } from '../../core/NewMenu'

/** Pictogram per fase, overal hetzelfde (lijst en projectpagina). */
export const PHASE_ICON: Record<string, IconName> = { lead: 'chat', design: 'pen', quote: 'doc', signed: 'clip', production: 'saw', installation: 'hammer' }

/** Projecten (29/12/2026): tegels = de 6 fasen als filter, kaarten zoals op het Overzicht. De cijfers van een project staan op de projectpagina. */
export function ProjectList() {
  const q = useProjects()
  const ph = usePhases()
  const today = useToday<{ project_code: string | null; prio: number; category: string }>()
  const [search, setSearch] = useState('')
  const [params, setParams] = useSearchParams()
  // ?nieuw=<client_id> (oude links) opent meteen "Aanvraag of project" voor die klant
  const newFor = params.get('nieuw')
  useEffect(() => { if (newFor) { openNew({ kind: 'aanvraag', client: newFor }); setParams({}, { replace: true }) } }, [newFor, setParams])
  const phase = params.get('fase')
  const gates = gatesOf(ph.data ?? [])
  const stageOf = (p: ProjectRow) => (p.phase_active === false ? 'af' : p.stage ?? p.phase)
  const needle = search.trim().toLowerCase()
  const all = q.data ?? []
  const rows = all
    .filter((p) => (needle ? [p.project_code, p.title, p.client_name, p.site_city, p.scene_title].some((v) => (v ?? '').toLowerCase().includes(needle)) : phase ? stageOf(p) === phase : p.phase_active !== false))
    .sort((a, b) => (b.stage_sort ?? b.phase_sort ?? 0) - (a.stage_sort ?? a.phase_sort ?? 0))
  const images = useProjectImages(rows.slice(0, 60).map((p) => p.project_code))
  const points = (code: string) => (today.data?.items ?? []).filter((f) => f.project_code === code && f.category !== 'systeem' && f.prio < 3)

  return (
    <section>
      <PageHead title="Projecten" help={<>Een nieuw project maak je met de gouden <b>+</b>. Vul de projectcode in PaletteCAD in: elke upload wordt dan een nieuwe versie van dat project.</>}>
        <input className="search-input" type="search" placeholder="Zoeken" aria-label="Zoek op code, klant of gemeente" value={search} onChange={(e) => setSearch(e.target.value)} />
      </PageHead>
      <SectionTabs tabs={PROJECTEN} label="Projecten" />
      <ErrorBox error={q.error ?? ph.error} />
      {q.loading || ph.loading ? <Loading /> : (
        <>
          <Tiles label="Fasen" active={needle ? undefined : phase ?? undefined} onPick={(k) => { setSearch(''); setParams(k === phase ? {} : { fase: k }, { replace: true }) }}
            items={[...gates.map((g) => ({ key: g.phase, label: g.label, icon: PHASE_ICON[g.phase] ?? 'clip', tone: 'klant' as const, n: all.filter((p) => stageOf(p) === g.phase).length })),
              { key: 'af', label: 'Afgesloten', icon: 'check' as const, tone: 'taken' as const, n: all.filter((p) => stageOf(p) === 'af').length }]} />
          {!rows.length ? <Empty>Geen projecten</Empty> : (
            <ul className="pl-grid">
              {rows.map((p) => {
                const cur = p.phase_active === false ? 99 : p.stage_sort ?? p.phase_sort ?? 0, todo = points(p.project_code)
                const when = p.install_start || p.target_install_week ? installLabel(p) : null
                return (
                  <li key={p.project_id}>
                    <Link to={`/projecten/${encodeURIComponent(p.project_code)}`} className="pl-card">
                      <span className="pl-img"><ProjectThumb url={images[p.project_code]} title={p.title} />{todo.length > 0 && <span className={'k-n' + (todo.some((f) => f.prio === 1) ? ' late' : '')} title={`${todo.length} te doen`}>{todo.length}</span>}</span>
                      <span className="pl-body">
                        <b>{p.client_name || p.title || p.scene_title || p.project_code}</b>
                        <span className="muted">{[p.client_name ? p.title : null, p.site_city].filter(Boolean).join(', ') || p.project_code}</span>
                        <span className="pl-line"><Icon n={p.phase_active === false ? 'check' : PHASE_ICON[p.stage ?? ''] ?? 'clip'} />{p.phase_label}</span>
                        <span className="ozv-bars" aria-hidden="true">{gates.map((g) => <i key={g.phase} className={g.sort < cur ? 'done' : g.sort === cur ? 'now' : ''} />)}</span>
                        {when && <span className="pl-line"><Icon n="cal" />{when}</span>}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
