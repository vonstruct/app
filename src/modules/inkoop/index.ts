import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { lazyPage } from '../../core/lazy'

const InkoopPage = lazyPage(() => import('./InkoopPage'), 'InkoopPage')

/** Bestellen: alles van leveranciers (29/12/2026). Facturen staan bij Geld (modules/geld). */
const inkoop: AppModule = {
  id: 'inkoop',
  label: 'Bestellingen',
  path: '/bestellingen',
  routes: [
    { path: '/bestellingen', element: createElement(InkoopPage) },
  ],
}
export default inkoop
