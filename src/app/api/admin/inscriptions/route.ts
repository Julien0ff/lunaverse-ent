import { createSupabaseServer } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { requireAdmin } from '@/lib/auth-server'
import { syncStudentOnDiscord } from '@/lib/inscription-discord'
import { checkClassAndClubs } from '@/lib/inscriptions'
import { NextResponse } from 'next/server'

/** Admin database client, or null when the caller is not an admin. */
async function adminDb() {
  const admin = createSupabaseAdmin()
  return (await requireAdmin(createSupabaseServer(), admin)) ? admin : null
}
const forbidden = () => NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function GET() {
  const db = await adminDb()
  if (!db) return forbidden()

  const { data, error } = await db
    .from('inscriptions')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) return bad(error.message, 500)
  return NextResponse.json({ items: data })
}

/** Adds a student enrolled outside the Discord form (ticket): accepted straight away. */
export async function POST(request: Request) {
  const db = await adminDb()
  if (!db) return forbidden()

  try {
    const body = await request.json()
    const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 60) : '')
    const prenom = text(body.prenom), nom = text(body.nom), options = body.options ?? []
    if (!/^\d{17,20}$/.test(body.discord_id)) return bad('Choisis un membre Discord.')
    if (!prenom || !nom) return bad('Le prénom et le nom sont obligatoires.')
    const problem = await checkClassAndClubs(db, body.classe, options)
    if (problem) return bad(problem)

    const { data: active, error: activeErr } = await db.from('inscriptions').select('id')
      .eq('discord_id', body.discord_id).in('status', ['pending', 'accepted', 'completed']).limit(1)
    if (activeErr) throw activeErr
    if (active?.length) return bad('Ce membre a déjà une inscription. Modifie-la plutôt que d’en créer une autre.', 409)

    const { data: channel } = await db.from('server_settings').select('value').eq('key', 'salon_reponses').maybeSingle()
    const { data: created, error } = await db.from('inscriptions').insert({
      discord_id: body.discord_id, prenom, nom, dob: text(body.dob) || null,
      classe: body.classe, options, status: 'accepted', responses_channel_id: channel?.value ?? null,
    }).select('*').single()
    if (error) throw error

    return NextResponse.json({ success: true, warning: await syncStudentOnDiscord(db, null, created) })
  } catch (err: any) {
    return bad(err.message, 500)
  }
}

/** Changes the class and clubs of an enrolled student. */
export async function PUT(request: Request) {
  const db = await adminDb()
  if (!db) return forbidden()

  try {
    const { id, classe, options } = await request.json()
    const { data: before } = await db.from('inscriptions').select('*').eq('id', id).maybeSingle()
    if (!before) return bad('Inscription introuvable.', 404)
    if (!['accepted', 'completed'].includes(before.status)) return bad('Seule une inscription acceptée peut être modifiée.', 409)
    const previous = { ...before }
    const problem = await checkClassAndClubs(db, classe, options, before.options || [])
    if (problem) return bad(problem)

    const { error } = await db.from('inscriptions').update({ classe, options }).eq('id', id)
    if (error) throw error

    return NextResponse.json({ success: true, warning: await syncStudentOnDiscord(db, previous, { ...previous, classe, options }) })
  } catch (err: any) {
    return bad(err.message, 500)
  }
}

export async function PATCH(request: Request) {
  const db = await adminDb()
  if (!db) return forbidden()

  try {
    const { id, status, classe } = await request.json()
    if (!id || !['accepted', 'refused'].includes(status)) return bad('Invalid data')
    if (status === 'accepted' && !classe) return bad('Classe requise pour accepter.')

    const { data: inscription, error: fetchErr } = await db.from('inscriptions').select('*').eq('id', id).single()
    if (fetchErr || !inscription) throw new Error('Inscription introuvable')

    const updateData: any = { status, updated_at: new Date().toISOString() }
    if (classe !== undefined) updateData.classe = classe
    const { error } = await db.from('inscriptions').update(updateData).eq('id', id)
    if (error) throw error

    let warning: string | null = null
    const token = process.env.DISCORD_BOT_TOKEN
    if (status === 'accepted') {
      warning = await syncStudentOnDiscord(db, null, { ...inscription, classe })
    } else if (token && inscription.discord_id) {
      // Refused: tell them by DM
      const headers = { 'Authorization': `Bot ${token}`, 'Content-Type': 'application/json' }
      const dmRes = await fetch('https://discord.com/api/v10/users/@me/channels', {
        method: 'POST', headers, body: JSON.stringify({ recipient_id: inscription.discord_id })
      })
      if (dmRes.ok) {
        const dmChan = await dmRes.json()
        await fetch(`https://discord.com/api/v10/channels/${dmChan.id}/messages`, {
          method: 'POST', headers,
          body: JSON.stringify({ content: "❌ Votre inscription au serveur RP a été refusée par l'administration." })
        }).catch(console.error)
      }
    }

    return NextResponse.json({ success: true, warning })
  } catch (err: any) {
    return bad(err.message, 500)
  }
}

export async function DELETE(request: Request) {
  const db = await adminDb()
  if (!db) return forbidden()

  try {
    const { id } = await request.json()
    if (!id) return bad('ID required')
    const { error } = await db.from('inscriptions').delete().eq('id', id)
    if (error) throw error
    return NextResponse.json({ success: true })
  } catch (err: any) {
    return bad(err.message, 500)
  }
}
