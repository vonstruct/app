import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { lazyPage } from '../../core/lazy'

const VonPage = lazyPage(() => import('./VonPage'), 'VonPage')

const von: AppModule = {
  id: 'von',
  label: 'VON',
  path: '/von',
  inMenu: false,
  routes: [{ path: '/von', element: createElement(VonPage) }],
}
export default von
