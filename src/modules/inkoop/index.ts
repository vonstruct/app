import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { lazyPage } from '../../core/lazy'

const OrdersPage = lazyPage(() => import('../bestellingen/MailDocs'), 'OrdersPage')
const FacturenRoute = lazyPage(() => import('./FacturenRoute'), 'FacturenRoute')

/**
 * Inkoop (7 nov 2026): bestellingen, documenten uit de mailbox en aankoopfacturen op één plek.
 * /facturen zonder ?tab=aankoop = verkoopfacturen, getoond onder Projecten (FacturenRoute kiest de juiste kop en tabs).
 */
const inkoop: AppModule = {
  id: 'inkoop',
  label: 'Bestellingen',
  path: '/bestellingen',
  also: ['/facturen?tab=aankoop'],
  routes: [
    { path: '/bestellingen', element: createElement(OrdersPage) },
    { path: '/facturen', element: createElement(FacturenRoute) },
  ],
}
export default inkoop
