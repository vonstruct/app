import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { lazyPage } from '../../core/lazy'

const RulesPage = lazyPage(() => import('./RulesPage'), 'RulesPage')

const regels: AppModule = {
  id: 'regels',
  label: 'Regels',
  path: '/regels',
  routes: [{ path: '/regels', element: createElement(RulesPage) }],
  inMenu: false,
}
export default regels
