import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { lazyPage } from '../../core/lazy'

const ProjectList = lazyPage(() => import('./ProjectList'), 'ProjectList')
const ProjectDetail = lazyPage(() => import('./ProjectDetail'), 'ProjectDetail')
const VersionView = lazyPage(() => import('./VersionView'), 'VersionView')
const Cijfers = lazyPage(() => import('./Cijfers'), 'Cijfers')

const projecten: AppModule = {
  id: 'projecten',
  label: 'Projecten',
  path: '/projecten',
  inMenu: false,
  also: ['/facturen', '/cijfers'],
  routes: [
    { path: '/projecten', element: createElement(ProjectList) },
    { path: '/projecten/:code', element: createElement(ProjectDetail) },
    { path: '/projecten/:code/v/:version', element: createElement(VersionView) },
    { path: '/cijfers', element: createElement(Cijfers) },
  ],
}
export default projecten
