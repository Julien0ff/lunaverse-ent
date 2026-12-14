import { createSupabaseServer } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { schoolContext, syncHealth } from '@/lib/pronote/school-data'
import { canSee } from '@/lib/pronote/visibility'
import { NextRequest, NextResponse } from 'next/server'

/** The answer depends on who asks. */
export const dynamic = 'force-dynamic'

async function checkAdminOrTeacher(supabase: any) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { authorized: false, user: null }

  const { data: userRoles } = await supabase
    .from('user_roles')
    .select('role:roles(name)')
    .eq('user_id', user.id)

  const isStaff = (userRoles || []).some((ur: any) => {
    const name = ur.role?.name?.toLowerCase() || ''
    return (
      name === 'admin' ||
      name === 'professeur' ||
      name === 'direction' ||
      name === 'cpe' ||
      name === 'aed' ||
      name === 'vie scolaire' ||
      name === 'viescolaire' ||
      name === 'surveillant'
    )
  })

  return { authorized: isStaff, user }
}

/** The homework the signed-in person may see, with what they ticked. */
export async function GET() {
  try {
    const { data: { user } } = await createSupabaseServer().auth.getUser()
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

    const admin = createSupabaseAdmin()
    const { viewer, rules, classes } = await schoolContext(admin, user.id)
    const [{ data, error }, { data: ticks, error: ticksError }, pronote] = await Promise.all([
      admin.from('homeworks').select('id, target_class, subject, title, description, due_date, teacher_name, group_names').order('due_date', { ascending: true }),
      admin.from('user_homework_status').select('homework_id, completed').eq('user_id', user.id),
      syncHealth(admin, viewer.staff),
    ])
    if (error || ticksError) throw error || ticksError

    const done = new Set((ticks || []).filter(t => t.completed).map(t => t.homework_id))
    return NextResponse.json({
      homeworks: (data || []).filter(h => canSee(h, viewer, rules)).map(h => ({ ...h, completed: done.has(h.id) })),
      classes, studentClass: viewer.staff ? null : viewer.classe, staff: viewer.staff, pronote,
    })
  } catch (err: any) {
    console.error('[API Devoirs GET]', err)
    return NextResponse.json({ error: 'Devoirs indisponibles.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createSupabaseServer()
    const { authorized, user } = await checkAdminOrTeacher(supabase)
    if (!authorized) {
      return NextResponse.json({ error: 'Accès réservé aux professeurs et administrateurs.' }, { status: 403 })
    }

    const body = await request.json()
    const { target_class, subject, title, description, due_date, teacher_name, notify_discord } = body

    if (!target_class || !subject || !title || !due_date) {
      return NextResponse.json({ error: 'Champs requis manquants (classe, matière, titre, date).' }, { status: 400 })
    }

    const admin = createSupabaseAdmin()
    const { data: hw, error } = await admin
      .from('homeworks')
      .insert([{
        target_class,
        subject,
        title,
        description: description || '',
        due_date,
        teacher_name: teacher_name || '',
        teacher_id: user?.id
      }])
      .select()
      .single()

    if (error) throw error

    // Notification Discord sur le salon de classe si demandé
    if (notify_discord !== false) {
      await sendHomeworkDiscord(admin, hw)
    }

    return NextResponse.json({ success: true, homework: hw })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = createSupabaseServer()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

    const body = await request.json()
    const { homework_id, completed } = body

    if (!homework_id || completed === undefined) {
      return NextResponse.json({ error: 'homework_id et completed requis' }, { status: 400 })
    }

    const admin = createSupabaseAdmin()
    const { error } = await admin
      .from('user_homework_status')
      .upsert({
        user_id: user.id,
        homework_id,
        completed,
        completed_at: completed ? new Date().toISOString() : null
      }, { onConflict: 'user_id,homework_id' })

    if (error) throw error
    return NextResponse.json({ success: true, completed })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = createSupabaseServer()
    const { authorized } = await checkAdminOrTeacher(supabase)
    if (!authorized) {
      return NextResponse.json({ error: 'Accès réservé aux professeurs et administrateurs.' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'ID requis' }, { status: 400 })

    const admin = createSupabaseAdmin()
    const { error } = await admin.from('homeworks').delete().eq('id', id)
    if (error) throw error

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

async function sendHomeworkDiscord(supabase: any, hw: any) {
  try {
    const token = process.env.DISCORD_BOT_TOKEN
    if (!token) return

    // Find class channel & role
    const { data: classSetting } = await supabase.from('server_settings').select('value').eq('key', 'rp_classes').maybeSingle()
    let classes: any[] = []
    if (classSetting?.value) {
      if (Array.isArray(classSetting.value)) {
        classes = classSetting.value.map((c: any) => typeof c === 'string' ? { name: c, roleId: '', channelId: '' } : c)
      } else if (typeof classSetting.value === 'object' && Array.isArray((classSetting.value as any).classes)) {
        classes = (classSetting.value as any).classes
      }
    }

    const targetClass = classes.find((c: any) => c.name?.toLowerCase().trim() === hw.target_class?.toLowerCase().trim())
    const channelId = targetClass?.channelId ? String(targetClass.channelId).trim().replace(/[<#>]/g, '') : null
    if (!channelId) return

    const roleMention = targetClass?.roleId ? `<@&${String(targetClass.roleId).trim().replace(/[<@&>]/g, '')}>` : ''
    const dueFormatted = new Date(hw.due_date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

    const embed = {
      title: `📖 NOUVEAU DEVOIR : ${hw.subject.toUpperCase()}`,
      color: 0x5865F2,
      description: `**Titre :** ${hw.title}\n\n**Pour le :** 🗓️ **${dueFormatted}**\n\n**Consignes :**\n${hw.description || '_Aucune consigne spécifique._'}\n\n*Professeur : ${hw.teacher_name || 'Non spécifié'}*`,
      footer: { text: 'LunaVerse ENT — Cahier de Textes & Devoirs' },
      timestamp: new Date().toISOString()
    }

    await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        content: roleMention ? `${roleMention} Nouveau devoir ajouté :` : undefined,
        embeds: [embed]
      })
    })
  } catch (e) {
    console.error('Error sending Discord homework notification:', e)
  }
}
