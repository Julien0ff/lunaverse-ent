import { createSupabaseServer } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { syncPronoteData } from '@/lib/pronote-sync'
import { NextRequest, NextResponse } from 'next/server'

let lastAutoSyncHomeworkAt = 0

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

function buildHomeworksQuery(admin: any, targetClass: string | null) {
  let query = admin
    .from('homeworks')
    .select('*')
    .order('due_date', { ascending: true })

  if (targetClass && targetClass !== 'all') {
    const clean = targetClass.toLowerCase().replace(/[^a-z0-9]/g, '')
    if (['3ea', '3ga', '3a', '3emea'].includes(clean)) {
      query = query.or('target_class.eq.3eA,target_class.eq.3ea,target_class.eq.3EA,target_class.eq.3GA,target_class.eq.3ga,target_class.eq.3a,target_class.eq.3A,target_class.eq.all')
    } else {
      query = query.or(`target_class.eq.${targetClass},target_class.eq.all`)
    }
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
    const forceSync = searchParams.get('sync') === '1' || searchParams.get('sync') === 'true'

    let { data: homeworks, error } = await buildHomeworksQuery(admin, targetClass)

    if (error) {
      console.error('[API Devoirs GET] Database error:', error)
    }

    let syncTriggered = false
    let syncError: string | null = null

    // Auto-synchronisation Pronote si aucun devoir en base, si forceSync=true, ou si la dernière synchro date de plus de 10 min
    const nowMs = Date.now()
    if (forceSync || nowMs - lastAutoSyncHomeworkAt > 60 * 1000) {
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
            lastAutoSyncHomeworkAt = nowMs
            syncTriggered = true
            await syncPronoteData()
            const refreshed = await buildHomeworksQuery(admin, targetClass)
            if (refreshed.data && refreshed.data.length > 0) {
              homeworks = refreshed.data
            }
          }
        }
      } catch (syncErr: any) {
        syncError = syncErr?.message || String(syncErr)
        console.warn('[API Devoirs GET] Auto-sync Pronote ignorée:', syncError)
      }
    }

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

    // Fallback sur le miroir server_settings si la table homeworks est vide ou en erreur
    if (!homeworks || homeworks.length === 0) {
      try {
        const { data: mirrorRow } = await admin
          .from('server_settings')
          .select('value')
          .eq('key', 'pronote_synced_homeworks')
          .maybeSingle()

        if (Array.isArray(mirrorRow?.value) && mirrorRow.value.length > 0) {
          homeworks = mirrorRow.value
        }
      } catch {}
    }

    // Get user's completion status map
    let statusMap: Record<string, boolean> = {}
    if (user?.id) {
      const { data: statuses } = await admin
        .from('user_homework_status')
        .select('homework_id, completed')
        .eq('user_id', user.id)

      if (statuses) {
        statuses.forEach((s: any) => {
          statusMap[s.homework_id] = s.completed
        })
      }
    }

    const HIDDEN_CLASSES = ['2gt1', '3pm', '2pro1']
    const formatted = (homeworks || [])
      .filter((hw: any) => {
        const clean = (hw.target_class || '').toLowerCase().replace(/[^a-z0-9]/g, '')
        return !HIDDEN_CLASSES.includes(clean)
      })
      .map((hw: any) => ({
        ...hw,
        completed: !!statusMap[hw.id]
      }))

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

    return NextResponse.json({ homeworks: formatted, classes: visibleClasses, studentClass, pronote: pronoteInfo })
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
