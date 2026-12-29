import { useSearchParams } from 'react-router'
import { PageHead, Tiles, type TileItem } from '../../core/kit'
import { ErrorBox, Loading } from '../../core/ui'
import { supabase } from '../../core/supabase'
import { useQuery } from '../../core/useQuery'
import { RuleLink } from '../../core/RuleLink'
import { MailDocs } from '../bestellingen/MailDocs'
import { firstTile, OrderList, orderTiles, useOrders, type Rubriek } from '../bestellingen/Orders'
import { PurchaseInvoices } from '../facturen/PurchaseInvoices'

/**
 * Bestellen (29/12/2026): één rij tegels voor alles wat met inkoop te maken heeft, zoals op het Overzicht.
 * Adressen: /bestellingen(?v=<rubriek>), /bestellingen?tab=mailbox, /facturen?tab=aankoop (oude links blijven werken).
 */
export function InkoopPage({ view }: { view?: 'facturen' }) {
  const [params, setParams] = useSearchParams()
  const d = useOrders()
  const c = useQuery<{ docs: number; pay: number; late: boolean }>(async () => {
    const [m, p] = await Promise.all([
      supabase.from('mail_documents').select('id', { count: 'exact', head: true }).in('status', ['nieuw', 'gelezen']).neq('kind', 'andere'),
      supabase.from('app_purchase_invoices').select('state').eq('is_open', true).neq('state', 'automatisch'),
    ])
    const pay = (p.data ?? []) as { state: string }[]
    return { data: { docs: m.count ?? 0, pay: pay.length, late: pay.some((x) => x.state === 'vervallen') }, error: null }
  }, [])
  const tiles = orderTiles(d)
  const extra: TileItem[] = [
    { key: 'mailbox', label: 'Mailbox', icon: 'mail', tone: 'mails', n: c.data?.docs, to: '/bestellingen?tab=mailbox' },
    { key: 'facturen', label: 'Facturen', icon: 'euro', tone: 'betalen', n: c.data?.pay, late: c.data?.late, to: '/facturen?tab=aankoop' },
  ]
  const v = params.get('v')
  const active: string = view ?? (params.get('tab') === 'mailbox' ? 'mailbox' : tiles.find((t) => t.key === v)?.key ?? firstTile(tiles))
  const HELP: Record<string, React.ReactNode> = {
    mailbox: 'Orderbevestigingen, facturen, leveringsbons en offertes van leveranciers uit info@ en olivier@. De bijlage wordt gelezen en gekoppeld als klant, werfadres, projectcode of bestelnummer duidelijk is. Bij twijfel staat het hier.',
    facturen: <>Uit Yuki, elk uur bijgewerkt. Betalen doe je zelf via je bank of Yuki. Domiciliëring en kaart staan apart (lijst in <RuleLink s="Facturen" />). Koppel een factuur aan een bestelling, dan telt het echte bedrag in de nacalculatie.</>,
  }
  return (
    <section>
      <PageHead title="Bestellen" help={HELP[active] ?? 'Bestellen doe je zelf bij de leverancier; tik daarna op Besteld. Pakjes die ergens klaarliggen, staan op het Overzicht bij Ophalen.'} />
      <Tiles label="Bestellen" active={active} items={[...tiles.map((t) => ({ ...t, to: `/bestellingen?v=${t.key}` })), ...extra]} onPick={() => setParams({})} />
      {active === 'mailbox' ? <MailDocs /> : active === 'facturen' ? <PurchaseInvoices /> : d.orders ? <OrderList key={active} d={d} rub={active as Rubriek} /> : d.error ? <ErrorBox error={d.error} /> : <Loading />}
    </section>
  )
}
