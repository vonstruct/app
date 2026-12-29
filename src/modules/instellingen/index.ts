import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { SETTINGS, Section } from '../../core/Section'
import { lazyPage } from '../../core/lazy'

const Settings = lazyPage(() => import('./Settings'), 'Settings')

const instellingen: AppModule = {
  id: 'instellingen',
  label: 'Instellingen',
  path: '/instellingen',
  inMenu: false,
  routes: [{ path: '/instellingen', element: createElement(Section, { title: 'Instellingen', tabs: SETTINGS, children: createElement(Settings) }) }],
}
export default instellingen
