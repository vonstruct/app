import { createClient, FunctionRegion } from '@supabase/supabase-js'
import { appFetch } from './net'

// Publieke (publishable) sleutel: zonder login kan die niets lezen of wijzigen.
// Alle gegevens zitten achter de login + rijbeveiliging (is_app_user) in Supabase.
export const SUPABASE_URL = 'https://ovogwibcneioclpzhyqf.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_65zfvoGs_-NdGqz5LCfwTg_02vSdeV-'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
  global: { fetch: appFetch },
})

/** Agenda-functie: laten draaien in Ierland, naast de database (anders gaat elke databasevraag heen en weer). */
export const invokeAgenda = (opts: { body: Record<string, unknown> }) => supabase.functions.invoke('agenda', { ...opts, region: FunctionRegion.EuWest1 })
