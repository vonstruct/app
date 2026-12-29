import type { AppModule } from '../core/module'
import controltower from './controltower'
import inbox from './inbox'
import planning from './planning'
import instellingen from './instellingen'
import projecten from './projecten'
import regels from './regels'
import relaties from './relaties'
import portaal from './portaal'
import von from './von'
import inkoop from './inkoop'
import beheer from './beheer'

/** Volgorde = volgorde in het menu. Een nieuwe module: map aanmaken + hier één regel toevoegen. */
// Menu (29/12/2026): Overzicht · Bestellingen · Agenda, dan de lopende projecten, dan VON en Beheer (Layout.tsx). De rest via Beheer (inMenu: false).
export const modules: AppModule[] = [controltower, inkoop, planning, projecten, von, beheer, relaties, inbox, instellingen, regels, portaal]
