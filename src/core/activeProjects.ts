import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { onToday } from './today'
import type { ProjectProgress, ProjectRow } from './projects'

/**
 * De lopende projecten met hun volgende stap (29/12/2026): één keer opgehaald en gedeeld door het menu links en het Overzicht.
 * Vernieuwt samen met de lijst van wat er te doen is (na een wijziging in de app, anders hoogstens om de 5 minuten).
 */
export type ActiveProject = ProjectRow & { progress: ProjectProgress | null }
type State = { data: ActiveProject[] | null; error: string | null }
let state: State = { data: null, error: null }
let at = 0, seen = ''
const subs = new Set<(s: State) => void>()
const set = (s: State) => { state = s; subs.forEach((f) => f(s)) }

let busy: Promise<void> | null = null
const load = () => (busy ??= (async () => {
  const [p, g] = await Promise.all([
    supabase.from('app_projects').select('*').eq('phase_active', true),
    supabase.from('app_project_progress').select('*'),
  ])
  if (p.error) { set({ data: state.data, error: p.error.message }); return }
  const prog = new Map(((g.data ?? []) as ProjectProgress[]).map((x) => [x.project_code, x]))
  at = Date.now()
  // wat het verst staat bovenaan; binnen dezelfde fase het laatst gewijzigde
  const rows = (p.data as ProjectRow[]).map((x) => ({ ...x, progress: prog.get(x.project_code) ?? null }))
    .sort((a, b) => (b.stage_sort ?? b.phase_sort ?? 0) - (a.stage_sort ?? a.phase_sort ?? 0) || (b.last_activity ?? '').localeCompare(a.last_activity ?? ''))
  set({ data: rows, error: null })
})().catch((e) => set({ data: state.data, error: String(e) })).finally(() => { busy = null }))

export function useActiveProjects() {
  const [s, setS] = useState(state)
  useEffect(() => {
    subs.add(setS); setS(state)
    if (!state.data || Date.now() - at > 60_000) load()
    const off = onToday((d) => {
      if (d.updated_at === seen) return
      const first = !seen
      seen = d.updated_at
      if (!first) load()
    })
    return () => { subs.delete(setS); off() }
  }, [])
  return { ...s, reload: load }
}

/** Hoeveel punten er bij een project op jou wachten (zonder voorstellen van VON en zonder "ter info"). */
export const openPoints = (items: { project_code: string | null; category: string; kind: string; prio: number }[] | undefined, code: string) =>
  (items ?? []).filter((f) => f.project_code === code && f.category !== 'systeem' && f.kind !== 'von_voorstel' && f.prio < 3).length
