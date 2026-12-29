import { toast } from './toast'
import { supabase } from './supabase'
import { useQuery } from './useQuery'

/** Rij uit de view app_projects (alles wordt in Supabase berekend). */
export type ProjectRow = {
  project_id: string
  project_code: string
  title: string | null
  phase: string
  phase_label: string | null
  phase_sort: number | null
  phase_active: boolean | null
  target_install_week: string | null
  install_start?: string | null
  install_end?: string | null
  site_street: string | null
  site_postal_code: string | null
  site_city: string | null
  client_id: string
  client_number: number | null
  client_name: string | null
  client_email: string | null
  client_phone: string | null
  n_versions: number
  last_version: number | null
  last_received: string | null
  scene_title: string | null
  n_cabinets: number | null
  n_parts: number | null
  n_errors: number | null
  n_warnings: number | null
  optimizer_status: string | null
  cost_status: string | null
  optimizer_ok: boolean | null
  cost_ok: boolean | null
  cost_total: number | null
  n_missing_prices: number
  last_activity: string | null
  days_idle: number | null
  stage: string | null
  stage_label: string | null
  stage_sort: number | null
  stage_gate: string | null
  intro_at: string | null
  lead_source: string | null
  survey_status: string | null
  /** wanneer de vragenlijst naar de klant ging (enkel via project_page) */
  survey_requested_at?: string | null
}

export type Phase = { phase: string; sort: number; label: string; active: boolean; idle_days: number | null; stage: string | null; selectable: boolean; gate: string | null }

/** De stage gates van de pijplijn (actieve, kiesbare fases). */
export const gatesOf = (phases: Phase[]) => phases.filter((p) => p.selectable && p.active)

export const useProjects = () =>
  useQuery<ProjectRow[]>(() => supabase.from('app_projects').select('*').order('last_activity', { ascending: false }), [])
export const usePhases = () => useQuery<Phase[]>(() => supabase.from('project_phases').select('*').order('sort'), [])

export const fmtWhen = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''

export const relDays = (iso: string | null) => {
  if (!iso) return ''
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
  return d <= 0 ? 'vandaag' : d === 1 ? 'gisteren' : `${d} dagen geleden`
}

/** Fase kiezen; vraagt eerst bevestiging (7 nov 2026: één verkeerde tik op de gsm wijzigde meteen de fase), dan bewaren in Supabase. */
export function PhaseSelect({ p, phases, onSaved }: { p: ProjectRow; phases: Phase[]; onSaved: () => void }) {
  return (
    <select
      className="phase-select"
      value={p.phase}
      onClick={(e) => e.stopPropagation()}
      onChange={async (e) => {
        const to = phases.find((ph) => ph.phase === e.target.value)?.label ?? e.target.value
        if (!confirm(`Fase van ${p.project_code} wijzigen naar "${to}"?`)) { e.target.value = p.phase; return }
        const { error } = await supabase.from('projects').update({ phase: e.target.value }).eq('id', p.project_id)
        toast(error ? 'Fase niet bewaard: ' + error.message : 'Fase gewijzigd', error ? 'err' : 'ok')
        onSaved()
      }}
    >
      {phases.filter((ph) => ph.selectable || ph.phase === p.phase).map((ph) => (
        <option key={ph.phase} value={ph.phase}>
          {ph.label}
        </option>
      ))}
    </select>
  )
}

export type ProjectPlanning = { project_code: string; jobs_open: number; jobs_unconfirmed: number; jobs_changed: number; next_at: string | null; next_title: string | null }

export type ProjectProgress = { project_code: string; stage_total: number; stage_done: number; total: number; done: number; next_item: string | null }
/** Plaatsing leesbaar: "vr 13 nov → ma 16 nov" (met datum) of "wk 46 · 9–15 nov" (enkel week). */
const shortD = (d: Date) => d.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' })
export function installLabel(p: { target_install_week: string | null; install_start?: string | null; install_end?: string | null }) {
  if (p.install_start) {
    const a = new Date(p.install_start + 'T12:00'), b = p.install_end ? new Date(p.install_end + 'T12:00') : null
    return shortD(a) + (b && p.install_end !== p.install_start ? ' → ' + shortD(b) : '')
  }
  const m = p.target_install_week?.match(/^(\d{4})-W(\d{1,2})$/)
  if (!m) return p.target_install_week ? 'week ' + p.target_install_week : '—'
  const y = Number(m[1]), w = Number(m[2])
  const jan4 = new Date(y, 0, 4, 12); const mon = new Date(jan4); mon.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7) + (w - 1) * 7)
  const sun = new Date(mon); sun.setDate(mon.getDate() + 6)
  const f = (d: Date) => d.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' })
  return `wk ${w} · ${mon.getMonth() === sun.getMonth() ? mon.getDate() : f(mon)}–${f(sun)}`
}
