import { createSupabaseServer } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { syncPronoteData } from '@/lib/pronote-sync'
import { NextRequest, NextResponse } from 'next/server'

let lastAutoSyncAttemptAt = 0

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

function buildCoursesQuery(admin: any, targetClass: string | null, day: string | null) {
  let query = admin
    .from('timetable_courses')
    .select('*')
    .order('day_of_week', { ascending: true })
    .order('start_time', { ascending: true })

  if (targetClass && targetClass !== 'all') {
    const clean = targetClass.toLowerCase().replace(/[^a-z0-9]/g, '')
    if (['3ea', '3ga', '3a', '3emea'].includes(clean)) {
      query = query.or('target_class.eq.3eA,target_class.eq.3ea,target_class.eq.3EA,target_class.eq.3GA,target_class.eq.3ga,target_class.eq.3a,target_class.eq.3A,target_class.eq.all')
    } else {
      query = query.or(`target_class.eq.${targetClass},target_class.eq.all`)
    }
  }

  if (day !== null && day !== undefined && day !== '') {
    query = query.eq('day_of_week', parseInt(day))
  }

  return query
}

export async function GET(request: NextRequest) {
  try {
    const supabase = createSupabaseServer()
    const admin = createSupabaseAdmin()
    const { data: { user } } = await supabase.auth.getUser()
    const { searchParams } = new URL(request.url)
    const targetClass = searchParams.get('class')
    const day = searchParams.get('day') // '6' for Samedi, '0' for Dimanche
    const forceSync = searchParams.get('sync') === '1' || searchParams.get('sync') === 'true'

    let { data: courses, error } = await buildCoursesQuery(admin, targetClass, day)

    if (error) {
      console.error('[API EDT GET] Database error:', error)
    }

    let syncTriggered = false
    let syncError: string | null = null

    // Auto-synchronisation Pronote si aucun cours en base, si forceSync=true, ou si la dernière synchro date de plus de 10 min
    const nowMs = Date.now()
    if (forceSync || nowMs - lastAutoSyncAttemptAt > 60 * 1000) {
      try {
        const { data: credsRow } = await admin
          .from('server_settings')
          .select('value')
          .eq('key', 'pronote_credentials')
          .maybeSingle()

        const credsVal = credsRow?.value as any
        if (credsVal?.token && !credsVal?.token_expired) {
          const lastSyncMs = credsVal.last_synced_at ? new Date(credsVal.last_synced_at).getTime() : 0
          const lastErrorMs = credsVal.last_error_at ? new Date(credsVal.last_error_at).getTime() : 0
          const lastAttemptMs = Math.max(lastSyncMs, lastErrorMs)
          const errLower = String(credsVal.last_error || '').toLowerCase()
          const isBlockedOrPinError =
            errLower.includes('suspendue') ||
            errLower.includes('pin') ||
            errLower.includes('expiré') ||
            errLower.includes('verrouillée')
          const cooldownElapsed = !lastAttemptMs || nowMs - lastAttemptMs > 10 * 60 * 1000
          if (forceSync || (!isBlockedOrPinError && cooldownElapsed)) {
            lastAutoSyncAttemptAt = nowMs
            syncTriggered = true
            await syncPronoteData()
            const refreshed = await buildCoursesQuery(admin, targetClass, day)
            if (refreshed.data && refreshed.data.length > 0) {
              courses = refreshed.data
            }
          }
        }
      } catch (syncErr: any) {
        syncError = syncErr?.message || String(syncErr)
        console.warn('[API EDT GET] Auto-sync Pronote ignorée:', syncError)
      }
    }

    // Récupérer l'état Pronote actuel pour le diagnostic côté client
    let pronoteInfo: any = { isConnected: false }
    try {
      const { data: latestCreds } = await admin
        .from('server_settings')
        .select('value')
        .eq('key', 'pronote_credentials')
        .maybeSingle()
      const val = latestCreds?.value as any
      if (val) {
        pronoteInfo = {
          isConnected: Boolean(val.token && !val.token_expired),
          tokenExpired: Boolean(val.token_expired),
          accountName: val.account_name || val.username || null,
          lastSyncedAt: val.last_synced_at || null,
          lastError: val.last_error || syncError || null,
          lastSyncLogs: Array.isArray(val.last_sync_logs) ? val.last_sync_logs : [],
          lastSyncErrors: Array.isArray(val.last_sync_errors) ? val.last_sync_errors : [],
          syncTriggered,
          syncError,
        }
      }
    } catch {}

    // Fallback sur le miroir server_settings si la table timetable_courses est vide ou en erreur
    if (!courses || courses.length === 0) {
      try {
        const { data: mirrorRow } = await admin
          .from('server_settings')
          .select('value')
          .eq('key', 'pronote_synced_courses')
          .maybeSingle()

        if (Array.isArray(mirrorRow?.value) && mirrorRow.value.length > 0) {
          courses = mirrorRow.value.filter((c: any) => {
            if (day !== null && day !== undefined && day !== '' && Number(c.day_of_week) !== parseInt(day)) {
              return false
            }
            return true
          })
        }
      } catch {}
    }

    // Get classes from server_settings
    const { data: classSetting } = await admin
      .from('server_settings')
      .select('value')
      .eq('key', 'rp_classes')
      .maybeSingle()

    let classes: any[] = []
    if (classSetting?.value) {
      if (Array.isArray(classSetting.value)) {
        classes = classSetting.value.map((c: any) => typeof c === 'string' ? { name: c, roleId: '', channelId: '' } : c)
      } else if (typeof classSetting.value === 'object' && Array.isArray((classSetting.value as any).classes)) {
        classes = (classSetting.value as any).classes
      }
    }

    // Exclure temporairement les classes masquées (2GT1, 3PM, 2PRO1)
    const HIDDEN_CLASSES = ['2gt1', '3pm', '2pro1']
    const visibleClasses = classes.filter((c: any) => {
      const clean = (c.name || '').toLowerCase().replace(/[^a-z0-9]/g, '')
      return !HIDDEN_CLASSES.includes(clean)
    })

    if (visibleClasses.length === 0) {
      visibleClasses.push({ name: '3eA', roleId: '', channelId: '' })
    }

    const resolveValidStudentClass = (rawCandidate: string | null | undefined): string | null => {
      if (!rawCandidate) return null
      const clean = rawCandidate.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
      if (!clean || HIDDEN_CLASSES.includes(clean)) return null
      if (['3ea', '3ga', '3a', '3emea', '3e'].includes(clean)) {
        return visibleClasses[0]?.name || '3eA'
      }
      const matched = visibleClasses.find(
        (vc: any) => (vc.name || '').toLowerCase().replace(/[^a-z0-9]/g, '') === clean
      )
      return matched ? matched.name : null
    }

    // Détection de la classe de l'élève connecté
    let studentClass: string | null = null
    if (user?.id) {
      try {
        const { data: profile } = await admin.from('profiles').select('discord_id, nickname_rp').eq('id', user.id).maybeSingle()
        if (profile?.discord_id) {
          const { data: insc } = await admin.from('inscriptions')
            .select('classe')
            .eq('discord_id', profile.discord_id)
            .in('status', ['accepted', 'completed'])
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          if (insc?.classe && insc.classe !== 'À définir') {
            studentClass = resolveValidStudentClass(insc.classe)
          }
        }
        if (!studentClass && profile?.nickname_rp && profile.nickname_rp.includes('・')) {
          const prefix = profile.nickname_rp.split('・')[0].trim()
          studentClass = resolveValidStudentClass(prefix)
        }
      } catch (ign) {}
    }

    const filteredCourses = (courses || []).filter((c: any) => {
      const clean = (c.target_class || '').toLowerCase().replace(/[^a-z0-9]/g, '')
      return !HIDDEN_CLASSES.includes(clean)
    })

    return NextResponse.json({ courses: filteredCourses, classes: visibleClasses, studentClass, pronote: pronoteInfo })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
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
