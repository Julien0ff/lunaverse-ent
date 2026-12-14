import { createSupabaseServer } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { requireAdmin } from '@/lib/auth-server'
import { accountCreatedMessage, syncStudentOnDiscord } from '@/lib/inscription-discord'
import { getPronoteLoginMode } from '@/lib/inscriptions'
import { deleteCredentials, saveCredentials } from '@/lib/pronote-credentials'
import { NextResponse } from 'next/server'

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

/**
 * « Ajouté sur Pronote »: tells the student their account exists. In password
 * mode the credentials are stored encrypted and the message only has a button.
 * Also used to send new credentials later.
 */
export async function POST(request: Request) {
  const db = createSupabaseAdmin()
  if (!(await requireAdmin(createSupabaseServer(), db))) return bad('Unauthorized', 403)

  try {
    const { id, login, password } = await request.json()
    if (!id) return bad('ID manquant')

    const { data: inscription } = await db.from('inscriptions').select('*').eq('id', id).maybeSingle()
    if (!inscription) return bad('Inscription introuvable', 404)
    if (!['accepted', 'completed'].includes(inscription.status)) return bad('Accepte d’abord cette inscription.', 409)

    const { data: channel } = await db.from('server_settings').select('value').eq('key', 'salon_reponses').maybeSingle()
    if (!channel?.value) return bad('Veuillez configurer le salon de réponses avant de notifier.')
    const token = process.env.DISCORD_BOT_TOKEN
    if (!token) return bad('DISCORD_BOT_TOKEN manquant.', 500)

    const withCredentials = (await getPronoteLoginMode(db)) === 'password'
    if (withCredentials) {
      const valid = (v: unknown) => typeof v === 'string' && v.trim().length > 0 && v.length <= 100
      if (!valid(login) || !valid(password)) return bad('L’identifiant et le mot de passe Pronote sont obligatoires (100 caractères maximum).')
      await saveCredentials(db, id, login.trim(), password)
    }

    const res = await fetch(`https://discord.com/api/v10/channels/${channel.value}/messages`, {
      method: 'POST',
      headers: { 'Authorization': `Bot ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(accountCreatedMessage(inscription, withCredentials)),
    }).catch(() => null)
    if (!res?.ok) {
      console.error('Discord notify error:', res ? `${res.status} ${await res.text()}` : 'unreachable')
      if (withCredentials) await deleteCredentials(db, id)
      return bad('Discord a refusé le message. Vérifie le salon de réponses, puis réessaie.', 502)
    }

    const warning = await syncStudentOnDiscord(db, null, inscription)
    await db.from('inscriptions').update({ status: 'completed' }).eq('id', id)
    return NextResponse.json({ success: true, warning })
  } catch (err: any) {
    return bad(err.message, 500)
  }
}
