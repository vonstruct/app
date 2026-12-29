import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { lazyPage } from '../../core/lazy'

const ProjectList = lazyPage(() => import('./ProjectList'), 'ProjectList')
const ProjectDetail = lazyPage(() => import('./ProjectDetail'), 'ProjectDetail')
const VersionView = lazyPage(() => import('./VersionView'), 'VersionView')

const projecten: AppModule = {
  id: 'projecten',
  label: 'Projecten',
  path: '/projecten',
  inMenu: false,
  routes: [
    { path: '/projecten', element: createElement(ProjectList) },
    { path: '/projecten/:code', element: createElement(ProjectDetail) },
    { path: '/projecten/:code/v/:version', element: createElement(VersionView) },
  ],
}
export default projecten
