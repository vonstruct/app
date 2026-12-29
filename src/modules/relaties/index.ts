import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { lazyPage } from '../../core/lazy'

const RelationsPage = lazyPage(() => import('./RelationsPage'), 'RelationsPage')

const relaties: AppModule = {
  id: 'relaties',
  label: 'Relaties',
  path: '/relaties',
  inMenu: false,
  routes: [{ path: '/relaties', element: createElement(RelationsPage) }],
}
export default relaties
