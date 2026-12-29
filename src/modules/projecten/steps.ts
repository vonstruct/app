import type { IconName } from '../../core/icons'
import type { Flag } from '../controltower/ControlTower'
import type { Gate } from './KeyDates'
import type { CheckItem, ProjectPage } from './projectStatus'

/**
 * De projectpagina in één beeld (29/12/2026): 6 fasen, per fase hoogstens 4 stappen, per stap het werk zelf.
 * Een stap toevoegen of verplaatsen = één regel in STEPS, en in ProjectDetail welk werk erbij hoort.
 * `rules` = checklist_template.auto_rule; `words` = herkent stappen zonder eigen regel (aan de naam of de agendawoorden).
 */
export type StepDef = { id: string; stage: string; label: string; icon: IconName; rules: string[]; words?: RegExp; kinds?: string[] }
export const PHASES: { id: string; stage: string; label: string }[] = [
  { id: 'aanvraag', stage: 'lead', label: 'Aanvraag' }, { id: 'ontwerp', stage: 'design', label: 'Ontwerp' }, { id: 'offerte', stage: 'quote', label: 'Offerte' },
  { id: 'voorbereiding', stage: 'signed', label: 'Voorbereiding' }, { id: 'productie', stage: 'production', label: 'Productie' }, { id: 'plaatsing', stage: 'installation', label: 'Plaatsing' },
]
export const STEPS: StepDef[] = [
  { id: 'kennismaking', stage: 'lead', label: 'Kennismaking', icon: 'chat', rules: ['intro_done'], kinds: ['aanvraag_nieuw', 'afspraak_hold'] },
  { id: 'vragenlijst', stage: 'lead', label: 'Vragenlijst', icon: 'clip', rules: ['survey_submitted'], kinds: ['survey_open', 'survey_nieuw'] },
  { id: 'go', stage: 'lead', label: 'Go', icon: 'check', rules: ['go_given'] },
  { id: 'maten', stage: 'design', label: 'Maten', icon: 'edge', rules: ['measures_known'] },
  { id: 'tekening', stage: 'design', label: 'Tekening', icon: 'pen', rules: ['design_version'], words: /ontwerp/i, kinds: ['stuklijst_fout', 'stuklijst_opm', 'optimalisatie'] },
  { id: 'kleuren', stage: 'design', label: 'Kleuren', icon: 'layers', rules: [], words: /kleur|materia/i },
  { id: 'kosten', stage: 'design', label: 'Kosten', icon: 'tag', rules: ['costs_done'], kinds: ['kosten'] },
  { id: 'aanvullen', stage: 'quote', label: 'Aanvullen', icon: 'tag', rules: ['prices_complete'], kinds: ['prijzen'] },
  { id: 'versturen', stage: 'quote', label: 'Versturen', icon: 'mail', rules: ['quote_sent'], kinds: ['offerte'] },
  { id: 'getekend', stage: 'quote', label: 'Getekend', icon: 'pen', rules: ['quote_signed'], kinds: ['poort'] },
  { id: 'voorschot', stage: 'signed', label: 'Voorschot', icon: 'euro', rules: ['deposit_paid'], kinds: ['factuur', 'aankoopfactuur'] },
  { id: 'opmeting', stage: 'signed', label: 'Opmeting', icon: 'edge', rules: [], words: /opmeting/i },
  { id: 'bestellen', stage: 'signed', label: 'Bestellen', icon: 'cart', rules: ['orders_placed'], kinds: ['bestelling', 'levertijd', 'inkoop_docs', 'ophalen'] },
  { id: 'datum', stage: 'signed', label: 'Datum', icon: 'cal', rules: ['install_week_set'], kinds: ['datums', 'planning', 'capaciteit'] },
  { id: 'pakket', stage: 'production', label: 'Pakket', icon: 'folder', rules: ['package_sent'], kinds: ['partner', 'partner_email'] },
  { id: 'materiaal', stage: 'production', label: 'Materiaal', icon: 'truck', rules: ['orders_received'] },
  { id: 'klaar', stage: 'production', label: 'Klaar', icon: 'saw', rules: ['production_done'] },
  { id: 'ophalen', stage: 'production', label: 'Ophalen', icon: 'box', rules: ['pickup_done'] },
  { id: 'plaatsen', stage: 'installation', label: 'Plaatsen', icon: 'hammer', rules: ['jobs_confirmed', 'jobs_done'], kinds: ['opdracht', 'uren'] },
  { id: 'oplevering', stage: 'installation', label: 'Oplevering', icon: 'star', rules: ['handover_signed', 'review_requested'], kinds: ['oplevering', 'review', 'garantie'] },
  { id: 'puntjes', stage: 'installation', label: 'Puntjes', icon: 'clip', rules: ['punch_done'], kinds: ['werkpunt'] },
  { id: 'factuur', stage: 'installation', label: 'Factuur', icon: 'euro', rules: ['final_invoice'], kinds: ['nacalculatie'] },
]
const byId = new Map(STEPS.map((s) => [s.id, s]))
const phaseOf = (stage: string) => PHASES.find((p) => p.stage === stage)!

export type StepState = StepDef & { phase: string; checks: CheckItem[]; state: 'done' | 'now' | 'later'; points: Flag[] }
export type Flow = { steps: StepState[]; current: string; phases: { id: string; label: string; state: 'done' | 'now' | 'later'; due: string | null; n: number; late: boolean }[] }

/** Alles over de voortgang, uit project_page + de open punten van dit project. */
export function flowOf(page: ProjectPage, gates: Gate[], points: Flag[]): Flow {
  const tpl = new Map(page.templates.map((t) => [t.id, t]))
  const checks = new Map<string, CheckItem[]>(STEPS.map((s) => [s.id, []]))
  const sorted = [...page.checklist].sort((a, b) => a.stage_sort - b.stage_sort || a.sort - b.sort)
  let prev = ''
  for (const c of sorted) {
    const t = tpl.get(c.template_id), rule = t?.auto_rule ?? null, here = STEPS.filter((s) => s.stage === c.stage)
    const s = (rule && rule !== 'agenda' ? STEPS.find((x) => x.rules.includes(rule)) : null)
      ?? here.find((x) => x.words?.test(`${t?.agenda_words ?? ''} ${c.label}`))
      ?? (prev && byId.get(prev)!.stage === c.stage ? byId.get(prev)! : here[0]) // een eigen stap uit Rekenregels: bij de stap ervoor
    if (!s) continue
    checks.get(s.id)!.push(c); prev = s.id
  }
  const active = PHASES.some((p) => p.stage === page.project?.stage)
  const nowGate = active ? gates.find((g) => !g.passed)?.stage ?? null : null
  const passed = (stage: string) => !active || !!gates.find((g) => g.stage === stage)?.passed
  const optional = (c: CheckItem) => tpl.get(c.template_id)?.auto_rule === 'survey_submitted'
  const done = (c: CheckItem) => c.done || c.na
  const steps: StepState[] = STEPS.map((s) => {
    const l = checks.get(s.id)!, need = l.filter((c) => !optional(c))
    const ok = l.length > 0 && (need.length ? need.every(done) : l.every(done))
    return { ...s, phase: phaseOf(s.stage).id, checks: l, state: ok || (passed(s.stage) && need.length > 0 && need.every((c) => done(c) || c.skipped)) ? 'done' : 'later', points: [] }
  })
  // de huidige stap: de eerste die nog niet klaar is in de fase waar het project zit
  const cur = steps.find((s) => s.stage === nowGate && s.state !== 'done' && s.checks.some((c) => !optional(c))) ?? steps.find((s) => s.stage === nowGate && s.state !== 'done' && s.checks.length > 0 && s.id !== 'vragenlijst') ?? steps.find((s) => s.stage === (nowGate ?? page.project?.stage)) ?? steps[steps.length - 1]
  if (active && cur.state !== 'done') cur.state = 'now'
  for (const f of points) {
    const id = f.kind === 'controle' ? (f.title.startsWith('Bestelling') ? 'bestellen' : f.title.startsWith('Offerte') ? 'versturen' : null) : f.kind === 'factuur' && passed('signed') ? 'factuur' : null
    const s = steps.find((x) => x.id === id) ?? steps.find((x) => x.kinds?.includes(f.kind)) ?? cur
    s.points.push(f)
  }
  return {
    steps, current: cur.id,
    phases: PHASES.map((p) => {
      const g = gates.find((x) => x.stage === p.stage), pts = steps.filter((s) => s.stage === p.stage).flatMap((s) => s.points)
      return { id: p.id, label: g?.label ?? p.label, state: passed(p.stage) ? 'done' : p.stage === nowGate ? 'now' : 'later', due: g?.due ?? null, n: pts.length, late: pts.some((f) => f.prio === 1) }
    }),
  }
}
/** Punten die enkel zeggen wat de stap zelf al toont (4 prijzen ontbreken, datum ontbreekt …): geen aparte kaart, wel de teller. */
export const SELF = new Set(['prijzen', 'datums', 'kosten', 'stuklijst_fout', 'stuklijst_opm', 'survey_nieuw', 'survey_open', 'aanvraag_nieuw', 'offerte', 'factuur', 'bestelling', 'levertijd'])
/** Wat je ziet als je een fase aantikt: de huidige stap, anders de eerste die niet klaar is. */
export const openStep = (f: Flow, phase: string) => { const l = f.steps.filter((s) => s.phase === phase); return (l.find((s) => s.id === f.current) ?? l.find((s) => s.points.length) ?? l.find((s) => s.state !== 'done') ?? l[0]).id }

/** Oude links (mails, meldingen, taken van de agents) blijven werken: ?tab=<oude naam> en ?focus=. */
const OLD: Record<string, string> = {
  versies: 'tekening', kost: 'aanvullen', geld: 'aanvullen', brochure: 'kleuren', bestellingen: 'bestellen', uitvoering: 'bestellen', facturen: 'voorschot',
  opdrachten: 'plaatsen', nacalculatie: 'factuur', planning: 'datum',
}
const FOCUS: Record<string, string> = { datums: 'datum', prijzen: 'aanvullen', survey: 'vragenlijst' }
export type Side = 'mails' | 'documenten' | 'klant'
export function resolve(f: Flow, tab: string | null, focus: string | null): { step: string; side: Side | null } {
  const side: Side | null = tab === 'mails' || focus === 'mails' ? 'mails' : tab === 'documenten' || tab === 'tijdlijn' || tab === 'dossier' ? 'documenten' : tab === 'klant' || (focus && !FOCUS[focus] && focus !== 'mails') ? 'klant' : null
  let t = tab ? OLD[tab] ?? tab : focus ? FOCUS[focus] ?? '' : ''
  if (tab === 'facturen' && f.phases[3].state === 'done') t = 'factuur'
  if (PHASES.some((p) => p.id === t)) t = openStep(f, t)
  return { step: byId.has(t) ? t : f.current, side }
}
