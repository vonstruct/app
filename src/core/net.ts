/**
 * Alle verzoeken naar Supabase lopen hierlangs (29/12/2026, snelheid):
 * 1. mislukt een lees-verzoek door een time-out of een haperende verbinding, dan één keer opnieuw (een wijziging nooit: die zou dubbel kunnen gebeuren);
 * 2. na een geslaagde wijziging krijgt Vandaag een seintje om de klaargezette lijst te vernieuwen (core/today.ts);
 * 3. trage of mislukte verzoeken worden genoteerd (tabel perf_log); drie of meer per dag = melding op Vandaag.
 * 2 en 3 enkel voor de beheerder (aangezet door Layout), niet in het portaal.
 */
const READ_RPC = /^(today_page|today_items|nav_counts|project_page|report_page|my_|cost_search2|brochure_data|brochure_drawing|brochure_offer|latest_free|next_free|next_quote_number|admin_partner_|package_preview|partner_order_json|plate_families_overview|plate_materials_list|portal_my_|portal_survey|portal_aftercare|portal_client_visits|portal_has_login|project_needed_by|project_vat)/
/** wijzigingen die Vandaag niet veranderen */
const QUIET = /^(perf_log|ct_snooze|rpc\/today_refresh)$/
const SLOW_MS = 3000

let onWrite: (() => void) | null = null
let onSlow: ((page: string, ms: number, kind: 'traag' | 'fout') => void) | null = null
export function watchRequests(h: { write: () => void; slow: (page: string, ms: number, kind: 'traag' | 'fout') => void } | null) { onWrite = h?.write ?? null; onSlow = h?.slow ?? null }

type Kind = 'read' | 'write' | 'quiet' | 'other'
export function kindOf(url: string, method: string): Kind {
  const rest = /\/rest\/v1\/([^?]*)/.exec(url)?.[1]
  if (rest === undefined) return /\/functions\/v1\/(von-action|agenda|productie|recalc)/.test(url) && method === 'POST' ? 'write' : 'other'
  if (QUIET.test(rest)) return 'quiet'
  if (method === 'GET' || method === 'HEAD') return 'read'
  if (rest.startsWith('rpc/')) return READ_RPC.test(rest.slice(4)) ? 'read' : 'write'
  return 'write'
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Time-out van de database (57014) of een poort die niet antwoordt. */
async function isTimeout(r: Response) {
  if ([502, 503, 504, 522, 544].includes(r.status)) return true
  if (r.status !== 500) return false
  try { return /57014|statement timeout/.test(await r.clone().text()) } catch { return false }
}

export const appFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  let kind = kindOf(url, method)
  if (kind === 'write' && /\/functions\/v1\/agenda/.test(url) && /"action":"list"/.test(String(init?.body ?? ''))) kind = 'other' // agenda lezen is geen wijziging
  if (kind === 'other' || kind === 'quiet') return fetch(input, init)
  const page = window.location.hash.replace(/^#/, '').split('?')[0].replace(/^(\/projecten)\/[^/]+/, '$1/…') || '/'
  const t0 = performance.now()
  // verborgen tabblad of slapende gsm: de tijd zegt dan niets over de app
  let hidden = document.visibilityState !== 'visible'
  const note = (k: 'traag' | 'fout') => { hidden ||= document.visibilityState !== 'visible'; if (!hidden && navigator.onLine !== false) onSlow?.(page, Math.round(performance.now() - t0), k) }
  for (let attempt = 0; ; attempt++) {
    const again = kind === 'read' && attempt === 0 && !init?.signal?.aborted
    try {
      const r = await fetch(input, init)
      if (await isTimeout(r)) {
        if (again) { await wait(500); continue }
        note('fout')
      } else if (kind === 'read' && performance.now() - t0 > SLOW_MS) note('traag')
      if (r.ok && kind === 'write') onWrite?.()
      return r
    } catch (e) {
      if (again && !init?.signal?.aborted) { await wait(500); continue }
      throw e
    }
  }
}
