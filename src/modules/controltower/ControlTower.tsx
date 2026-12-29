import { useEffect, useState } from 'react'
import { supabase } from '../../core/supabase'
import { ProposalCard } from '../von/VonPage'

/**
 * Gedeelde bouwstenen voor alles wat Olivier nog moet doen (bron: view app_today): het type van een punt, waar je het oplost, de datumtekst
 * en een VON-voorstel in de lijst zelf. Gebruikt door het Overzicht (Overzicht.tsx) en de projectpagina.
 */
export type Flag = {
  prio: 1 | 2 | 3; kind: string; project_code: string | null; last_version: number | null; ref: string | null; title: string; detail: string | null; since: string | null
  category: string; kind_label: string; due_date: string | null; due_reason: string | null; context: string | null; reason: string | null; agent: string | null
  proposal_kind: string | null; proposal_title: string | null; proposal_summary: string | null; plan: string | null; link: string | null; client_name: string | null
  /** oudere mails met hetzelfde onderwerp: enkel de laatste telt, afhandelen geldt voor allemaal (usePoints) */
  older?: string[]
}


/** Waar je het punt oplost, en wat er op de knop staat. Nieuwe soort = één case. */
export const actionFor = (f: Flag): { to: string; label: string } => {
  const proj = f.project_code ? `/projecten/${encodeURIComponent(f.project_code)}` : '/projecten'
  switch (f.kind) {
    case 'taak': return { to: f.link ?? proj, label: 'Openen' }
    case 'inkoop_docs': return { to: '/bestellingen?v=nakijken', label: 'Nakijken' }
    case 'ophalen': return { to: '/bestellingen?v=ophalen', label: 'Openen' }
    case 'levertijd': return { to: `${proj}?tab=bestellingen`, label: 'Levertijd invullen' }
    case 'prijzen': return { to: `${proj}?tab=aanvullen`, label: 'Prijzen invullen' }
    case 'kosten': return { to: `${proj}?tab=kosten`, label: 'Kosten bekijken' }
    case 'optimalisatie': return { to: `${proj}?tab=kosten&rubriek=platen`, label: 'Platen bekijken' }
    case 'stuklijst_fout': return { to: `${proj}?tab=tekening`, label: 'Fouten bekijken' }
    case 'stuklijst_opm': return { to: `${proj}?tab=tekening`, label: 'Nakijken' }
    case 'klant_email': return { to: `${proj}?focus=email`, label: 'E-mail invullen' }
    case 'gegevens': return { to: `${proj}?focus=gegevens`, label: 'Invullen' }
    case 'datums': return { to: `${proj}?focus=datums`, label: 'Datum invullen' }
    // harde stap overgeslagen (offerte getekend / voorschot betaald), 7 nov 2026
    case 'uren': return { to: `/overzicht?uren=${f.ref}`, label: 'Uren invullen' }
    case 'regel': return { to: '/regels?sectie=Facturen', label: 'Regel aanpassen' }
    case 'poort': return /offerte/i.test(f.title) ? { to: `${proj}?tab=getekend`, label: 'Offerte bekijken' } : { to: `${proj}?tab=facturen`, label: 'Facturen bekijken' }
    case 'partner_email': return { to: `/relaties?tab=partners&focus=${f.ref}:email`, label: 'E-mail invullen' }
    case 'stilstand': return { to: `${proj}?focus=fase`, label: 'Fase aanpassen' }
    case 'survey_nieuw': return { to: `${proj}?focus=survey`, label: 'Vragenlijst bekijken' }
    case 'survey_open': return { to: `${proj}?focus=survey`, label: 'Klant contacteren' }
    case 'leverancier': return { to: '/regels?sectie=Prijzen', label: 'Regels' }
    case 'aanvraag_nieuw': return { to: proj, label: 'Aanvraag openen' }
    case 'opdracht': return { to: `/opdrachten?focus=${f.ref}`, label: 'Opdracht openen' }
    case 'mail': return { to: '/mails?tab=app', label: 'Mails bekijken' }
    case 'mail_antwoord': return { to: `/inbox?focus=${f.ref}`, label: 'Antwoorden' }
    case 'von_voorstel': return { to: '/von', label: 'Bekijken' }
    case 'afspraak_hold': return { to: '/agenda', label: 'Annuleren of verzetten' }
    case 'oplevering': case 'werkpunt': case 'garantie': case 'review': return { to: `${proj}?tab=oplevering`, label: f.kind === 'werkpunt' ? 'Opvolgen' : f.kind === 'review' ? 'Review vragen' : 'Oplevering openen' }
    case 'nacalculatie': return { to: `${proj}?tab=nacalculatie`, label: 'Nacalculatie' }
    case 'capaciteit': return { to: '/capaciteit', label: 'Capaciteit bekijken' }
    case 'factuur': return { to: f.project_code ? `${proj}?tab=facturen` : '/geld?v=ontvangen', label: f.title.startsWith('Onbetaald') ? 'Opvolgen' : 'Factuur maken' }
    case 'controle': {
      const pc = f.project_code ? proj : null
      if (f.title.startsWith('Aankoop')) return { to: '/geld?v=betalen', label: 'Bekijken' }
      if (f.title.startsWith('Offerte')) return { to: pc ? pc + '?tab=offerte' : '/projecten', label: 'Offerte openen' }
      if (f.title.startsWith('Bestelling')) return { to: pc ? pc + '?tab=bestellingen' : '/bestellingen', label: 'Bestelling bekijken' }
      if (f.title.startsWith('Klant')) return { to: pc ?? '/relaties', label: 'Klant aanvullen' }
      return { to: pc ? pc + '?tab=facturen' : '/geld?v=ontvangen', label: 'Bekijken' }
    }
    case 'planning': return { to: proj, label: 'Planning bekijken' }
    case 'aankoopfactuur': return { to: '/geld?v=betalen', label: 'Bekijken' }
    case 'offerte': return { to: `${proj}?tab=offerte`, label: 'Offerte openen' }
    case 'partner': return { to: `${proj}?tab=productie`, label: 'Naar Productie' }
    case 'bestelling': return { to: `${proj}?tab=bestellingen`, label: 'Bestelling bekijken' }
    case 'backup': return { to: 'https://github.com/vonstruct/platform/actions/workflows/backup-onedrive.yml', label: 'Back-up bekijken' }
    default: return { to: proj, label: 'Openen' }
  }
}

export const cleanTitle = (f: Flag) => (f.kind === 'ophalen' ? 'Ophalen bij ' + f.title : f.title).replace(/^VON stelt voor:\s*/, '').replace(/^Wacht op antwoord:\s*/, '')
export const keyOf = (f: { kind: string; ref: string | null; project_code: string | null; title: string }) => `${f.kind}:${f.ref ?? f.project_code ?? f.title}`

export const isoToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' })
/** "tegen vr 13/11" of "te laat sinds 4/11", enkel bij een gekende datum. */
export const dueText = (d: string | null) => {
  if (!d) return null
  const t = isoToday(), tm = new Date(Date.now() + 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' })
  const f = new Date(d + 'T12:00:00').toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'numeric' })
  if (d < t) return { text: `te laat (was ${f})`, cls: 'bad' }
  if (d === t) return { text: 'vandaag', cls: 'bad' }
  if (d === tm) return { text: 'morgen', cls: 'warn' }
  return { text: `tegen ${f}`, cls: '' }
}

/** VON-voorstel in de lijst zelf: tekst lezen/aanpassen, goedkeuren of aanleren. */
export function InlineProposal({ id, onDone }: { id: string; onDone: () => void }) {
  const [p, setP] = useState<any>(null)
  useEffect(() => { supabase.from('von_proposals').select('*').eq('id', id).maybeSingle().then(({ data }) => setP(data)) }, [id])
  if (!p) return <div className="vd-draft muted small">Laden…</div>
  return <div className="vd-draft"><ProposalCard p={p} onDone={() => { supabase.from('von_proposals').select('status').eq('id', id).single().then(({ data }) => { if (data?.status !== 'voorstel') onDone() }) }} /></div>
}
