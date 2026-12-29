import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { SETTINGS, Section } from '../../core/Section'
import { Overzicht } from './Overzicht'
import { lazyPage } from '../../core/lazy'

const Mails = lazyPage(() => import('./Mails'), 'Mails')

const controltower: AppModule = {
  id: 'controltower',
  label: 'Overzicht',
  path: '/overzicht',
  routes: [
    { path: '/overzicht', element: createElement(Overzicht) },
    { path: '/mails', element: createElement(Section, { title: 'Instellingen', tabs: SETTINGS, children: createElement(Mails) }) },
  ],
}
export default controltower
