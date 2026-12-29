import { useEffect, useState } from 'react'
import { supabase } from '../../core/supabase'
import { onToday } from '../../core/today'

/**
 * Bestellingen per leverancier (tabel `orders`, view `app_orders` berekent "bestellen vóór" uit nodig-op − levertermijn − buffer) en de
 * productie bij een partner (view `app_partner_orders`). Eén keer opgehaald en gedeeld door het Overzicht, het menu, Bestellen en de projectpagina.
 */
export type Delivery = 'levering' | 'ophalen' | 'klant' | 'onderaannemer'
export type Order = {
  id: string; project_code: string; supplier: string; ordered_by: string | null; categories: string[] | null
  status: string; needed_by: string | null; needed_by_manual: boolean; lead_days: number | null; lead_days_eff: number
  order_by: string | null; ordered_at: string | null; expected_at: string | null; delivered_at: string | null
  reference: string | null; amount: number | null; n_lines: number; note: string | null; urgency: string; manual?: boolean
  client_name: string | null; project_title: string | null
  shipped_at?: string | null; actual_amount?: number | null; n_docs?: number
  needed_src?: string | null; expected_src?: string | null; lead_src?: string | null
  delivery?: Delivery | null; pickup_by?: string | null; items_text?: string | null
  /** einde plaatsing als het tot dan mag binnenkomen (niet voor platen/kanten); order_by_last = uiterlijk bestellen */
  ok_until?: string | null; order_by_last?: string | null
  /** besteld door een partner: hoort bij de productie door de partner, niet bij de gewone bestellingen */
  via_partner?: boolean
}
/** De partner bestelt platen en kanten, zaagt, freest en kant af; jij haalt op. */
export type PartnerOrder = {
  project_code: string; partner: string; id: string | null; status: string; sent_at: string | null
  pickup_date: string | null; pickup_default: boolean; pickup_slot: string | null; pickup_answer: string | null
  ready_at: string | null; picked_up_at: string | null; n_open: number; n_ordered: number; n_in: number
  send_by: string | null; late: boolean
}
type State = { orders: Order[] | null; partners: PartnerOrder[] | null; error: string | null }
let state: State = { orders: null, partners: null, error: null }
let at = 0, seen = ''
const subs = new Set<(s: State) => void>()
let busy: Promise<void> | null = null
const run = async () => {
  const [o, p] = await Promise.all([
    supabase.from('app_orders').select('*').order('order_by', { ascending: true, nullsFirst: false }),
    supabase.from('app_partner_orders').select('project_code,partner,id,status,sent_at,pickup_date,pickup_default,pickup_slot,pickup_answer,ready_at,picked_up_at,n_open,n_ordered,n_in,send_by,late').order('pickup_date', { ascending: true, nullsFirst: false }),
  ])
  at = Date.now()
  state = { orders: (o.data as Order[] | null) ?? state.orders, partners: (p.data as PartnerOrder[] | null) ?? state.partners, error: o.error?.message ?? p.error?.message ?? null }
  subs.forEach((f) => f(state))
}
const load = (): Promise<void> => (busy ??= run().catch((e) => { state = { ...state, error: String(e) }; subs.forEach((f) => f(state)) }).finally(() => { busy = null }))
/** Na een wijziging: opnieuw lezen, ook als er net een verzoek liep. */
export const reloadOrders = async () => { if (busy) await busy; return load() }

export function useOrders() {
  const [s, setS] = useState(state)
  useEffect(() => {
    subs.add(setS); setS(state)
    if (!state.orders || Date.now() - at > 60_000) load()
    const off = onToday((d) => { if (d.updated_at === seen) return; const first = !seen; seen = d.updated_at; if (!first && Date.now() - at > 5_000) load() })
    return () => { subs.delete(setS); off() }
  }, [])
  return { ...s, reload: reloadOrders }
}

/** Documenten uit de mailbox die nog bij geen project horen (één teller, gedeeld). */
let docs: number | null = null, docsAt = 0
export function useDocCount() {
  const [n, setN] = useState(docs)
  useEffect(() => {
    let on = true
    if (docs == null || Date.now() - docsAt > 60_000) {
      docsAt = Date.now()
      supabase.from('mail_documents').select('id', { count: 'exact', head: true }).in('status', ['nieuw', 'gelezen']).neq('kind', 'andere').then(({ count }) => { docs = count ?? docs; if (on) setN(docs) })
    }
    return () => { on = false }
  }, [])
  return n ?? 0
}
