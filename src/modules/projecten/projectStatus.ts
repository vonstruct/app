import { supabase } from '../../core/supabase'
import { onToday, todaySince } from '../../core/today'
import { useCallback, useEffect, useState } from 'react'
import type { ProjectRow } from '../../core/projects'
import type { Flag } from '../controltower/ControlTower'
import type { Gate, Timeline } from './KeyDates'

/**
 * Alle gegevens van de projectpagina in één verzoek: RPC project_page(p_code) in Supabase (6 nov 2026, snelheid).
 * Vroeger ±17 aparte views (elk opnieuw gepland); nu één plpgsql-functie met bewaarde plannen.
 * Daaruit ook de fasen en stappen (steps.ts).
 */
export type Version = { id: string; version: number; received_at: string; exported_at: string | null; scene_title: string | null; n_cabinets: number; n_parts: number; n_errors: number; n_warnings: number }
export type CheckItem = { stage: string; stage_label: string; stage_sort: number; sort: number; template_id: number; label: string; automatic: boolean; done: boolean; done_at: string | null; done_by: string | null; na: boolean; skipped: boolean }
export type Template = { id: number; auto_rule: string | null; agenda_words: string | null }
export type PageOrder = { id: string; supplier: string; status: string; expected_at: string | null; delivered_at: string | null; ordered_by: string | null; urgency: string | null; auto_vervallen: boolean | null }
export type PagePartner = { id: string | null; partner: string; status: string; pickup_date: string | null; pickup_slot: string | null; pickup_answer: string | null; pickup_note: string | null; ready_at: string | null; picked_up_at: string | null }
export type PageTask = { id: string; text: string; due_date: string | null; kind: string | null }
export type Quote = { number: string | null; status: string; total_incl: number | null; margin_pct: number | null; external: boolean | null }
export type ProjectPage = {
  project: ProjectRow | null; versions: Version[]; timeline: Timeline | null; gates: Gate[]; checklist: CheckItem[]; templates: Template[]
  today: Flag[]; orders: PageOrder[]; partner: PagePartner | null; tasks: PageTask[]
  quotes: Quote[]; cost_groups: { cost: number; n_no_price: number; n_lines: number }[]; invoices: { amount_incl: number | null; paid_amount: number | null }[]
  ledger: { kind: string; amount: number }[]; jobs_ahead: number
}
/**
 * Projectpagina: één verzoek (RPC project_page), onthouden per project (8/11/2026).
 * Een ander tabblad vraagt niets opnieuw op; terugkeren naar een project toont meteen wat er al was en ververst op de achtergrond
 * (als het ouder is dan VERS ms). Loopt er al een verzoek voor dit project, dan wordt dat hergebruikt (nooit twee tegelijk).
 * Vroeger: elk tabblad = nieuw verzoek; snel doorklikken gaf tot 15 zware verzoeken tegelijk en legde de database stil.
 */
type PageRes = { data: ProjectPage | null; error: { message: string } | null }
const VERS = 30_000
const openPoints = (items: unknown[], code: string) => (items as Flag[]).filter((x) => x.project_code === code && x.category !== 'systeem')
const pageCache = new Map<string, { data: ProjectPage; at: number }>()
const pageInflight = new Map<string, Promise<PageRes>>()
function loadPage(code: string, force: boolean): Promise<PageRes> {
  const cur = pageInflight.get(code)
  if (cur && !force) return cur
  // opnieuw laden na een wijziging terwijl er nog een verzoek loopt: daarna één keer, nooit tegelijk
  const start: Promise<unknown> = cur ? cur.then(() => undefined, () => undefined) : Promise.resolve()
  let t0 = Date.now()
  const p: Promise<PageRes> = start
    .then(() => { t0 = Date.now(); return supabase.rpc('project_page', { p_code: code }) })
    .then(({ data, error }) => {
      // kwam er intussen een nieuwere lijst van Vandaag binnen, dan die gebruiken
      const t = data ? todaySince(t0) : null
      if (t) (data as ProjectPage).today = openPoints(t.items, code)
      if (data) pageCache.set(code, { data: data as ProjectPage, at: Date.now() })
      return { data: (data as ProjectPage | null) ?? null, error }
    }, (e: unknown) => ({ data: null, error: { message: String(e) } }))
    .finally(() => { if (pageInflight.get(code) === p) pageInflight.delete(code) })
  pageInflight.set(code, p)
  return p
}
export function useProjectPage(code: string) {
  const cached = pageCache.get(code)
  const [data, setData] = useState<ProjectPage | null>(cached?.data ?? null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(!cached)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((t) => t + 1), [])
  useEffect(() => {
    let alive = true
    const c = pageCache.get(code)
    setData(c?.data ?? null)
    setLoading(!c)
    if (c && tick === 0 && Date.now() - c.at < VERS) return
    loadPage(code, tick > 0).then((r) => {
      if (!alive) return
      if (r.data) setData(r.data)
      setError(r.error ? r.error.message : null)
      setLoading(false)
    })
    return () => { alive = false }
  }, [code, tick])
  // nieuwe lijst van Vandaag (na een wijziging): enkel de open punten van dit project vervangen, zonder de hele pagina opnieuw te vragen
  useEffect(() => onToday((t) => {
    const today = openPoints(t.items, code)
    const c = pageCache.get(code)
    if (c) pageCache.set(code, { ...c, data: { ...c.data, today } })
    setData((d) => (d ? { ...d, today } : d))
  }), [code])
  return { data, error, loading, reload }
}
