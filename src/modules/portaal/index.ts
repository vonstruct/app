import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { BEHEER, Section } from '../../core/Section'
import { lazyPage } from '../../core/lazy'

const PortalPreview = lazyPage(() => import('./PortalPreview'), 'PortalPreview')

const portaal: AppModule = {
  id: 'portaal',
  label: 'Portaal',
  path: '/portaal',
  routes: [{ path: '/portaal', element: createElement(Section, { title: 'Portaal', back: BEHEER, help: 'Zo zien klanten, je productiepartner en onderaannemers het portaal na het inloggen.', children: createElement(PortalPreview) }) }],
  inMenu: false,
}
export default portaal
