import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Drawer, Empty, PageHead, Tiles, type TileItem } from '../../core/kit'
import { MailBody, MailList } from '../../core/MailList'
import { supabase } from '../../core/supabase'
import { ErrorBox, Loading } from '../../core/ui'
import type { Flag } from '../controltower/ControlTower'
import { PointCards, usePointActions, useRooms } from '../punten/points'

type Who = 'klanten' | 'leveranciers' | 'andere'
/**
 * Mails (29/12/2026): wat een antwoord nodig heeft, volgens van wie het komt. Een mail over een lopende bestelling zit in de kaart van die
 * leverancier (Bestellen) en staat hier niet nog eens. Alles = de volledige mailbox (info@ en olivier@, Edge Function mail-sync).
 */
export function Inbox() {
  const [params, setParams] = useSearchParams()
  const focus = params.get('focus')
  const r = useRooms(), a = usePointActions()
  const [who, setWho] = useState<Record<string, Who>>({})
  const refs = r.mails.filter((f) => f.kind === 'mail_antwoord' && f.ref).map((f) => f.ref!).sort().join(',')
  useEffect(() => {
    if (!refs) return
    let on = true
    supabase.from('app_mail_messages').select('id,party_kind,category').in('id', refs.split(',')).then(({ data }) => {
      const kind = (m: { party_kind: string | null; category: string | null }): Who => { const k = m.party_kind ?? m.category ?? ''; return /klant|aanvra/.test(k) ? 'klanten' : /leverancier|partner|onderaannemer/.test(k) ? 'leveranciers' : 'andere' }
      if (on) setWho(Object.fromEntries(((data ?? []) as { id: string; party_kind: string | null; category: string | null }[]).map((m) => [m.id, kind(m)])))
    })
    return () => { on = false }
  }, [refs])
  const of = (f: Flag): Who => (f.kind === 'mail_antwoord' ? who[f.ref!] ?? (f.client_name ? 'klanten' : 'andere') : f.client_name ? 'klanten' : 'andere')
  const by = (k: Who) => r.mails.filter((f) => of(f) === k)
  const tile = (key: Who, label: string, icon: TileItem['icon'], tone: TileItem['tone']): TileItem => ({ key, label, icon, tone, n: by(key).length, late: by(key).some((f) => f.prio === 1) })
  const tiles: TileItem[] = [tile('klanten', 'Klanten', 'person', 'klant'), tile('leveranciers', 'Leveranciers', 'truck', 'bestellen'), tile('andere', 'Andere', 'mail', 'taken'), { key: 'alles', label: 'Alle mails', icon: 'folder', tone: 'mails' }]
  const v = tiles.find((t) => t.key === params.get('v'))?.key ?? tiles.find((t) => t.n)?.key ?? 'klanten'
  return (
    <section>
      <PageHead title="Mails" help="Hier staat wat een antwoord nodig heeft. Een mail over een bestelling zit in de kaart van die leverancier bij Bestellen." />
      <Tiles label="Mails" active={v} items={tiles.map((t) => ({ ...t, to: `/inbox?v=${t.key}` }))} />
      {v === 'alles' ? <MailList limit={80} /> : !r.ready ? (r.error ? <ErrorBox error={r.error} /> : <Loading />)
        : by(v as Who).length ? <PointCards list={by(v as Who)} a={a} tone={tiles.find((t) => t.key === v)!.tone} /> : <Empty>Alles beantwoord</Empty>}
      {focus && <Drawer wide title="Mail" icon="mail" tone="mails" onClose={() => setParams({ v }, { replace: true })}><MailBody id={focus} /></Drawer>}
      {a.el}
    </section>
  )
}
