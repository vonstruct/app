import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { watchRequests } from './net'

/**
 * De lijst van Vandaag en de menutellers (29/12/2026): vooraf berekend in de database (tabel app_snapshot, elke 5 minuten),
 * hier één keer opgehaald en gedeeld door Vandaag, het menu en de projectpagina. Na een wijziging in de app wordt de lijst
 * opnieuw berekend (today_refresh), hoogstens één berekening tegelijk; lukt dat niet, dan volgt de database binnen 5 minuten.
 */
export type TodaySnapshot<T = unknown> = { items: T[]; nav: { inbox: number; von: number }; updated_at: string }
type State = { data: TodaySnapshot | null; error: string | null }
let state: State = { data: null, error: null }
let loadedAt = 0
const subs = new Set<(s: State) => void>()
/** nooit een oudere lijst over een nieuwere zetten (lezen en herberekenen kunnen elkaar kruisen) */
const newest = (d: TodaySnapshot) => (state.data && state.data.updated_at > d.updated_at ? state.data : d)
const set = (s: State) => { state = s; subs.forEach((f) => f(s)) }

let reading: Promise<void> | null = null
/** Lezen wat klaarstaat (snel). */
function read(maxAge = 0): Promise<void> {
  if (state.data && Date.now() - loadedAt < maxAge) return Promise.resolve()
  return (reading ??= (async () => {
    const { data, error } = await supabase.rpc('today_page')
    if (data) { loadedAt = Date.now(); set({ data: newest(data as TodaySnapshot), error: null }) }
    else set({ data: state.data, error: error?.message ?? 'geen antwoord' })
  })().catch((e) => set({ data: state.data, error: String(e) })).finally(() => { reading = null }))
}

let running = false, again = false
let timer: number | undefined
/** Opnieuw berekenen (na een wijziging). Nooit twee tegelijk; een wijziging tijdens het rekenen = daarna nog één keer. */
export async function refreshToday() {
  if (running) { again = true; return }
  running = true
  try {
    const { data } = await supabase.rpc('today_refresh')
    if (data) { loadedAt = Date.now(); set({ data: data as TodaySnapshot, error: null }) }
  } catch { /* de database vernieuwt zelf binnen 5 minuten */ } finally {
    running = false
    if (again) { again = false; schedule() }
  }
}
const schedule = () => { window.clearTimeout(timer); timer = window.setTimeout(refreshToday, 1200) }

const noted = new Map<string, number>()
/** Aanzetten voor de beheerder (Layout): vernieuwen na wijzigingen, bij terugkeer naar de app, en trage pagina's noteren. */
export function startToday() {
  watchRequests({
    write: schedule,
    slow: (page, ms, kind) => {
      if (Date.now() - (noted.get(page) ?? 0) < 60_000) return // één regel per pagina per minuut
      noted.set(page, Date.now())
      supabase.from('perf_log').insert({ page, ms, kind }).then(() => undefined)
    },
  })
  const onVis = () => { if (document.visibilityState === 'visible') read(60_000) }
  document.addEventListener('visibilitychange', onVis)
  const t = window.setInterval(onVis, 5 * 60_000)
  return () => { watchRequests(null); window.clearTimeout(timer); document.removeEventListener('visibilitychange', onVis); window.clearInterval(t) }
}

export function useToday<T = unknown>() {
  const [s, setS] = useState(state)
  useEffect(() => { subs.add(setS); setS(state); read(20_000); return () => { subs.delete(setS) } }, [])
  const reload = useCallback(() => { read(); }, [])
  return { data: s.data as TodaySnapshot<T> | null, error: s.error, reload }
}
/** De lijst, enkel als ze na dit tijdstip binnenkwam. */
export const todaySince = (t: number) => (state.data && loadedAt >= t ? state.data : null)
/** Seintje als er een nieuwe lijst is (projectpagina). */
export const onToday = (f: (d: TodaySnapshot) => void) => { const g = (s: State) => { if (s.data) f(s.data) }; subs.add(g); return () => { subs.delete(g) } }
/** Punten over de app zelf (back-up, sleutels, geplande taken): die staan bij Beheer, niet op het Overzicht. */
export const isSystem = (f: { category: string; kind: string }) => f.category === 'systeem' && f.kind !== 'leverancier' && f.kind !== 'partner_email'
