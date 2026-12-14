import { createSupabaseServer } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { schoolContext, syncHealth } from '@/lib/pronote/school-data'
import { addDays, parisNow } from '@/lib/pronote/time'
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

/** How far back the timetable can be browsed. */
const PAST_DAYS = 35

/** The courses the signed-in person may see: theirs for a student, all for the staff. */
export async function GET() {
  try {
    const { data: { user } } = await createSupabaseServer().auth.getUser()
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

    const admin = createSupabaseAdmin()
    const { viewer, rules, classes } = await schoolContext(admin, user.id)
    const [{ data, error }, pronote] = await Promise.all([
      admin.from('timetable_courses')
        .select('id, target_class, course_date, day_of_week, start_time, end_time, subject, teacher_name, room, color, status, status_note, group_names')
        .or(`course_date.is.null,course_date.gte.${addDays(parisNow().date, -PAST_DAYS)}`)
        .order('course_date', { ascending: true }).order('start_time', { ascending: true }),
      syncHealth(admin, viewer.staff),
    ])
    if (error) throw error

    return NextResponse.json({
      courses: (data || []).filter(c => canSee(c, viewer, rules)),
      classes, studentClass: viewer.staff ? null : viewer.classe, staff: viewer.staff, pronote,
    })
  } catch (err: any) {
    console.error('[API EDT GET]', err)
    return NextResponse.json({ error: 'Emploi du temps indisponible.' }, { status: 500 })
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
    const { target_class, subject, teacher_name, room, day_of_week, start_time, end_time, color, status, status_note, notify_discord } = body

    if (!target_class || !subject || day_of_week === undefined || !start_time || !end_time) {
      return NextResponse.json({ error: 'Champs requis manquants (classe, matière, jour, horaires).' }, { status: 400 })
    }

    const admin = createSupabaseAdmin()
    const { data: course, error } = await admin
      .from('timetable_courses')
      .insert([{
        target_class,
        subject,
        teacher_name: teacher_name || '',
        teacher_id: user?.id,
        room: room || 'Non définie',
        day_of_week: parseInt(day_of_week),
        start_time,
        end_time,
        color: color || '#5865F2',
        status: status || 'normal',
        status_note: status_note || null
      }])
      .select()
      .single()

    if (error) throw error

    // Notification Discord si demandée
    if (notify_discord) {
      await sendCourseAlertDiscord(admin, course, 'creation')
    }

    return NextResponse.json({ success: true, course })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = createSupabaseServer()
    const { authorized } = await checkAdminOrTeacher(supabase)
    if (!authorized) {
      return NextResponse.json({ error: 'Accès réservé aux professeurs et administrateurs.' }, { status: 403 })
    }

    const body = await request.json()
    const { id, notify_discord, ...updates } = body

    if (!id) return NextResponse.json({ error: 'ID requis' }, { status: 400 })

    const admin = createSupabaseAdmin()
    const { data: oldCourse } = await admin.from('timetable_courses').select('*').eq('id', id).single()

    const { data: course, error } = await admin
      .from('timetable_courses')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single()

    if (error) throw error

    // Alerte Discord automatique en cas de modification de statut, de salle ou d'horaire
    const statusChanged = oldCourse && oldCourse.status !== course.status
    const roomChanged = oldCourse && oldCourse.room !== course.room
    if (notify_discord || statusChanged || roomChanged) {
      await sendCourseAlertDiscord(admin, course, statusChanged ? 'status_change' : 'update')
    }

    return NextResponse.json({ success: true, course })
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
    const { error } = await admin.from('timetable_courses').delete().eq('id', id)
    if (error) throw error

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

async function sendCourseAlertDiscord(supabase: any, course: any, actionType: 'creation' | 'status_change' | 'update') {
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

    const targetClass = classes.find((c: any) => c.name?.toLowerCase().trim() === course.target_class?.toLowerCase().trim())
    const channelId = targetClass?.channelId ? String(targetClass.channelId).trim().replace(/[<#>]/g, '') : null
    if (!channelId) return

    const roleMention = targetClass?.roleId ? `<@&${String(targetClass.roleId).trim().replace(/[<@&>]/g, '')}>` : ''
    const dayNames = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
    const dayName = dayNames[course.day_of_week] || 'Jour'
    const startStr = course.start_time?.slice(0, 5) || ''
    const endStr = course.end_time?.slice(0, 5) || ''

    let embedColor = 0x5865F2 // Blurple
    let title = `📚 INFO COURS : ${course.subject.toUpperCase()}`
    let desc = `**Classe :** ${course.target_class}\n**Jour :** ${dayName} (${startStr} - ${endStr})\n**Salle :** ${course.room}\n**Professeur :** ${course.teacher_name || 'Non spécifié'}`

    if (course.status === 'annule' || course.status === 'prof_absent') {
      embedColor = 0xED4245 // Red
      title = `🚫 COURS ANNULÉ : ${course.subject.toUpperCase()}`
      desc = `⚠️ **Le cours est annulé !**\n\n**Jour :** ${dayName} (${startStr} - ${endStr})\n**Motif :** ${course.status_note || (course.status === 'prof_absent' ? 'Professeur absent' : 'Cours annulé')}`
    } else if (course.status === 'modifie' || course.status === 'deplace') {
      embedColor = 0xFEE75C // Yellow/Amber
      title = `⚠️ MODIFICATION DE COURS : ${course.subject.toUpperCase()}`
      desc = `**Attention, changement sur le cours !**\n\n**Jour :** ${dayName} (${startStr} - ${endStr})\n**Salle :** **${course.room}**\n**Professeur :** ${course.teacher_name || 'Non spécifié'}\n${course.status_note ? `**Précision :** ${course.status_note}` : ''}`
    }

    const embed = {
      title,
      description: desc,
      color: embedColor,
      footer: { text: 'LunaVerse ENT — Emploi du Temps' },
      timestamp: new Date().toISOString()
    }

    await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        content: roleMention ? `${roleMention} Attention, information sur votre cours :` : undefined,
        embeds: [embed]
      })
    })
  } catch (e) {
    console.error('Error sending Discord course alert:', e)
  }
}
