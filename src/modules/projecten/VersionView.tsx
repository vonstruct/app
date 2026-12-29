import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { supabase } from '../../core/supabase'
import { useQuery } from '../../core/useQuery'
import { ErrorBox, Loading } from '../../core/ui'
import { PageHead, Tiles } from '../../core/kit'
import { fmtDate } from '../../core/format'
import { versionTabs, VERSION_TAB_ALIAS } from './tabs'
import { RecalcButton } from './RecalcButton'

type DV = {
  id: string
  version: number
  received_at: string
  scene_title: string | null
  n_cabinets: number
  n_parts: number
  n_errors: number
  n_warnings: number
  payload: { project?: Record<string, string | undefined> }
}

export function VersionView() {
  const { code = '', version = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const asked = params.get('tab') ?? ''
  const wanted = VERSION_TAB_ALIAS[asked] ?? asked
  const tab = versionTabs.some((t) => t.id === wanted) ? wanted : versionTabs[0].id
  const setTab = (id: string) => setParams({ tab: id }, { replace: true })
  const q = useQuery<DV>(
    () =>
      supabase
        .from('design_versions')
        .select('id, version, received_at, scene_title, n_cabinets, n_parts, n_errors, n_warnings, payload->project')
        .eq('project_code', code)
        .eq('version', Number(version))
        .maybeSingle()
        .then((r) => ({ data: r.data ? ({ ...r.data, payload: { project: (r.data as { project?: Record<string, string> }).project } } as unknown as DV) : null, error: r.error })),
    [code, version],
  )
  const [rev, setRev] = useState(0)
  const dv = q.data
  const p = dv?.payload.project ?? {}
  const Active = versionTabs.find((t) => t.id === tab)!.component

  return (
    <section>
      <p className="crumbs">
        <Link to="/projecten">Projecten</Link> / <Link to={`/projecten/${encodeURIComponent(code)}`}>{code}</Link> / v{version}
      </p>
      <ErrorBox error={q.error} />
      {!q.loading && !q.error && !dv ? (
        <div className="card">
          <p>Versie {version} van {code} bestaat niet meer (oude versies worden opgeruimd).</p>
          <Link to={`/projecten/${encodeURIComponent(code)}?tab=ontwerp`}>Naar de huidige versie van {code} →</Link>
        </div>
      ) : q.loading || !dv ? (
        <Loading />
      ) : (
        <>
          <PageHead back={{ to: `/projecten/${encodeURIComponent(code)}?tab=versies`, label: 'het project' }} title={<>{p.customer ?? code} <span className="muted">v{dv.version}</span></>}
            sub={[dv.scene_title, `ontvangen ${fmtDate(dv.received_at)}`].filter(Boolean).join(', ')}>
            <RecalcButton dvId={dv.id} onDone={() => setRev((r) => r + 1)} />
          </PageHead>
          <Tiles label="Rubrieken" active={tab} onPick={setTab} items={versionTabs.map((t) => ({ key: t.id, label: t.label, icon: t.icon, tone: t.id === 'controle' ? 'betalen' : ['projectkosten', 'productiekosten'].includes(t.id) ? 'prijs' : 'klant',
            n: t.id === 'controle' ? (dv.n_errors ?? 0) + (dv.n_warnings ?? 0) || undefined : undefined, late: !!dv.n_errors }))} />
          <Active key={rev} dvId={dv.id} />
        </>
      )}
    </section>
  )
}
