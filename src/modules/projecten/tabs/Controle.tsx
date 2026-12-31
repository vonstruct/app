import { useState } from 'react'
import { supabase } from '../../../core/supabase'
import { useQuery } from '../../../core/useQuery'
import { DataTable } from '../../../core/DataTable'
import { ErrorBox, Loading } from '../../../core/ui'

type Row = {
  id: string; level: string; code: string; message: string; cabinet: string | null; part: string | null; resolved: boolean; resolution: string | null
  normal?: boolean; code_label?: string | null; project_ignored?: boolean; cabinets?: string[]
}

/** Platen zonder deelnummer: één regel met het aantal en de kasten, niet één regel per plaat (31/12/2026). */
function groupPartNumbers(rows: Row[]): Row[] {
  const out: Row[] = []
  for (const resolved of [false, true]) {
    const hit = rows.filter((r) => r.code === 'GEEN_DEELNUMMER' && r.resolved === resolved)
    if (hit.length === 0) continue
    const per = new Map<string, number>()
    for (const r of hit) per.set(r.cabinet || 'los, niet in een kast', (per.get(r.cabinet || 'los, niet in een kast') ?? 0) + 1)
    out.push({
      ...hit[0], part: null, cabinet: null,
      message: hit.length === 1 ? '1 plaat heeft nog geen deelnummer' : `${hit.length} platen hebben nog geen deelnummer`,
      cabinets: [...per].map(([k, n]) => `${k} (${n})`),
    })
  }
  // wat nog open staat eerst
  return [...rows.filter((r) => r.code !== 'GEEN_DEELNUMMER'), ...out].sort((a, b) => Number(a.resolved) - Number(b.resolved))
}

/** Meldingen uit PaletteCAD: enkel tekenfouten. Een artikel zonder nummer is geen tekenfout (herkend op naam); prijzen vul je in bij Offerte › Aanvullen (31/12/2026). */
export function Controle({ dvId, compact }: { dvId: string; compact?: boolean }) {
  const q = useQuery<Row[]>(() => supabase.from('app_checks').select('*').eq('design_version_id', dvId).order('level'), [dvId])
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  // negeren geldt enkel in dit project (31/12/2026); voor alle projecten: Rekenregels → Meldingen.
  // een fout = enkel die ene melding, een opmerking ("let op") = heel de soort in dit project
  const ignore = async (r: Row, on: boolean) => {
    setBusy(r.id)
    const { error } = await supabase.rpc('project_check_ignore', { p_dv: dvId, p_code: r.code, p_message: on && r.level !== 'fout' ? '' : r.message, p_on: on })
    setBusy(null)
    setMsg(error ? 'Bewaren mislukt: ' + error.message : on ? 'Genegeerd, enkel in dit project.' : 'Telt weer mee in dit project.')
    q.reload()
  }
  if (q.loading && !q.data) return <Loading />
  const rows = groupPartNumbers((q.data ?? []).filter((r) => r.code !== 'GEEN_ARTIKELNR'))
  const open = rows.filter((r) => !r.resolved)
  // op het Overzicht van de versie: enkel tonen als er meldingen zijn
  if (compact && rows.length === 0) return null
  return (
    <>
      {compact && <h2 className="vt-h">Meldingen uit PaletteCAD {open.length > 0 && <span className="warn-text">{open.length} open</span>}</h2>}
      <ErrorBox error={q.error} />
      <p className="muted">
        {open.length === 0 ? 'Geen open meldingen.' : `${open.length} open melding${open.length === 1 ? '' : 'en'}.`} Prijzen vul je in bij Offerte › Aanvullen.
      </p>
      {msg && <p className="notice">{msg}</p>}
      <DataTable
        rows={rows}
        rowKey={(r) => r.id}
        filter={false}
        empty="Geen meldingen"
        columns={[
          { key: 'level', label: 'Niveau', render: (r) => r.resolved ? <span className="badge ok">{r.project_ignored ? 'genegeerd' : r.normal ? 'normaal' : 'opgelost'}</span> : <span className={r.level === 'fout' ? 'badge bad' : 'badge warn'}>{r.level}</span> },
          { key: 'part', label: 'Onderdeel' },
          { key: 'cabinet', label: 'Kast' },
          { key: 'message', label: 'Melding', render: (r) => (
            <>
              <span className={r.resolved ? 'muted' : undefined}>{r.message}</span>
              {r.cabinets && <details className="small muted"><summary>In welke kasten?</summary>{r.cabinets.join(' · ')}</details>}
            </>
          ) },
          {
            key: 'fix', label: 'Oplossen', render: (r) =>
              r.resolved ? (
                <>
                  <span className="ok-text">{r.resolution}</span>
                  {r.project_ignored && (
                    <><span className="muted"> · </span><button className="link small" disabled={busy === r.id} onClick={() => ignore(r, false)}>toch melden</button></>
                  )}
                </>
              ) : (
                <button className="link" disabled={busy === r.id} onClick={() => ignore(r, true)} title={r.level === 'fout' ? 'Enkel deze melding, enkel in dit project' : 'Alle meldingen van deze soort, enkel in dit project'}>
                  {r.level === 'fout' ? 'Negeren in dit project' : 'Deze soort negeren in dit project'}
                </button>
              ),
          },
        ]}
      />
    </>
  )
}
