import {
  createSessionHandle,
  loginQrCode,
  loginToken,
  timetableFromWeek,
  timetableResources,
  classesAndGroups,
  assignmentsFromWeek,
  resourcesFromWeek,
  resourceAssignments,
  translateToWeekNumber,
  TimetableClassLesson,
  AccountKind,
  news,
  homepage,
} from './pawnote/index.js'
import { createSupabaseAdmin } from './supabase-admin'
import crypto, { randomUUID } from 'crypto'

export interface PronoteCredentials {
  url: string
  token: string
  username: string
  kind: AccountKind
  deviceUUID: string
  navigatorIdentifier?: string
  connected_at: string
  last_synced_at: string | null
  account_name?: string
  pin?: string
}

/**
 * Normalise un nom de classe ou de groupe retourné par Pronote
 * vers le nom de classe correspondant dans LunaVerse ENT (server_settings.rp_classes).
 */
export function matchPronoteToEntClass(
  pronoteName: string,
  registeredClasses: Array<{ name: string }>
): string {
  // Déterminer la classe principale de l'établissement (ex: 3eA)
  const defaultClass = registeredClasses.find(c => !['2gt1', '3pm', '2pro1'].includes(c.name.toLowerCase()))?.name || '3eA'

  if (!pronoteName) return defaultClass
  const trimmed = pronoteName.trim()
  const upper = trimmed.toUpperCase()
  const clean = upper.replace(/[^A-Z0-9]/g, '')

  // 1. Mappings connus pour la classe de 3ème (3eA, 3GA, 3A, 3EA, 3ème A, 3eme A, 3°A, groupes -3G, etc.)
  const is3A =
    ['3EA', '3GA', '3A', '3EMEA', '3MEA', '3E', '3', '3G'].includes(clean) ||
    (clean.startsWith('3') && (clean.includes('A') || clean.includes('GA') || clean.includes('EA'))) ||
    upper.endsWith('-3G') ||
    upper.endsWith(' 3G') ||
    upper.includes('3GA') ||
    upper.includes('3EA') ||
    upper.includes('3EME') ||
    upper.includes('3ÈME') ||
    upper.includes('3È') ||
    upper.includes('3°') ||
    upper.includes('TROISIEME')

  if (is3A) {
    const found = registeredClasses.find(c => {
      const low = c.name.toLowerCase().replace(/[^a-z0-9]/g, '')
      return low === '3ea' || low === '3ga' || low === '3a' || low === '3emea'
    })
    if (found) return found.name
    return defaultClass
  }

  // 2. 3PM
  if (clean === '3PM' || upper.includes('3PM')) {
    const found = registeredClasses.find(c => c.name.toLowerCase().replace(/[^a-z0-9]/g, '') === '3pm')
    if (found) return found.name
    return '3PM'
  }

  // 3. 2PRO1
  if (clean === '2PRO1' || clean === '2PRO' || upper.includes('2PRO')) {
    const found = registeredClasses.find(c => {
      const low = c.name.toLowerCase().replace(/[^a-z0-9]/g, '')
      return low === '2pro1' || low === '2pro'
    })
    if (found) return found.name
    return '2PRO1'
  }

  // 4. 2GT1
  if (clean === '2GT1' || clean === '2GT' || upper.includes('2GT')) {
    const found = registeredClasses.find(c => {
      const low = c.name.toLowerCase().replace(/[^a-z0-9]/g, '')
      return low === '2gt1' || low === '2gt'
    })
    if (found) return found.name
    return '2GT1'
  }

  // 5. Recherche exacte insensible à la casse
  const exact = registeredClasses.find(c => c.name.toLowerCase() === trimmed.toLowerCase())
  if (exact) return exact.name

  // 6. Recherche floue sans caractères spéciaux
  const fuzzy = registeredClasses.find(c => c.name.toUpperCase().replace(/[^A-Z0-9]/g, '') === clean)
  if (fuzzy) return fuzzy.name

  return trimmed
}

function decryptLoginWithPin(hexStr: string, pin: string): string | null {
  try {
    const key = crypto.createHash('md5').update(pin, 'utf8').digest()
    const iv = Buffer.alloc(16, 0)
    const decipher = crypto.createDecipheriv('aes-128-cbc', key, iv)
    let decrypted = decipher.update(hexStr, 'hex', 'utf8')
    decrypted += decipher.final('utf8')
    if (/^[a-zA-Z0-9._\-@]{2,50}$/.test(decrypted)) {
      return decrypted
    }
    return null
  } catch {
    return null
  }
}

function resolvePronotePin(loginHex: string, userEnteredPin: string): { pin: string; username: string } | null {
  if (userEnteredPin) {
    const username = decryptLoginWithPin(loginHex, userEnteredPin)
    if (username) return { pin: userEnteredPin, username }
  }
  for (let p = 0; p <= 9999; p++) {
    const candidate = String(p).padStart(4, '0')
    const username = decryptLoginWithPin(loginHex, candidate)
    if (username) {
      console.log(`[Pronote] Code PIN résolu automatiquement : ${candidate} (identifiant: ${username})`)
      return { pin: candidate, username }
    }
  }
  return null
}

/**
 * Associe l'ENT à Pronote via le QR Code Mobile généré par l'application Web de Pronote.
 */
/**
 * Account kind to log back in with. Pairing stores the kind Pronote reports,
 * which is 17 for the « administrateur » space, but Pawnote only knows the
 * login pages of 6/7/8/14/15/16 (17 would request mobile.undefined.html).
 * Pairing itself went through the direction page (kind 16), so use that.
 */
export function pronoteLoginKind(kind: unknown): AccountKind {
  const k = Number(kind) || 14
  return ([6, 7, 8, 14, 15, 16].includes(k) ? k : 16) as AccountKind
}

export async function pairPronoteWithQr({ qr, pin }: { qr: string | any; pin: string }) {
  let qrObj = qr

  // Si c'est une chaîne, parsing JSON
  if (typeof qr === 'string') {
    try {
      qrObj = JSON.parse(qr.trim())
    } catch {
      throw new Error(
        "Format JSON du QR Code invalide. Veuillez coller le texte exact issu du QR code Pronote (ex: {\"login\":\"...\",\"jeton\":\"...\",\"url\":\"...\"})."
      )
    }
  }

  if (!qrObj || typeof qrObj !== 'object') {
    throw new Error('Données du QR Code manquantes.')
  }

  if (!qrObj.login || !qrObj.jeton || !qrObj.url) {
    throw new Error('Le QR Code est incomplet (champs "login", "jeton" et "url" requis).')
  }


  const pinResolved = resolvePronotePin(qrObj.login, pin.trim())
  const effectivePin = pinResolved ? pinResolved.pin : pin.trim()
  const effectiveUsername = pinResolved ? pinResolved.username : 'utilisateur'

  let session = createSessionHandle()
  const deviceUUID = randomUUID()

  // Authentification et handshake QR Code avec pawnote.
  // Pronote 2026.2 : l'appli officielle ouvre la session en « mode validation »
  // (cookie validationAppliMobile) quand elle scanne un QR code ; on essaie ce
  // mode d'abord, puis l'ancien (appliMobile=1) si Pronote refuse le challenge.
  const SESSION_MODES = [['validationAppliMobile=1'], ['appliMobile=1']]
  let refreshInfo: any
  try {
    for (let i = 0; ; i++) {
      session = createSessionHandle()
      try {
        refreshInfo = await loginQrCode(session, {
          deviceUUID,
          pin: effectivePin,
          qr: qrObj,
          cookies: SESSION_MODES[i],
        } as any)
        console.log('[Pronote] QR pairing accepted with session mode', SESSION_MODES[i][0])
        break
      } catch (err: any) {
        const last = i === SESSION_MODES.length - 1
        if (err?.name !== 'BadCredentialsError' || last) throw err
        console.error('[Pronote] QR pairing refused with session mode', SESSION_MODES[i][0], '- trying the next one')
      }
    }
  } catch (err: any) {
    console.error('[Pronote] pairPronoteWithQr error details:', err)
    // Diagnostic without secrets (no token, no PIN): what Pronote answered.
    const ident: any = (session as any).identData || {}
    const auth: any = (session as any).authData || {}
    console.error('[Pronote] pair diagnostic:', JSON.stringify({
      pronoteVersion: (session as any).instance?.version,
      accountKind: (session as any).information?.accountKind,
      qrHost: (() => { try { return new URL(qrObj.url).host } catch { return null } })(),
      qrPath: (() => { try { return new URL(qrObj.url).pathname } catch { return null } })(),
      pinTypedMatched: Boolean(pinResolved && pinResolved.pin === pin.trim()),
      pinFoundByScan: Boolean(pinResolved && pinResolved.pin !== pin.trim()),
      usernameLength: pinResolved?.username?.length ?? null,
      identifyKeys: Object.keys(ident),
      modeCompLog: ident.modeCompLog, modeCompMdp: ident.modeCompMdp,
      hasAlea: typeof ident.alea === 'string' && ident.alea.length > 0,
      challengeLength: typeof ident.challenge === 'string' ? ident.challenge.length : null,
      identLogin: typeof ident.login === 'string' ? ident.login.length : null,
      authKeys: Object.keys(auth),
      acces: auth.Acces, accesMessage: auth.AccesMessage,
    }))
    if (err?.name === 'BadCredentialsError') {
      throw new Error(
        `Échec d'authentification Pronote pour "${effectiveUsername}" (code PIN: ${effectivePin}). Le jeton du QR Code a expiré (validité 10 min) ou a été invalidé. Veuillez fermer la fenêtre du QR Code sur Pronote, en générer un nouveau et réappairer immédiatement.`
      )
    }
    if (err?.name === 'AccountDisabledError') {
      throw new Error("Ce compte Pronote est désactivé.")
    }
    if (err?.name === 'AccessDeniedError') {
      throw new Error("Accès refusé par le serveur Pronote ou autorisations insuffisantes.")
    }
    if (err?.name === 'SuspendedIPError') {
      throw new Error("L'adresse IP a été temporairement suspendue par Pronote. Veuillez patienter quelques minutes.")
    }
    if (err?.name === 'PageUnavailableError' || err?.name === 'BusyPageError') {
      throw new Error("Le serveur Pronote est temporairement indisponible ou la page demandée n'a pas répondu.")
    }
    throw new Error(err?.message || "Erreur lors de l'appairage avec Pronote.")
  }

  const admin = createSupabaseAdmin()
  const { data: existingCredsRow } = await admin
    .from('server_settings')
    .select('value')
    .eq('key', 'pronote_credentials')
    .maybeSingle()
  const oldCreds = (existingCredsRow?.value || {}) as any
  const preservedPin =
    oldCreds?.pin_verified && oldCreds?.pin && (!oldCreds?.username || oldCreds.username === refreshInfo.username)
      ? String(oldCreds.pin)
      : effectivePin

  const creds: PronoteCredentials & { pin_verified?: boolean } = {
    url: refreshInfo.url,
    token: refreshInfo.token,
    username: refreshInfo.username,
    kind: pronoteLoginKind(refreshInfo.kind),
    deviceUUID: oldCreds?.deviceUUID || deviceUUID,
    navigatorIdentifier: refreshInfo.navigatorIdentifier || oldCreds?.navigatorIdentifier || undefined,
    connected_at: new Date().toISOString(),
    last_synced_at: null,
    account_name: (session.user as any)?.name || refreshInfo.username,
    pin: preservedPin,
    pin_verified: Boolean(oldCreds?.pin_verified && preservedPin === oldCreds?.pin),
  }

  // Enregistrer le token dans server_settings
  await admin.from('server_settings').upsert({
    key: 'pronote_credentials',
    value: creds,
    updated_at: new Date().toISOString(),
  })

  // Synchronisation immédiate des données
  let coursesCount = 0
  let homeworksCount = 0
  try {
    const syncRes = await syncPronoteData()
    coursesCount = syncRes.coursesCount
    homeworksCount = syncRes.homeworksCount
  } catch (syncErr: any) {
    console.warn('[PronoteSync] Premier sync post-appairage:', syncErr?.message || syncErr)
  }

  return {
    success: true,
    username: refreshInfo.username,
    accountName: creds.account_name,
    url: refreshInfo.url,
    kind: refreshInfo.kind,
    coursesCount,
    homeworksCount,
  }
}

/**
 * Récupère le statut de connexion Pronote actuel.
 */
export async function getPronoteStatus() {
  const admin = createSupabaseAdmin()
  const { data } = await admin
    .from('server_settings')
    .select('value')
    .eq('key', 'pronote_credentials')
    .maybeSingle()

  if (!data?.value || !data.value.token) {
    return { isConnected: false, tokenExpired: false, lastError: null }
  }

  const creds = data.value as any
  const isExpired = !!creds.last_error && creds.last_error.toLowerCase().includes('expiré')

  return {
    isConnected: !isExpired,
    tokenExpired: isExpired,
    lastError: creds.last_error || null,
    lastErrorAt: creds.last_error_at || null,
    url: creds.url,
    username: creds.username,
    accountName: creds.account_name || creds.username,
    kind: creds.kind,
    connectedAt: creds.connected_at,
    lastSyncedAt: creds.last_synced_at,
    lastSyncLogs: creds.last_sync_logs || [],
    lastSyncErrors: creds.last_sync_errors || [],
  }
}

/**
 * Exécute une synchronisation complète des cours du week-end et des devoirs depuis Pronote.
 */
/**
 * True when the last Pronote error means retrying makes things worse (IP
 * suspended, PIN refused, token expired, session locked, too many failed
 * authentications): the page-load auto-sync must wait for a manual sync.
 */
export function pronoteAutoSyncBlocked(lastError: unknown): boolean {
  const e = String(lastError || '').toLowerCase()
  return ['suspendue', 'pin', 'expiré', 'verrouillée', "erreurs d'authentification"].some(k => e.includes(k))
}

/**
 * Runs a sync and, when it throws, stores the error with its time so the
 * auto-sync cooldown applies (otherwise every EDT/Devoirs page load retried,
 * which kept Pronote's authentication lockout going).
 */
export async function syncPronoteData() {
  try {
    return await runPronoteSync()
  } catch (err: any) {
    try {
      const admin = createSupabaseAdmin()
      const { data } = await admin.from('server_settings').select('value').eq('key', 'pronote_credentials').maybeSingle()
      if (data?.value) {
        const at = new Date().toISOString()
        await admin.from('server_settings').update({
          value: { ...data.value, last_error: String(err?.message || err), last_error_at: at },
          updated_at: at,
        }).eq('key', 'pronote_credentials')
      }
    } catch { /* keep the original error */ }
    throw err
  }
}

/**
 * Scheduled sync (bot). Returns null without contacting Pronote while the last
 * error is a blocking one: a manual sync has to succeed first.
 */
export async function autoSyncPronote() {
  const { data } = await createSupabaseAdmin()
    .from('server_settings')
    .select('value')
    .eq('key', 'pronote_credentials')
    .maybeSingle()
  if (pronoteAutoSyncBlocked((data?.value as any)?.last_error)) return null
  return syncPronoteData()
}

async function runPronoteSync() {
  const admin = createSupabaseAdmin()
  const { data: credsData } = await admin
    .from('server_settings')
    .select('value')
    .eq('key', 'pronote_credentials')
    .maybeSingle()

  if (!credsData?.value || !credsData.value.token) {
    throw new Error('Pronote n\'est pas encore appairé. Veuillez d\'abord associer votre compte via QR Code.')
  }

  const creds = credsData.value as PronoteCredentials
  let session = createSessionHandle()
  let effectiveToken = creds.token
  const effectiveDeviceUUID = creds.deviceUUID || randomUUID()
  let effectiveNavigatorIdentifier: string | undefined = creds.navigatorIdentifier || undefined

  const reconnectSession = async () => {
    const newSession = createSessionHandle()
    const res = await loginToken(newSession, {
      url: creds.url,
      kind: pronoteLoginKind(creds.kind),
      username: creds.username,
      token: effectiveToken,
      deviceUUID: effectiveDeviceUUID,
      navigatorIdentifier: effectiveNavigatorIdentifier,
      pin: creds.pin,
    })
    const newNavId = res?.navigatorIdentifier || (newSession as any)?.instance?.navigatorIdentifier || effectiveNavigatorIdentifier
    const tokenChanged = Boolean(res?.token && res.token !== effectiveToken)
    const navChanged = Boolean(newNavId && newNavId !== effectiveNavigatorIdentifier)
    if (res?.token) effectiveToken = res.token
    if (newNavId) effectiveNavigatorIdentifier = newNavId

    if (tokenChanged || navChanged || (newSession as any).doubleAuthResolved) {
      await admin.from('server_settings').update({
        value: {
          ...creds,
          token: effectiveToken,
          deviceUUID: effectiveDeviceUUID,
          navigatorIdentifier: effectiveNavigatorIdentifier,
          pin_verified: (newSession as any).doubleAuthResolved ? true : (creds as any).pin_verified,
          last_error: null,
          last_error_at: null,
        },
        updated_at: new Date().toISOString(),
      }).eq('key', 'pronote_credentials')
    }
    session = newSession
    return res
  }

  // Reconnexion avec le jeton mobile permanent
  try {
    await reconnectSession()
    console.log(`[PronoteSync] Login successful for ${creds.username}, kind=${creds.kind}, url=${creds.url}`)
  } catch (err: any) {
    if (err?.name === 'SuspendedIPError') {
      throw new Error("L'adresse IP a été temporairement suspendue par Pronote. Relancez une synchronisation manuelle une fois l'adresse débloquée.")
    }
    if (
      err?.name === 'RateLimitedError' ||
      err?.message?.toLowerCase().includes('rate-limit') ||
      err?.message?.toLowerCase().includes('requêtes')
    ) {
      throw new Error("Pronote a temporairement limité les requêtes (sécurité anti-flood). Veuillez patienter 1 à 2 minutes avant de relancer la synchronisation.")
    }
    if (
      err?.name === 'BadCredentialsError' ||
      err?.message?.includes('challenge') ||
      err?.message?.includes('credentials')
    ) {
      const errorMsg = "Le jeton de connexion Pronote a expiré ou a été révoqué par le serveur Pronote. Veuillez déconnecter le compte et réappairer avec un nouveau QR Code."
      try {
        await admin.from('server_settings').update({
          value: {
            ...creds,
            last_error: errorMsg,
            last_error_at: new Date().toISOString(),
          },
          updated_at: new Date().toISOString(),
        }).eq('key', 'pronote_credentials')
      } catch (ign) { }
      throw new Error(errorMsg)
    }
    throw err
  }

  // Récupération des classes RP déclarées
  const { data: classSetting } = await admin
    .from('server_settings')
    .select('value')
    .eq('key', 'rp_classes')
    .maybeSingle()

  let registeredClasses: Array<{ name: string; roleId?: string; channelId?: string }> = []
  if (classSetting?.value) {
    if (Array.isArray(classSetting.value)) {
      registeredClasses = classSetting.value.map((c: any) =>
        typeof c === 'string' ? { name: c } : c
      )
    } else if (typeof classSetting.value === 'object' && Array.isArray((classSetting.value as any).classes)) {
      registeredClasses = (classSetting.value as any).classes
    }
  }
  if (!registeredClasses.some(c => !['2gt1', '3pm', '2pro1'].includes((c.name || '').toLowerCase()))) {
    registeredClasses.push({ name: '3eA' })
  }

  const defaultVisibleClass =
    registeredClasses.find(c => !['2gt1', '3pm', '2pro1'].includes((c.name || '').toLowerCase()))?.name || '3eA'

  // Calcul des semaines à synchroniser (borné sur le calendrier scolaire Pronote)
  const now = new Date()
  const maxWeek = session.instance?.lastDate
    ? Math.max(1, translateToWeekNumber(new Date(session.instance.lastDate), session.instance.firstMonday))
    : 53
  const clampWeek = (w: number) => Math.max(1, Math.min(maxWeek, w))

  const rawCurrentWeek = translateToWeekNumber(now, session.instance.firstMonday)
  const businessDate = session.instance?.nextBusinessDay ? new Date(session.instance.nextBusinessDay) : now
  const rawBusinessWeek = translateToWeekNumber(businessDate, session.instance.firstMonday)

  const baseWeek = rawCurrentWeek >= 1 && rawCurrentWeek <= maxWeek ? rawCurrentWeek : clampWeek(rawBusinessWeek)

  const weeksToFetch = Array.from(new Set([
    clampWeek(baseWeek - 1),
    baseWeek,
    clampWeek(baseWeek + 1),
    clampWeek(baseWeek + 2),
  ]))

  const preparedCourses: any[] = []
  const preparedHomeworks: any[] = []
  const syncLogs: string[] = []
  const syncErrors: string[] = []
  const lessonResourcesToInspect = new Map<string, string>()

  const authTabs = session.user?.authorizations?.tabs || []
  const hasDoubleAuth = Boolean((session as any).authData?.actionsDoubleAuth)
  const daActions = Array.isArray((session as any).doubleAuthActions) ? (session as any).doubleAuthActions : []
  const daModes = Array.isArray((session as any).doubleAuthModes) ? (session as any).doubleAuthModes : []
  const uRes = (session as any).userResource
  syncLogs.push(
    `Session: user=${session.user?.name || creds.username} (kind=${creds.kind}, resG=${uRes?.kind ?? '?'}, resN=${uRes?.id ?? '?'}), sem=${baseWeek}, onglets=[${authTabs.join(',')}], 2FA=${hasDoubleAuth ? `oui (actions=[${daActions.join(',')}], modes=[${daModes.join(',')}])` : 'non'}${creds.pin ? ' (PIN configuré)' : ' (SANS PIN)'}`
  )
  if ((session as any).doubleAuthError) {
    syncErrors.push(`Erreur 2FA PIN: ${(session as any).doubleAuthError}`)
  }
  if ((session as any).paramError) {
    syncLogs.push(`Note ParametresUtilisateur: ${(session as any).paramError}`)
  }

  // Si la double authentification (SecurisationCompteDoubleAuth) a échoué (ex: IP provisoirement suspendue ou code PIN ANSSI différent du code QR),
  // la session Pronote n'est pas encore déverrouillée : on s'arrête immédiatement pour ne pas envoyer 30+ requêtes en échec ni prolonger le blocage IP.
  if (
    (session as any).doubleAuthError ||
    (hasDoubleAuth && !(session as any).doubleAuthResolved && String((session as any).paramError || '').includes('droits sont insuffisants'))
  ) {
    const abortErr =
      (session as any).doubleAuthError ||
      'Session verrouillée par la double authentification Pronote (code PIN de sécurité requis ou incorrect).'
    if (syncErrors.length === 0) {
      syncErrors.push(`Erreur 2FA PIN: ${abortErr}`)
    }
    const abortIso = new Date().toISOString()
    await admin
      .from('server_settings')
      .update({
        value: {
          ...creds,
          token: effectiveToken,
          deviceUUID: effectiveDeviceUUID,
          navigatorIdentifier: effectiveNavigatorIdentifier,
          last_error: syncErrors[0],
          last_error_at: abortIso,
          last_sync_logs: syncLogs,
          last_sync_errors: syncErrors,
        },
        updated_at: abortIso,
      })
      .eq('key', 'pronote_credentials')

    return {
      success: false,
      coursesCount: 0,
      homeworksCount: 0,
      alertsSent: 0,
      newsSent: 0,
      syncedAt: abortIso,
      syncLogs,
      syncErrors,
    }
  }

  const isSessionDeadError = (err: any) => {
    const msg = String(err?.message || err || '').toLowerCase()
    const name = String(err?.name || '')
    return (
      name === 'PageUnavailableError' ||
      name === 'SessionExpiredError' ||
      msg.includes('expiré') ||
      msg.includes("n'a pas répondu") ||
      msg.includes('indisponible')
    )
  }

  const processLesson = (item: any, fallbackClassName = '') => {
    if (!item || item.is !== 'lesson') return
    const lesson = item as TimetableClassLesson
    if (!lesson.startDate || !lesson.endDate) return

    const start = new Date(lesson.startDate)
    const end = new Date(lesson.endDate)
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return

    const dayOfWeek = start.getDay() // 6 = Samedi, 0 = Dimanche
    // Strictement Samedi (6) ou Dimanche (0) pour LunaVerse RP
    if (dayOfWeek !== 6 && dayOfWeek !== 0) return

    let status = 'normal'
    const lowerStatus = (lesson.status || '').toLowerCase()
    if (lesson.canceled || lowerStatus.includes('annul')) {
      status = 'annule'
    } else if (lowerStatus.includes('absent')) {
      status = 'prof_absent'
    } else if (lowerStatus.includes('déplacé') || lowerStatus.includes('deplace')) {
      status = 'deplace'
    } else if (lowerStatus.includes('modifi') || lowerStatus.includes('chang') || lowerStatus.includes('remplac')) {
      status = 'modifie'
    }

    const rawGroup = lesson.groupNames?.[0] || fallbackClassName || lesson.personalNames?.[0] || ''
    let targetClass = matchPronoteToEntClass(rawGroup, registeredClasses)
    if (!targetClass || ['2gt1', '3pm', '2pro1'].includes(targetClass.toLowerCase())) {
      if (!rawGroup || !['2gt1', '3pm', '2pro1'].includes(rawGroup.toLowerCase().replace(/[^a-z0-9]/g, ''))) {
        targetClass = defaultVisibleClass
      }
    }

    const startTimeStr = `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}:00`
    const endTimeStr = `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}:00`
    const subjectName = (lesson.subject?.name || 'Matière générale').trim()

    if (lesson.lessonResourceID) {
      lessonResourcesToInspect.set(String(lesson.lessonResourceID), targetClass)
    }

    const courseObj = {
      pronote_id: lesson.id ? String(lesson.id) : undefined,
      target_class: targetClass,
      subject: subjectName,
      teacher_name: lesson.teacherNames?.[0] || 'Enseignant',
      room: lesson.classrooms?.[0] || 'Salle à définir',
      day_of_week: dayOfWeek,
      start_time: startTimeStr,
      end_time: endTimeStr,
      color: lesson.backgroundColor || '#5865F2',
      status,
      status_note: lesson.status || null,
    }

    const existingIdx = preparedCourses.findIndex(
      c =>
        (c.pronote_id && courseObj.pronote_id && c.pronote_id === courseObj.pronote_id) ||
        (c.target_class === courseObj.target_class &&
          c.day_of_week === courseObj.day_of_week &&
          c.start_time === courseObj.start_time &&
          c.subject === courseObj.subject)
    )
    if (existingIdx >= 0) {
      preparedCourses[existingIdx] = courseObj
    } else {
      preparedCourses.push(courseObj)
    }
  }

  const processAssignment = (assign: any, fallbackClassName = '') => {
    if (!assign) return
    const deadlineDate = assign.deadline ? new Date(assign.deadline) : new Date()
    const dueDate = !isNaN(deadlineDate.getTime())
      ? deadlineDate.toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0]

    const rawGroup = assign.className || assign.themes?.[0]?.name || fallbackClassName || ''
    let targetClass = matchPronoteToEntClass(rawGroup, registeredClasses)
    if (
      !targetClass ||
      targetClass === 'all' ||
      targetClass === rawGroup ||
      ['2gt1', '3pm', '2pro1'].includes(targetClass.toLowerCase())
    ) {
      if (!rawGroup || !['2gt1', '3pm', '2pro1'].includes(rawGroup.toLowerCase().replace(/[^a-z0-9]/g, ''))) {
        targetClass = defaultVisibleClass
      }
    }

    const cleanDesc = cleanPronoteHtml(assign.description || '')
    const firstLine = cleanDesc.split('\n').map(l => l.trim()).find(Boolean) || ''
    const subjectName = (assign.subject?.name || 'Devoirs').trim()
    const titleStr = (firstLine || `Travail à faire en ${subjectName}`).slice(0, 80)

    const hwObj = {
      pronote_id: assign.id ? String(assign.id) : undefined,
      target_class: targetClass,
      subject: subjectName,
      title: titleStr,
      description: cleanDesc || titleStr,
      due_date: dueDate,
    }

    const existingIdx = preparedHomeworks.findIndex(
      h =>
        (h.pronote_id && hwObj.pronote_id && h.pronote_id === hwObj.pronote_id) ||
        (h.target_class === hwObj.target_class &&
          h.subject === hwObj.subject &&
          h.due_date === hwObj.due_date &&
          h.title === hwObj.title)
    )
    if (existingIdx >= 0) {
      preparedHomeworks[existingIdx] = hwObj
    } else {
      preparedHomeworks.push(hwObj)
    }
  }

  const isStaff = [14, 15, 16].includes(pronoteLoginKind(creds.kind))
  let pronoteClassesToFetch: Array<{ id: string | number; pronoteName: string; entName: string; kind: number }> = []
  let pronoteGroupsToFetch: Array<{ id: string | number; pronoteName: string; entName: string; kind: number }> = []
  const availablePronoteClasses: Array<{ id: string | number; name: string; kind: number }> = []

  const isMaskedClass = (name: string) => {
    const cleanName = String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '')
    return ['2gt1', '2gt', '3pm', '2pro1', '2pro'].includes(cleanName)
  }

  const isValidPronoteClass = (name: any, id: any) => {
    const sName = String(name || '').trim()
    const sId = String(id ?? '').trim().replace(/^#/, '')
    if (!sName || !sId || sId === '0' || sName === 'photo.jpg') return false
    if (sId.startsWith('74#') || sId.startsWith('93#') || sId.startsWith('105#')) return false
    const low = sName.toLowerCase()
    if (
      low.startsWith('trimestre') ||
      low.startsWith('semestre') ||
      low.startsWith('mestre') ||
      low.startsWith('période') ||
      low.startsWith('periode') ||
      low.includes('maîtrise') ||
      low.includes('maitrise') ||
      low.includes('insuffisant') ||
      low.includes('fragile') ||
      low.includes('satisfaisant') ||
      low === 'année' ||
      low === 'annee' ||
      low.startsWith('année ') ||
      low.startsWith('hors période') ||
      low.startsWith('brevet') ||
      low.startsWith('bac ') ||
      low.startsWith('contrôle') ||
      low.startsWith('diplôme')
    ) {
      return false
    }
    return true
  }

  const addAvailableClass = (item: any) => {
    if (!item) return
    const id = item.id ?? item.N
    const name = item.name ?? item.L
    const cleanId = String(id ?? '').trim().replace(/^#/, '')
    let kind = item.kind ?? item.G ?? 1
    if (cleanId.startsWith('60#')) kind = 2
    else if (cleanId.startsWith('23#')) kind = 1
    if (isValidPronoteClass(name, id)) {
      if (!availablePronoteClasses.some(c => String(c.id) === String(id) || c.name === name)) {
        availablePronoteClasses.push({ id, name, kind })
      }
    }
  }

  for (const item of (session as any).classes || []) {
    addAvailableClass(item)
  }

  const hasMatchingRpClass = () =>
    availablePronoteClasses.some(pc =>
      !isMaskedClass(pc.name) &&
      (['3ea', '3ga', '3a', '3emea'].includes(String(pc.name || '').toLowerCase().replace(/[^a-z0-9]/g, '')) ||
        pc.kind === 1)
    )

  if (isStaff && (availablePronoteClasses.length === 0 || !hasMatchingRpClass())) {
    try {
      const resEDT = await timetableResources(session)
      const resList = Array.isArray(resEDT?.listeRessources)
        ? resEDT.listeRessources
        : (resEDT?.listeRessources?.V || [])
      for (const group of resList) {
        const subList = Array.isArray(group?.liste)
          ? group.liste
          : (group?.liste?.V || (group?.G === 1 || group?.G === 26 ? [group] : []))
        for (const item of subList) {
          addAvailableClass(item)
        }
      }
    } catch (resErr: any) {
      syncLogs.push(`Note ListeRessources EmploiDuTemps: ${resErr?.message || resErr}`)
      if (isSessionDeadError(resErr)) {
        try { await reconnectSession() } catch { }
      }
    }

    if (availablePronoteClasses.length === 0 || !hasMatchingRpClass()) {
      try {
        const cAndG = await classesAndGroups(session)
        const cList = Array.isArray(cAndG?.listeClasses) ? cAndG.listeClasses : (cAndG?.listeClasses?.V || [])
        for (const item of cList) {
          addAvailableClass(item)
        }
      } catch (cgErr: any) {
        syncLogs.push(`Note ListeClassesEtGroupes: ${cgErr?.message || cgErr}`)
        if (isSessionDeadError(cgErr)) {
          try { await reconnectSession() } catch { }
        }
      }
    }
  }

  if (availablePronoteClasses.length > 0) {
    syncLogs.push(`Pronote: ${availablePronoteClasses.length} ressource(s) détectée(s) : ${availablePronoteClasses.map(c => `${c.name} [G=${c.kind}, id=${c.id}]`).join(', ')}`)

    for (const pc of availablePronoteClasses) {
      if (isMaskedClass(pc.name)) continue
      const mappedEntName = matchPronoteToEntClass(pc.name, registeredClasses)
      if (isMaskedClass(mappedEntName)) continue
      const targetEntName = mappedEntName && mappedEntName !== pc.name ? mappedEntName : defaultVisibleClass

      if (pc.kind === 2 || String(pc.id).replace(/^#/, '').startsWith('60#')) {
        if (!pronoteGroupsToFetch.some(g => String(g.id) === String(pc.id))) {
          pronoteGroupsToFetch.push({
            id: pc.id,
            pronoteName: pc.name,
            entName: targetEntName,
            kind: 2,
          })
        }
      } else {
        if (!pronoteClassesToFetch.some(p => String(p.id) === String(pc.id))) {
          pronoteClassesToFetch.push({
            id: pc.id,
            pronoteName: pc.name,
            entName: targetEntName,
            kind: pc.kind || 1,
          })
        }
      }
    }

    syncLogs.push(
      `Classes ciblées EDT : ${pronoteClassesToFetch.map(c => `${c.pronoteName} -> ${c.entName} (G=${c.kind})`).join(', ') || 'aucune'}${pronoteGroupsToFetch.length > 0 ? ` | Groupes 3G : ${pronoteGroupsToFetch.map(g => g.pronoteName).join(', ')}` : ''}`
    )
  } else if (isStaff) {
    syncLogs.push(`Compte ${Number(creds.kind) === 14 ? 'Vie Scolaire' : 'Staff'} connecté. Interrogation directe de l'emploi du temps et du cahier de textes.`)
  }

  const skippedWeekdayLessons: string[] = []
  const processLessonWithDiag = (item: any, fallbackClassName = '') => {
    if (item && item.is === 'lesson' && item.startDate) {
      const d = new Date(item.startDate)
      if (!isNaN(d.getTime()) && d.getDay() !== 6 && d.getDay() !== 0) {
        const dayNames = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
        skippedWeekdayLessons.push(`${item.subject?.name || 'Cours'} (${dayNames[d.getDay()]} ${d.toLocaleDateString('fr-FR')})`)
      }
    }
    processLesson(item, fallbackClassName)
  }

  const fetchWeekData = async (weekNum: number) => {
    let weekCoursesReceived = 0

    if (pronoteClassesToFetch.length > 0) {
      for (const pClass of pronoteClassesToFetch) {
        if (pClass.id === undefined || pClass.id === null || pClass.id === 0 || pClass.id === '0' || pClass.id === '') {
          continue
        }
        const classResource = { G: pClass.kind || 1, N: pClass.id, L: pClass.pronoteName }
        try {
          const timetable = await timetableFromWeek(session, weekNum, classResource)
          const classesCount = timetable?.classes?.length || 0
          if (classesCount > 0) {
            weekCoursesReceived += classesCount
            syncLogs.push(`Semaine ${weekNum} (${pClass.pronoteName}): ${classesCount} cours reçus de Pronote`)
          } else if (weekNum === baseWeek && (timetable as any)?._rawKeys) {
            syncLogs.push(`Diag EDT sem ${weekNum} (${pClass.pronoteName}): 0 cours (clés: [${(timetable as any)._rawKeys.join(', ')}])`)
          }
          for (const item of timetable?.classes || []) {
            processLessonWithDiag(item, pClass.entName)
          }
        } catch (errClassWeek: any) {
          if (isSessionDeadError(errClassWeek)) {
            try { await reconnectSession() } catch { }
          }
          const errMsg = `Erreur EDT semaine ${weekNum} (classe ${pClass.pronoteName}): ${errClassWeek?.message || errClassWeek}`
          syncErrors.push(errMsg)
          console.warn(`[PronoteSync] ${errMsg}`)
        }

        // Tenter également les devoirs pour cette classe
        try {
          const classAssignments = await (assignmentsFromWeek as any)(session, weekNum, undefined, classResource)
          if (Array.isArray(classAssignments) && classAssignments.length > 0) {
            syncLogs.push(`Semaine ${weekNum} (${pClass.pronoteName}): ${classAssignments.length} devoir(s) reçu(s)`)
            for (const assign of classAssignments) {
              processAssignment(assign, pClass.entName)
            }
          }
        } catch (errClassHw: any) {
          if (isSessionDeadError(errClassHw)) {
            try { await reconnectSession() } catch { }
          }
        }
      }
    }

    // Interroger également les groupes (-3G) sur la semaine courante/suivante ou si la classe 3GA n'a retourné aucun cours
    if ((weekCoursesReceived === 0 || weekNum === baseWeek || weekNum === clampWeek(baseWeek + 1)) && pronoteGroupsToFetch.length > 0) {
      for (const pGroup of pronoteGroupsToFetch) {
        const groupResource = { G: pGroup.kind || 2, N: pGroup.id, L: pGroup.pronoteName }
        try {
          const timetable = await timetableFromWeek(session, weekNum, groupResource)
          const classesCount = timetable?.classes?.length || 0
          if (classesCount > 0) {
            weekCoursesReceived += classesCount
            syncLogs.push(`Semaine ${weekNum} (groupe ${pGroup.pronoteName}): ${classesCount} cours reçus de Pronote`)
          }
          for (const item of timetable?.classes || []) {
            processLessonWithDiag(item, pGroup.entName)
          }
        } catch (errGrp: any) {
          if (isSessionDeadError(errGrp)) {
            try { await reconnectSession() } catch { }
          }
        }

        try {
          const grpAssignments = await (assignmentsFromWeek as any)(session, weekNum, undefined, groupResource)
          if (Array.isArray(grpAssignments) && grpAssignments.length > 0) {
            syncLogs.push(`Semaine ${weekNum} (groupe ${pGroup.pronoteName}): ${grpAssignments.length} devoir(s) reçu(s)`)
            for (const assign of grpAssignments) {
              processAssignment(assign, pGroup.entName)
            }
          }
        } catch {}
      }
    }

    // Fallback ou compte Élève/Enseignant (ou si la requête par classe/groupe n'a renvoyé aucun cours)
    if (pronoteClassesToFetch.length === 0 || weekCoursesReceived === 0) {
      try {
        const timetable = await timetableFromWeek(session, weekNum)
        const classesCount = timetable?.classes?.length || 0
        if (classesCount > 0) {
          weekCoursesReceived += classesCount
          syncLogs.push(`Semaine ${weekNum} (compte): ${classesCount} cours reçus de Pronote`)
        }
        for (const item of timetable?.classes || []) {
          processLessonWithDiag(item)
        }
      } catch (errWeek: any) {
        if (isSessionDeadError(errWeek)) {
          try { await reconnectSession() } catch { }
        }
        if (pronoteClassesToFetch.length === 0) {
          const errMsg = `Erreur EDT semaine ${weekNum}: ${errWeek?.message || errWeek}`
          syncErrors.push(errMsg)
          console.warn(`[PronoteSync] ${errMsg}`)
        }
      }
    }

    // Récupération globale des devoirs de la semaine
    try {
      const assignments = await assignmentsFromWeek(session, weekNum)
      const hwCount = assignments?.length || 0
      if (hwCount > 0) {
        syncLogs.push(`Semaine ${weekNum}: ${hwCount} devoir(s) reçu(s) de Pronote`)
      }
      for (const assign of assignments || []) {
        processAssignment(assign)
      }
    } catch (errHw: any) {
      if (isSessionDeadError(errHw)) {
        try { await reconnectSession() } catch { }
      }
      if (!isStaff) {
        const errMsg = `Erreur devoirs semaine ${weekNum}: ${errHw?.message || errHw}`
        syncErrors.push(errMsg)
        console.warn(`[PronoteSync] ${errMsg}`)
      }
    }

    return weekCoursesReceived
  }

  for (const weekNum of weeksToFetch) {
    await fetchWeekData(weekNum)
  }

  // Fallback PageAccueil (onglet 7) + scan des premières semaines si aucun cours n'a été trouvé sur weeksToFetch
  if (preparedCourses.length === 0) {
    try {
      const home: any = await homepage(session)
      const homeLessons = home?.timetable?.classes || []
      const homeHws = home?.homeworks || []
      if (homeLessons.length > 0 || homeHws.length > 0) {
        syncLogs.push(`PageAccueil: ${homeLessons.length} cours et ${homeHws.length} devoir(s) trouvés`)
        for (const item of homeLessons) processLessonWithDiag(item)
        for (const hw of homeHws) processAssignment(hw)
      }
    } catch (homeErr: any) {
      syncLogs.push(`Note PageAccueil: ${homeErr?.message || homeErr}`)
    }
  }

  if (preparedCourses.length === 0) {
    const extraWeeks = [1, 2, 3, 4, 5, 6].filter(w => !weeksToFetch.includes(w))
    for (const w of extraWeeks) {
      const count = await fetchWeekData(w)
      if (count > 0 && preparedCourses.length > 0) break
    }
  }

  if (preparedCourses.length === 0 && skippedWeekdayLessons.length > 0) {
    syncLogs.push(`Note: ${skippedWeekdayLessons.length} cours hors week-end ignorés (${skippedWeekdayLessons.slice(0, 5).join(', ')})`)
  } else if (preparedCourses.length === 0) {
    syncLogs.push(`Note: Aucun cours retourné par Pronote sur les semaines [${weeksToFetch.join(', ')}] ni [1..6].`)
  }

  // Inspecter les cahiers de textes attachés directement aux cours du week-end (lesson.lessonResourceID)
  if (lessonResourcesToInspect.size > 0) {
    let inspectedCount = 0
    for (const [resId, clsName] of Array.from(lessonResourcesToInspect.entries())) {
      if (inspectedCount >= 20) break
      inspectedCount++
      try {
        const hws = await resourceAssignments(session, resId)
        if (Array.isArray(hws) && hws.length > 0) {
          for (const hw of hws) {
            processAssignment(hw, clsName)
          }
        }
      } catch (resHwErr: any) {
        if (isSessionDeadError(resHwErr)) {
          try { await reconnectSession() } catch { }
        }
      }
    }
  }

  function getClassNotificationTarget(
    targetClass: string,
    registeredClasses: Array<{ name: string; roleId?: string; channelId?: string }>
  ) {
    const cleanTarget = (targetClass || '').trim().toLowerCase()
    const found = registeredClasses.find(c => {
      const cName = (c.name || '').trim().toLowerCase()
      return cName === cleanTarget || cleanTarget.includes(cName) || cName.includes(cleanTarget)
    })
    if (found && found.channelId) {
      const channelId = String(found.channelId).trim().replace(/[<#>]/g, '')
      const roleMention = found.roleId ? `<@&${String(found.roleId).trim().replace(/[<@&>]/g, '')}>` : ''
      return { channelId, roleMention, name: found.name }
    }
    return null
  }

  async function sendDiscordNotification({
    channelId,
    roleMention,
    embed,
  }: {
    channelId: string
    roleMention?: string
    embed: any
  }) {
    const token = process.env.DISCORD_BOT_TOKEN
    if (!token || !channelId) return false
    try {
      const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: roleMention ? `${roleMention} Notification Pronote :` : undefined,
          embeds: [embed],
        }),
      })
      return res.ok
    } catch (err) {
      console.error(`[PronoteSync] Erreur lors de l'envoi de l'alerte Discord au salon ${channelId}:`, err)
      return false
    }
  }

  function cleanPronoteHtml(html: string): string {
    if (!html) return ''
    return html
      .replace(/<br\s*[\/]?>/gi, '\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<p[^>]*>/gi, '')
      .replace(/<strong[^>]*>(.*?)<\/strong>/gi, '**$1**')
      .replace(/<b[^>]*>(.*?)<\/b>/gi, '**$1**')
      .replace(/<em[^>]*>(.*?)<\/em>/gi, '*$1*')
      .replace(/<i[^>]*>(.*?)<\/i>/gi, '*$1*')
      .replace(/<u[^>]*>(.*?)<\/u>/gi, '__$1__')
      .replace(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gi, '[$2]($1)')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/<[^>]+>/g, '')
      .trim()
  }

  function extractImagesFromHtml(html: string): string[] {
    if (!html) return []
    const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi
    const urls: string[] = []
    let match
    while ((match = imgRegex.exec(html)) !== null) {
      if (match[1]) urls.push(match[1])
    }
    return urls
  }

  function extractPronoteMedia(item: any): {
    images: Array<{ name: string; url: string }>
    files: Array<{ name: string; url: string }>
  } {
    const allAttachments: any[] = []
    if (Array.isArray(item.attachments)) {
      allAttachments.push(...item.attachments)
    }
    if (item.question?.attachments && Array.isArray(item.question.attachments)) {
      allAttachments.push(...item.question.attachments)
    }
    if (Array.isArray(item.questions)) {
      for (const q of item.questions) {
        if (Array.isArray(q.attachments)) {
          allAttachments.push(...q.attachments)
        }
      }
    }

    const contentHtml = item.content || item.question?.content || ''
    const inlineImages = extractImagesFromHtml(contentHtml)
    for (const src of inlineImages) {
      allAttachments.push({
        name: 'image_annonce.png',
        url: src,
      })
    }

    const seenUrls = new Set<string>()
    const images: Array<{ name: string; url: string }> = []
    const files: Array<{ name: string; url: string }> = []
    const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg']

    for (const att of allAttachments) {
      if (!att || !att.url || seenUrls.has(att.url)) continue
      seenUrls.add(att.url)

      const name = (att.name || '').trim()
      const lowerName = name.toLowerCase()
      const isImage = IMAGE_EXTS.some(ext => lowerName.endsWith(ext)) || att.url.toLowerCase().includes('.jpg') || att.url.toLowerCase().includes('.png')

      if (isImage) {
        images.push({ name: name || 'image.png', url: att.url })
      } else {
        files.push({ name: name || 'Document joint', url: att.url })
      }
    }

    return { images, files }
  }

  function buildPronoteNewsEmbed(
    item: any,
    media: { images: Array<{ name: string; url: string }>; files: Array<{ name: string; url: string }> }
  ) {
    const isSurvey = item.is === 'survey'
    const title = (item.title || (isSurvey ? 'Sondage de l\'établissement' : 'Information de l\'établissement')).trim()
    const author = (item.author || 'Direction / Vie Scolaire').trim()
    const category = (item.category?.name || (isSurvey ? 'Sondage' : 'Information générale')).trim()

    const creationDate = item.creationDate ? new Date(item.creationDate) : new Date()
    const dateFormatted = creationDate.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })

    const descriptionLines: string[] = []

    descriptionLines.push(`👤 **Auteur :** ${author}`)
    descriptionLines.push(`📁 **Catégorie :** ${category}`)
    if (isSurvey && item.isAnonymous !== undefined) {
      descriptionLines.push(`🔒 **Type :** ${item.isAnonymous ? 'Sondage anonyme' : 'Sondage nominatif'}`)
    }
    if (item.endDate) {
      const endFormatted = new Date(item.endDate).toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })
      descriptionLines.push(`⏳ **Date limite :** ${endFormatted}`)
    } else {
      descriptionLines.push(`📅 **Date :** ${dateFormatted}`)
    }
    descriptionLines.push('───────────────────────────────')

    if (!isSurvey) {
      const rawContent = item.content || item.question?.content || ''
      const cleanContent = cleanPronoteHtml(rawContent)
      if (cleanContent) {
        const maxLen = 3000
        descriptionLines.push(cleanContent.length > maxLen ? cleanContent.slice(0, maxLen) + '\n\n*(Texte tronqué...)*' : cleanContent)
      }
    } else {
      if (Array.isArray(item.questions) && item.questions.length > 0) {
        item.questions.forEach((q: any, qIdx: number) => {
          const qTitle = (q.fullTitle || q.title || `Question ${qIdx + 1}`).trim()
          descriptionLines.push(`**❓ Question ${qIdx + 1} : ${qTitle}**`)
          const qContent = cleanPronoteHtml(q.content || '')
          if (qContent && qContent !== qTitle) {
            descriptionLines.push(qContent)
          }
          if (Array.isArray(q.choices) && q.choices.length > 0) {
            descriptionLines.push(`*Choix proposés :*`)
            q.choices.forEach((c: any) => {
              descriptionLines.push(`▫️ ${c.value}`)
            })
          }
          descriptionLines.push('')
        })
        descriptionLines.push(`👉 *Rendez-vous sur votre espace Pronote pour voter !*`)
      }
    }

    if (media.files.length > 0) {
      descriptionLines.push('')
      descriptionLines.push('📎 **Documents joints :**')
      media.files.forEach(f => {
        descriptionLines.push(`• [${f.name}](${f.url})`)
      })
    }

    if (media.images.length > 1) {
      descriptionLines.push('')
      descriptionLines.push('🖼️ **Autres images :**')
      media.images.slice(1).forEach((img, idx) => {
        descriptionLines.push(`• [Image ${idx + 2} : ${img.name}](${img.url})`)
      })
    }

    const embed: any = {
      title: isSurvey ? `📊 SONDAGE PRONOTE : ${title.toUpperCase()}` : `📢 INFORMATION PRONOTE : ${title.toUpperCase()}`,
      description: descriptionLines.join('\n'),
      color: isSurvey ? 0xFEE75C : 0x5865F2,
      footer: {
        text: isSurvey ? 'LunaVerse ENT — Sondage Pronote' : 'LunaVerse ENT — Actualités Pronote',
      },
      timestamp: creationDate.toISOString(),
    }

    return embed
  }

  async function sendDiscordNewsNotification({
    channelId,
    roleMention,
    embed,
    primaryImage,
  }: {
    channelId: string
    roleMention?: string
    embed: any
    primaryImage?: { name: string; url: string }
  }) {
    const token = process.env.DISCORD_BOT_TOKEN
    if (!token || !channelId) return false

    // Tenter de télécharger l'image et l'envoyer comme pièce jointe directe dans Discord
    if (primaryImage?.url) {
      try {
        const imgRes = await fetch(primaryImage.url, {
          headers: {
            'User-Agent': "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 PRONOTE Mobile APP Version/2.0.11",
          },
        })

        if (imgRes.ok) {
          const ab = await imgRes.arrayBuffer()
          const buf = Buffer.from(ab)
          if (buf.length > 0 && buf.length < 8 * 1024 * 1024) {
            const safeName = primaryImage.name.replace(/[^a-zA-Z0-9._-]/g, '_') || 'image.png'
            const finalEmbed = {
              ...embed,
              image: { url: `attachment://${safeName}` },
            }

            const formData = new FormData()
            formData.append(
              'payload_json',
              JSON.stringify({
                content: roleMention || undefined,
                embeds: [finalEmbed],
              })
            )
            const blob = new Blob([buf], { type: imgRes.headers.get('content-type') || 'image/png' })
            formData.append('files[0]', blob, safeName)

            const postRes = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
              method: 'POST',
              headers: {
                Authorization: `Bot ${token}`,
              },
              body: formData,
            })

            if (postRes.ok) return true
          }
        }
      } catch (fetchErr) {
        console.warn('[PronoteSync] Impossible de joindre l\'image en direct, fallback embed URL:', fetchErr)
      }

      embed.image = { url: primaryImage.url }
    }

    // Envoi standard en JSON
    try {
      const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: roleMention || undefined,
          embeds: [embed],
        }),
      })
      return res.ok
    } catch (err) {
      console.error(`[PronoteSync] Erreur lors de l'envoi de l'annonce Pronote au salon ${channelId}:`, err)
      return false
    }
  }

  // Appliquer les changements et déclencher les alertes Discord via l'API de synchronisation interne
  let results = { updatedCourses: 0, alertsSent: 0, updatedHomeworks: 0, newsSent: 0 }

  // 1. Insertion / Upsert des cours
  for (const item of preparedCourses) {
    let existing: any = null
    if (item.pronote_id) {
      const { data } = await admin
        .from('timetable_courses')
        .select('*')
        .eq('pronote_id', item.pronote_id)
        .limit(1)
      existing = data?.[0] || null
    }
    if (!existing) {
      const { data } = await admin
        .from('timetable_courses')
        .select('*')
        .eq('target_class', item.target_class)
        .eq('day_of_week', item.day_of_week)
        .eq('start_time', item.start_time)
        .limit(1)
      existing = data?.[0] || null
    }

    if (existing) {
      const hasStatusChanged = existing.status !== item.status
      const hasRoomChanged = existing.room !== item.room
      const hasTeacherChanged = existing.teacher_name !== item.teacher_name
      const hasChanged = hasStatusChanged || hasRoomChanged || hasTeacherChanged

      const { error: updErr } = await admin
        .from('timetable_courses')
        .update({
          subject: item.subject,
          teacher_name: item.teacher_name,
          room: item.room,
          end_time: item.end_time,
          color: item.color,
          status: item.status,
          status_note: item.status_note,
          pronote_id: item.pronote_id,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)

      if (updErr) {
        await admin
          .from('timetable_courses')
          .update({
            subject: item.subject,
            teacher_name: item.teacher_name,
            room: item.room,
            end_time: item.end_time,
            color: item.color,
            status: item.status,
            status_note: item.status_note,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existing.id)
      }
      results.updatedCourses++

      // Si un changement est survenu sur Pronote, alerter immédiatement le salon Discord de la classe
      if (hasChanged) {
        const target = getClassNotificationTarget(item.target_class, registeredClasses)
        if (target) {
          const dayName = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'][item.day_of_week] || 'Jour'
          const startStr = item.start_time.slice(0, 5)
          const endStr = item.end_time.slice(0, 5)

          let embedTitle = `⚠️ MODIFICATION PRONOTE : ${item.subject.toUpperCase()}`
          let embedDesc = `**Changement détecté sur Pronote pour la classe ${target.name} !**\n\n` +
            `**Cours :** ${item.subject}\n` +
            `**Horaire :** ${dayName} (${startStr} - ${endStr})\n` +
            `**Salle :** **${item.room}**` + (hasRoomChanged ? ` *(auparavant: ${existing.room})*` : '') + `\n` +
            `**Professeur :** ${item.teacher_name || 'Non spécifié'}` + (hasTeacherChanged ? ` *(auparavant: ${existing.teacher_name})*` : '') + `\n` +
            (item.status_note ? `*${item.status_note}*` : '')
          let embedColor = 0xFEE75C // Yellow

          if (item.status === 'annule' || item.status === 'prof_absent') {
            embedTitle = `🚫 ALERTE PRONOTE : COURS ANNULÉ (${item.subject.toUpperCase()})`
            embedDesc = `⚠️ **Le cours est annulé sur Pronote pour la classe ${target.name} !**\n\n` +
              `**Cours :** ${item.subject}\n` +
              `**Horaire :** ${dayName} (${startStr} - ${endStr})\n` +
              `**Motif :** ${item.status_note || (item.status === 'prof_absent' ? 'Professeur absent' : 'Cours annulé')}\n` +
              `**Professeur :** ${item.teacher_name || 'Non spécifié'}`
            embedColor = 0xED4245 // Red
          } else if (hasStatusChanged && item.status === 'normal') {
            embedTitle = `✅ COURS MAINTENU : ${item.subject.toUpperCase()}`
            embedDesc = `Le cours de **${item.subject}** (${dayName} ${startStr} - ${endStr}) pour la classe ${target.name} est de nouveau programmé normalement en salle **${item.room}**.`
            embedColor = 0x57F287 // Green
          }

          const embed = {
            title: embedTitle,
            description: embedDesc,
            color: embedColor,
            footer: { text: 'LunaVerse ENT — Synchronisation Pronote' },
            timestamp: new Date().toISOString(),
          }

          const sent = await sendDiscordNotification({
            channelId: target.channelId,
            roleMention: target.roleMention,
            embed,
          })
          if (sent) results.alertsSent++
        }
      }
    } else {
      const { error: insErr } = await admin.from('timetable_courses').insert([
        {
          target_class: item.target_class,
          subject: item.subject,
          teacher_name: item.teacher_name,
          room: item.room,
          day_of_week: item.day_of_week,
          start_time: item.start_time,
          end_time: item.end_time,
          color: item.color,
          status: item.status,
          status_note: item.status_note,
          pronote_id: item.pronote_id,
        },
      ])
      if (insErr) {
        await admin.from('timetable_courses').insert([
          {
            target_class: item.target_class,
            subject: item.subject,
            teacher_name: item.teacher_name,
            room: item.room,
            day_of_week: item.day_of_week,
            start_time: item.start_time,
            end_time: item.end_time,
            color: item.color,
            status: item.status,
            status_note: item.status_note,
          },
        ])
      }
      results.updatedCourses++

      // Si le cours nouvellement importé est déjà annulé ou modifié
      if (item.status === 'annule' || item.status === 'prof_absent' || item.status === 'modifie' || item.status === 'deplace') {
        const target = getClassNotificationTarget(item.target_class, registeredClasses)
        if (target) {
          const dayName = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'][item.day_of_week] || 'Jour'
          const startStr = item.start_time.slice(0, 5)
          const endStr = item.end_time.slice(0, 5)
          const isCancel = item.status === 'annule' || item.status === 'prof_absent'

          const embed = {
            title: isCancel
              ? `🚫 ALERTE PRONOTE : COURS ANNULÉ (${item.subject.toUpperCase()})`
              : `⚠️ MODIFICATION PRONOTE : ${item.subject.toUpperCase()}`,
            description: `**Nouveau cours détecté sur Pronote pour la classe ${target.name} :**\n\n` +
              `**Cours :** ${item.subject}\n` +
              `**Horaire :** ${dayName} (${startStr} - ${endStr})\n` +
              `**Salle :** **${item.room}**\n` +
              `**Professeur :** ${item.teacher_name || 'Non spécifié'}\n` +
              `**Statut :** ${item.status_note || (isCancel ? 'Annulé' : item.status)}`,
            color: isCancel ? 0xED4245 : 0xFEE75C,
            footer: { text: 'LunaVerse ENT — Synchronisation Pronote' },
            timestamp: new Date().toISOString(),
          }

          const sent = await sendDiscordNotification({
            channelId: target.channelId,
            roleMention: target.roleMention,
            embed,
          })
          if (sent) results.alertsSent++
        }
      }
    }
  }

  // 2. Insertion / Upsert des devoirs
  for (const hw of preparedHomeworks) {
    let existingHw: any = null
    if (hw.pronote_id) {
      const { data } = await admin
        .from('homeworks')
        .select('id')
        .eq('pronote_id', hw.pronote_id)
        .limit(1)
      existingHw = data?.[0] || null
    }
    if (!existingHw) {
      const { data } = await admin
        .from('homeworks')
        .select('id')
        .eq('target_class', hw.target_class)
        .eq('subject', hw.subject)
        .eq('due_date', hw.due_date)
        .eq('title', hw.title)
        .limit(1)
      existingHw = data?.[0] || null
    }

    if (existingHw) {
      const { error: updHwErr } = await admin
        .from('homeworks')
        .update({
          subject: hw.subject,
          title: hw.title,
          description: hw.description,
          due_date: hw.due_date,
          target_class: hw.target_class,
          pronote_id: hw.pronote_id,
        })
        .eq('id', existingHw.id)

      if (updHwErr) {
        await admin
          .from('homeworks')
          .update({
            subject: hw.subject,
            title: hw.title,
            description: hw.description,
            due_date: hw.due_date,
            target_class: hw.target_class,
          })
          .eq('id', existingHw.id)
      }
      results.updatedHomeworks++
    } else {
      const { error: insHwErr } = await admin.from('homeworks').insert([
        {
          target_class: hw.target_class,
          subject: hw.subject,
          title: hw.title,
          description: hw.description,
          due_date: hw.due_date,
          pronote_id: hw.pronote_id,
        },
      ])
      if (insHwErr) {
        await admin.from('homeworks').insert([
          {
            target_class: hw.target_class,
            subject: hw.subject,
            title: hw.title,
            description: hw.description,
            due_date: hw.due_date,
          },
        ])
      }
      results.updatedHomeworks++

      // Alerte Discord pour le nouveau devoir !
      const target = getClassNotificationTarget(hw.target_class, registeredClasses)
      if (target) {
        const formattedDate = new Date(hw.due_date).toLocaleDateString('fr-FR', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })

        const embed = {
          title: `📝 NOUVEAU DEVOIR : ${hw.subject.toUpperCase()}`,
          description: `**Un travail à faire a été publié sur Pronote pour la classe ${target.name} !**\n\n` +
            `**Matière :** ${hw.subject}\n` +
            `**Titre :** ${hw.title}\n` +
            (hw.description && hw.description !== hw.title ? `**Consigne :**\n${hw.description.slice(0, 400)}\n\n` : '') +
            `📅 **À rendre pour :** ${formattedDate}`,
          color: 0x5865F2,
          footer: { text: 'LunaVerse ENT — Cahier de Textes Pronote' },
          timestamp: new Date().toISOString(),
        }

        const sent = await sendDiscordNotification({
          channelId: target.channelId,
          roleMention: target.roleMention,
          embed,
        })
        if (sent) results.alertsSent++
      }
    }
  }

  // Sauvegarder un miroir dans server_settings pour garantir l'affichage même si les tables SQL ont un souci de migration
  if (preparedCourses.length > 0) {
    try {
      const mirroredCourses = preparedCourses.map((c, idx) => ({
        id: c.pronote_id || `pronote-course-${idx}-${c.day_of_week}-${c.start_time}`,
        ...c,
      }))
      await admin.from('server_settings').upsert({
        key: 'pronote_synced_courses',
        value: mirroredCourses,
        updated_at: new Date().toISOString(),
      })
    } catch { }
  }

  if (preparedHomeworks.length > 0) {
    try {
      const mirroredHomeworks = preparedHomeworks.map((h, idx) => ({
        id: h.pronote_id || `pronote-hw-${idx}-${h.due_date}`,
        ...h,
      }))
      await admin.from('server_settings').upsert({
        key: 'pronote_synced_homeworks',
        value: mirroredHomeworks,
        updated_at: new Date().toISOString(),
      })
    } catch { }
  }

  // 3. Récupération et synchronisation des Informations / Annonces / Sondages Pronote
  let pronoteNewsItems: any[] = []
  try {
    const newsData = await news(session)
    if (newsData && Array.isArray(newsData.items)) {
      pronoteNewsItems = newsData.items
      if (pronoteNewsItems.length > 0) {
        syncLogs.push(`Actualités: ${pronoteNewsItems.length} annonces/sondages reçus de Pronote`)
      }
    }
  } catch (newsErr: any) {
    const errMsg = `Erreur actualités: ${newsErr?.message || newsErr}`
    if (!newsErr?.message?.includes("droits sont insuffisants")) {
      syncErrors.push(errMsg)
      console.warn('[PronoteSync]', errMsg)
    } else {
      console.log('[PronoteSync] Module Actualités non accessible avec ce compte Vie Scolaire (droits restreints sur Pronote).')
    }
  }

  if (pronoteNewsItems.length > 0) {
    const { data: announcedNewsSetting } = await admin
      .from('server_settings')
      .select('value')
      .eq('key', 'pronote_announced_news')
      .maybeSingle()

    const isFirstNewsSync = !announcedNewsSetting || !announcedNewsSetting.value
    const announcedIds = new Set<string>(
      Array.isArray(announcedNewsSetting?.value) ? announcedNewsSetting.value : []
    )

    const { data: channelSettings } = await admin
      .from('server_settings')
      .select('key, value')
      .in('key', ['salon_annonces_generales', 'salon_annonces'])

    const channelMap = (channelSettings || []).reduce((acc: any, curr: any) => ({ ...acc, [curr.key]: curr.value }), {})
    const generalAnnoncesChannel = String(
      channelMap.salon_annonces_generales ||
      channelMap.salon_annonces ||
      process.env.DISCORD_ANNONCES_CHANNEL_ID ||
      '1504976034750271678'
    ).replace(/[<#>]/g, '').trim()

    // Trier les annonces par date de création croissante (plus ancienne à plus récente)
    const sortedNews = [...pronoteNewsItems].sort((a, b) => {
      const dateA = a.creationDate ? new Date(a.creationDate).getTime() : 0
      const dateB = b.creationDate ? new Date(b.creationDate).getTime() : 0
      return dateA - dateB
    })

    for (const item of sortedNews) {
      if (!item || !item.id) continue
      const itemId = String(item.id)

      if (announcedIds.has(itemId)) {
        continue
      }

      const itemCreationTime = item.creationDate ? new Date(item.creationDate).getTime() : 0

      // Si c'est la toute première synchronisation, ne publier que les annonces actuellement actives ou récentes (< 7 jours)
      const isActive = item.endDate ? new Date(item.endDate).getTime() >= Date.now() : false
      const isRecent = itemCreationTime > 0 && itemCreationTime >= (Date.now() - 7 * 24 * 60 * 60 * 1000)
      if (isFirstNewsSync && !isActive && !isRecent) {
        announcedIds.add(itemId)
        continue
      }

      const media = extractPronoteMedia(item)
      const embed = buildPronoteNewsEmbed(item, media)
      const primaryImage = media.images[0]

      // Détecter si l'annonce cible une classe spécifique
      const itemTitle = (item.title || '').toLowerCase()
      const itemCat = (item.category?.name || '').toLowerCase()
      const targetClassMatch = registeredClasses.find(c => {
        const cLow = c.name.toLowerCase().replace(/[^a-z0-9]/g, '')
        return itemTitle.includes(cLow) || itemCat.includes(cLow)
      })

      // 1. Envoyer sur le salon d'annonces générales
      if (generalAnnoncesChannel) {
        const sent = await sendDiscordNewsNotification({
          channelId: generalAnnoncesChannel,
          embed,
          primaryImage,
        })
        if (sent) results.alertsSent++
      }

      // 2. Si une classe spécifique est ciblée et a son propre salon, envoyer également dans le salon de la classe
      if (targetClassMatch && targetClassMatch.channelId) {
        const classChannel = String(targetClassMatch.channelId).replace(/[<#>]/g, '').trim()
        if (classChannel && classChannel !== generalAnnoncesChannel) {
          const classRoleMention = targetClassMatch.roleId ? `<@&${String(targetClassMatch.roleId).replace(/[<@&>]/g, '')}>` : ''
          await sendDiscordNewsNotification({
            channelId: classChannel,
            roleMention: classRoleMention,
            embed,
            primaryImage,
          })
        }
      }

      announcedIds.add(itemId)
      results.newsSent++
    }

    // Sauvegarder les annonces traitées dans server_settings
    await admin.from('server_settings').upsert({
      key: 'pronote_announced_news',
      value: Array.from(announcedIds),
      updated_at: new Date().toISOString(),
    })
  }

  // Mettre à jour la date de dernière synchronisation et le jeton renouvelé
  const nowIso = new Date().toISOString()
  await admin
    .from('server_settings')
    .update({
      value: {
        ...creds,
        token: effectiveToken,
        deviceUUID: effectiveDeviceUUID,
        navigatorIdentifier: effectiveNavigatorIdentifier,
        pin_verified: (session as any).doubleAuthResolved ? true : (creds as any).pin_verified,
        last_synced_at: nowIso,
        last_error: syncErrors.length > 0 && results.updatedCourses === 0 ? syncErrors[0] : null,
        last_error_at: syncErrors.length > 0 && results.updatedCourses === 0 ? nowIso : null,
        last_sync_logs: syncLogs,
        last_sync_errors: syncErrors,
      },
      updated_at: nowIso,
    })
    .eq('key', 'pronote_credentials')

  return {
    success: true,
    coursesCount: results.updatedCourses,
    homeworksCount: results.updatedHomeworks,
    alertsSent: results.alertsSent,
    newsSent: results.newsSent,
    syncedAt: nowIso,
    syncLogs,
    syncErrors,
  }
}
