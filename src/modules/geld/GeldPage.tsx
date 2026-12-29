import { useSearchParams } from 'react-router'
import { PageHead, Tiles, type TileItem } from '../../core/kit'
import { lazyPage } from '../../core/lazy'
import { RuleLink } from '../../core/RuleLink'
import { ErrorBox, Loading } from '../../core/ui'
import { Invoices } from '../facturen/Invoices'
import { PurchaseInvoices } from '../facturen/PurchaseInvoices'
import { PointCards, usePointActions, useRooms } from '../punten/points'
import { Empty } from '../../core/kit'

const Cijfers = lazyPage(() => import('../projecten/Cijfers'), 'Cijfers')

/** Geld (29/12/2026): wat ik moet betalen, wat ik nog krijg, wat ik moet nakijken, en de cijfers. */
export function GeldPage() {
  const [params] = useSearchParams()
  const r = useRooms(), a = usePointActions()
  const late = (l: { prio: number }[]) => l.some((f) => f.prio === 1)
  const inv = r.all.filter((f) => f.kind === 'factuur')
  const tiles: TileItem[] = [
    { key: 'betalen', label: 'Te betalen', icon: 'euro', tone: 'betalen', n: r.pay.length, late: late(r.pay) },
    { key: 'ontvangen', label: 'Te ontvangen', icon: 'doc', tone: 'ophalen', n: inv.length, late: late(inv) },
    { key: 'nakijken', label: 'Nakijken', icon: 'eye', tone: 'prijs', n: r.geld.length, late: late(r.geld) },
    { key: 'cijfers', label: 'Cijfers', icon: 'chart', tone: 'klant' },
  ]
  const v = tiles.find((t) => t.key === params.get('v'))?.key ?? 'betalen'
  return (
    <section>
      <PageHead title="Geld" help={<>Facturen en betalingen komen elk uur uit Yuki. Betalen doe je zelf via je bank of Yuki. Domiciliëring en kaart: <RuleLink s="Facturen" />.</>} />
      <Tiles label="Geld" active={v} items={tiles.map((t) => ({ ...t, to: `/geld?v=${t.key}` }))} />
      {v === 'betalen' ? <PurchaseInvoices /> : v === 'ontvangen' ? <Invoices /> : v === 'cijfers' ? <Cijfers />
        : !r.ready ? (r.error ? <ErrorBox error={r.error} /> : <Loading />) : r.geld.length ? <PointCards list={r.geld} a={a} tone="prijs" /> : <Empty />}
      {a.el}
    </section>
  )
}
