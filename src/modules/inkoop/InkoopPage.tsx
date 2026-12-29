import { useSearchParams } from 'react-router'
import { PageHead, Tiles } from '../../core/kit'
import { ErrorBox, Loading } from '../../core/ui'
import { MailDocs } from '../bestellingen/MailDocs'
import { OrderCards } from '../bestellingen/Orders'
import { firstTile, orderTiles } from '../bestellingen/groups'
import { useDocCount } from '../bestellingen/store'
import { useRooms } from '../punten/points'

/**
 * Bestellen (29/12/2026): alles van leveranciers, in de volgorde waarin het gebeurt: te bestellen, onderweg, ophalen, binnen; daarna wat je moet nakijken
 * (punten die bij geen bestelling horen, en documenten uit de mailbox zonder project). Aankoopfacturen staan bij Geld.
 * Adressen: /bestellingen?v=<rubriek>; ?tab=mailbox (oude links) = Nakijken.
 */
export function InkoopPage() {
  const [params] = useSearchParams()
  const r = useRooms(), docs = useDocCount()
  const tiles = orderTiles(r.orders, docs), asked = params.get('tab') === 'mailbox' ? 'nakijken' : params.get('v')
  const active = tiles.find((t) => t.key === asked)?.key ?? firstTile(tiles)
  const list = r.orders.filter((c) => c.rub === active)
  return (
    <section>
      <PageHead title="Bestellen" help="Bestellen doe je zelf bij de leverancier; tik daarna op Besteld. Alles over een leverancier zit in zijn kaart: mails, documenten en voorstellen van VON." />
      <Tiles label="Bestellen" active={active} items={tiles.map((t) => ({ ...t, to: `/bestellingen?v=${t.key}` }))} />
      <ErrorBox error={r.error} />
      {!r.ready ? !r.error && <Loading /> : <OrderCards key={active} cards={list} rub={active} empty={active === 'nakijken' ? null : active === 'binnen' ? 'Niets de laatste 14 dagen' : undefined} />}
      {active === 'nakijken' && <div className="k-below"><h2>Documenten uit de mailbox</h2><MailDocs /></div>}
    </section>
  )
}
