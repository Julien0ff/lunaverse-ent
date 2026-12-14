import type { SupabaseClient } from '@supabase/supabase-js'

export type PronoteLoginMode = 'discord' | 'password'
export const isPronoteLoginMode = (v: unknown): v is PronoteLoginMode => v === 'discord' || v === 'password'

type Db = Pick<SupabaseClient, 'from'>

async function setting(db: Db, key: string) {
  const { data, error } = await db.from('server_settings').select('value').eq('key', key).maybeSingle()
  if (error) throw new Error(error.message)
  return data?.value
}

export async function getPronoteLoginMode(db: Db): Promise<PronoteLoginMode> {
  return (await setting(db, 'pronote_login_mode')) === 'password' ? 'password' : 'discord'
}

/** Settings lists hold plain names or objects with a name, depending on their age. */
export const namesOf = (list: unknown): string[] =>
  Array.isArray(list) ? list.map(o => (typeof o === 'string' ? o : o?.name)).filter(n => typeof n === 'string' && n) : []

/** Returns an error message when the class or a club does not exist in the ENT, else null. */
export async function checkClassAndClubs(db: Db, classe: unknown, options: unknown, alreadyHeld: string[] = []): Promise<string | null> {
  if (typeof classe !== 'string' || !namesOf(await setting(db, 'rp_classes')).includes(classe)) return 'Choisis une classe de la liste.'
  if (!Array.isArray(options)) return 'Liste de clubs invalide.'
  const known = [...namesOf(await setting(db, 'rp_options')), ...alreadyHeld]
  const unknown = options.filter(o => !known.includes(o))
  return unknown.length ? `Club inconnu : ${unknown.join(', ')}.` : null
}
