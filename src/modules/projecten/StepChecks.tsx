import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { invokeAgenda, supabase } from '../../core/supabase'
import { toast } from '../../core/toast'
import type { ProjectRow } from '../../core/projects'
import { Icon } from '../../core/icons'
import { codeIn, keyOf as agendaKey, type AgendaEv } from '../agenda/Agenda'
import type { CheckItem, ProjectPage } from './projectStatus'

/**
 * De afvinklijst van één stap op de projectpagina: ✓ gedaan met datum, ○ open met een korte hint en hoogstens één knop.
 * Welke afvinkpunten bij welke stap horen: steps.ts.
 */
/** Per automatische stap: wie aan zet is, en of jij er nu iets aan kan doen. Met de hand = jij, afvinken. */
const STEP: Record<string, { who: string; now: boolean; tick?: boolean }> = {
  agenda: { who: 'jij', now: true, tick: true }, // vinkt vanzelf af na een afspraak/opdracht met een van de woorden (checklist_template.agenda_words), of met de hand
  measures_known: { who: 'jij', now: true, tick: true }, // Maten gekend: na een afspraak "opmeting" of de vragenlijst, of met de hand met de bron (8/11/2026)
  intro_done: { who: 'jij', now: false },
  survey_submitted: { who: 'klant', now: false },
  go_given: { who: 'jij', now: true },
  design_version: { who: 'jij', now: true },
  costs_done: { who: 'automatisch', now: false },
  prices_complete: { who: 'jij', now: true },
  quote_sent: { who: 'jij', now: true },
  quote_signed: { who: 'klant', now: false },
  deposit_paid: { who: 'klant', now: false },
  orders_placed: { who: 'jij', now: true },
  install_week_set: { who: 'jij', now: true },
  package_sent: { who: 'jij', now: true },
  orders_received: { who: 'leveranciers', now: false },
  production_done: { who: 'partner', now: false },
  pickup_done: { who: 'jij', now: false },
  jobs_confirmed: { who: 'onderaannemers', now: false },
  jobs_done: { who: 'jij', now: false },
  handover_signed: { who: 'klant', now: false },
  punch_done: { who: 'jij', now: false },
  final_invoice: { who: 'jij', now: false },
  review_requested: { who: 'jij', now: false },
}
/** Waar de maten vandaan komen (stap "Maten gekend", met de hand): komt in project_checklist.done_by */
const MEASURE_SRC = ['Opmeting', 'Maten van de klant', 'Grondplan', 'Andere']
const WAIT: Record<string, string> = { klant: 'wacht op de klant', partner: 'wacht op de partner', leveranciers: 'wacht op de leveranciers', onderaannemers: 'wacht op de onderaannemers', automatisch: 'gaat vanzelf', jij: 'jij, later' }

const short = (s: string) => new Date(s.length === 10 ? s + 'T12:00' : s).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' })

/** Stap van de huidige fase: afgevinkt, open of n.v.t., met een korte hint en hoogstens één knop */
type Step = { key: string; state: 'done' | 'open' | 'na' | 'opt'; text: string; hint?: string | null; act?: ReactNode; side?: string | null }

function StepRow({ s }: { s: Step }) {
  return (
    <li className={'ovn-step ' + s.state}>
      <i className="ovn-box" aria-hidden="true">{s.state === 'done' && <Icon n="check" w={3} />}</i>
      <span className="ovn-t"><b>{s.text}</b>{s.hint && <small>{s.hint}</small>}</span>
      <span className="ovn-act">{s.side && <span className="ovn-side">{s.side}</span>}{s.act}</span>
    </li>
  )
}

export function StepChecks({ project, page, checks, later, onSaved }: {
  project: ProjectRow; page: ProjectPage; checks: CheckItem[]; later: boolean; onSaved: () => void
}) {
  const code = project.project_code
  const rules = useMemo(() => Object.fromEntries(page.templates.map((x) => [x.id, x.auto_rule])) as Record<number, string | null>, [page.templates])
  const words = useMemo(() => Object.fromEntries(page.templates.map((x) => [x.id, x.agenda_words])) as Record<number, string | null>, [page.templates])
  const partnerName = page.partner?.partner ?? 'de partner'
  const rule = (it: CheckItem) => rules[it.template_id] ?? null
  const tick = async (it: CheckItem, na = false, by?: string) => {
    const { error } = await supabase.from('project_checklist').upsert({ project_code: code, template_id: it.template_id, done_at: na ? null : new Date().toISOString(), na, ...(by ? { done_by: by } : {}) })
    if (error) return toast(error.message, 'err')
    toast(na ? 'Op n.v.t. gezet' : 'Afgevinkt'); onSaved()
  }
  const steps: Step[] = []
  // met de hand afgevinkt = ongedaan te maken (Olivier 8/11/2026), automatisch = toont waar het vandaan komt
  const untick = async (it: CheckItem) => {
    const { error } = await supabase.from('project_checklist').upsert({ project_code: code, template_id: it.template_id, done_at: null, na: false, done_by: null })
    if (error) return toast(error.message, 'err')
    toast('Ongedaan gemaakt'); onSaved()
  }
  const undoBtn = (it: CheckItem) => <button className="ovn-na" onClick={() => untick(it)} title="Afvinken ongedaan maken">ongedaan</button>
  for (const it of checks) {
    const r = rule(it), s = r ? STEP[r] : null
    const w = r === 'agenda' && words[it.template_id] ? words[it.template_id]!.split(',')[0].trim() : null
    const k = 's' + it.template_id
    const auto = it.done_by === 'automatisch'
    if (r === 'survey_submitted') { // vragenlijst: optioneel, altijd zichtbaar met de stand
      const req = project.survey_requested_at
      steps.push(it.done
        ? { key: k, state: 'done', text: 'Vragenlijst', hint: 'optioneel · ingevuld door de klant', side: it.done_at ? short(it.done_at) : null }
        : { key: k, state: 'opt', text: 'Vragenlijst', hint: 'optioneel · ' + (project.survey_status === 'open' ? 'begonnen, nog niet ingediend' : req ? `gevraagd ${short(req)}` : 'niet gevraagd') })
      continue
    }
    if (it.done) {
      const src = r === 'measures_known' && it.done_by && !auto && it.done_by !== 'met de hand' ? it.done_by : null
      steps.push({ key: k, state: 'done', text: it.label, side: it.done_at ? short(it.done_at) : null,
        hint: src ?? (auto && r === 'go_given' ? 'terugzetten: bij Klant, fase' : auto && r === 'intro_done' ? 'datum van de kennismaking' : auto ? 'vanzelf' : null),
        act: !auto ? undoBtn(it) : undefined })
      continue
    }
    if (it.na) { steps.push({ key: k, state: 'na', text: it.label, side: 'n.v.t.', act: undoBtn(it) }); continue }
    const skippedHint = it.skipped ? 'overgeslagen' : null
    if (r === 'measures_known') {
      steps.push({ key: k, state: 'open', text: it.label, hint: skippedHint ?? 'vanzelf na opmeting of vragenlijst',
        act: <select className="ovn-btn" value="" aria-label="Waar komen de maten vandaan?" onChange={(e) => e.target.value && tick(it, false, e.target.value)}><option value="">Gekend ▾</option>{MEASURE_SRC.map((m) => <option key={m} value={m}>{m}</option>)}</select> })
    } else if (!r || s?.tick) {
      steps.push({ key: k, state: 'open', text: it.label, hint: skippedHint ?? (w ? `vanzelf na afspraak "${w}"` : null),
        act: <><button className="ovn-btn" onClick={() => tick(it)}>Gedaan</button><button className="ovn-na" onClick={() => tick(it, true)} title="Niet van toepassing">n.v.t.</button></> })
    } else if (r === 'intro_done') {
      steps.push({ key: k, state: 'open', text: it.label, hint: project.intro_at ? `gepland ${short(project.intro_at)}` : 'datum van de kennismaking nog niet ingevuld' })
    } else {
      const hint = r === 'design_version' ? 'vanzelf na upload uit PaletteCAD' : r === 'go_given' ? null : r === 'production_done' ? `wacht op ${partnerName}` : s && !s.now ? WAIT[s.who] ?? null : null
      steps.push({ key: k, state: it.skipped ? 'na' : 'open', text: it.label, hint: skippedHint ?? hint, side: later ? 'later' : s && !s.now ? 'vanzelf' : null })
    }
  }

  if (!steps.length) return null
  return <ol className="ovn-list st-checks">{steps.map((x) => <StepRow key={x.key} s={x} />)}</ol>
}

/**
 * Outlook-afspraken staan niet in de database: een voorbije afspraak van dit project met een woord uit de checklist (opmeting, eindopmeting,
 * ontwerpbespreking …) bewaren in agenda_notes, dan vinkt de stap vanzelf af (project_agenda_done_at). Enkel als er zo'n stap nog open staat.
 */
export function useAgendaTicks(code: string, page: ProjectPage | null, onSaved: () => void) {
  const sent = useRef(new Set<string>())
  const words = useMemo(() => {
    if (!page) return ''
    const t = new Map(page.templates.map((x) => [x.id, x]))
    return page.checklist.filter((c) => !c.done && !c.na && ['agenda', 'measures_known'].includes(t.get(c.template_id)?.auto_rule ?? ''))
      .flatMap((c) => (t.get(c.template_id)?.agenda_words ?? '').split(',')).map((w) => w.trim().toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '')).filter(Boolean).join('|')
  }, [page])
  useEffect(() => {
    if (!words) return
    let on = true
    ;(async () => {
      const [ag, nt] = await Promise.all([
        invokeAgenda({ body: { action: 'list', from: new Date(Date.now() - 90 * 864e5).toISOString(), to: new Date().toISOString() } }),
        supabase.from('agenda_notes').select('event_key,project_code').not('project_code', 'is', null),
      ])
      const linked = new Map(((nt.data ?? []) as { event_key: string; project_code: string }[]).map((n) => [n.event_key, n.project_code]))
      const re = new RegExp('(^|[^\\p{L}\\p{N}])(' + words + ')', 'u')
      // elke afspraak maar één keer bewaren (anders: bewaren → pagina herladen → opnieuw bewaren …)
      const past = ((ag.data as { events?: AgendaEv[] } | null)?.events ?? []).filter((e) => (linked.get(agendaKey(e)) ?? e.project_code ?? codeIn(e.title)) === code
        && new Date(e.end).getTime() < Date.now() - 3600000 && re.test(e.title.toLowerCase()) && !sent.current.has(agendaKey(e)))
      if (!on || !past.length) return
      past.forEach((e) => sent.current.add(agendaKey(e)))
      const { error } = await supabase.from('agenda_notes').upsert(past.map((e) => ({ event_key: agendaKey(e), project_code: code, event_title: e.title, event_start: e.start })), { onConflict: 'event_key' })
      if (!error) onSaved()
    })().catch(() => undefined)
    return () => { on = false }
  }, [code, words]) // eslint-disable-line react-hooks/exhaustive-deps
}
