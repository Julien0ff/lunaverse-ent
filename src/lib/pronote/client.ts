import { randomUUID } from 'node:crypto'
import { get } from 'node:https'
import { assignmentsFromWeek, createSessionHandle, loginCredentials, news, timetableFromWeek, translateToWeekNumber } from '../pawnote/index.js'
import type { RawAssignment, RawLesson } from './normalize'
import { addDays, mondayOf } from './time'

/** The only file that knows the Pronote library. */
export interface PronoteReading {
  accountName: string
  accountClass: string | null
  /** Dates covered by this reading, both included; null outside the school year. */
  window: { from: string; to: string } | null
  lessons: RawLesson[]
  assignments: RawAssignment[]
  news: any[]
}

/** `refused`: trying again without a human makes things worse. */
export class PronoteReadError extends Error {
  constructor(message: string, readonly refused: boolean, readonly suspendedIp = false) { super(message); this.name = 'PronoteReadError' }
}

const STUDENT = 6
const WEEKS = 3
const TIMEOUT_MS = 120_000
const url = () => process.env.PRONOTE_URL || 'https://pronote.lunaverse.fr'

const REFUSALS: Record<string, string> = {
  BadCredentialsError: 'Pronote refuse l’identifiant ou le mot de passe.',
  AuthenticateError: 'Pronote refuse la connexion de ce compte.',
  AccessDeniedError: 'Ce compte n’a pas accès à l’espace élève de Pronote.',
  AccountDisabledError: 'Ce compte est désactivé dans Pronote.',
  SuspendedIPError: 'Pronote a suspendu l’adresse IP du bot. Débloque-la dans Pronote, puis clique sur « Réessayer ».',
  SecurityError: 'Pronote demande de changer le mot de passe ou un code de sécurité. Connecte-toi une fois à ce compte dans un navigateur.',
}
const PASSING = ['BusyPageError', 'RateLimitedError', 'SessionExpiredError', 'ServerSideError', 'PageUnavailableError', 'AbortError', 'TimeoutError']

/** During login, an error we do not know is taken for a refusal: we stop rather than insist. */
export function explain(err: any, loggedIn: boolean): PronoteReadError {
  const name = String(err?.name || '')
  if (REFUSALS[name]) return new PronoteReadError(REFUSALS[name], true, name === 'SuspendedIPError')
  const passing = loggedIn || PASSING.includes(name) || /fetch failed|network|ECONN|ENOTFOUND|ETIMEDOUT/i.test(`${err?.message} ${err?.cause?.code}`)
  return new PronoteReadError(`${passing ? 'Pronote ne répond pas correctement' : 'Connexion à Pronote impossible'} : ${err?.message || err}`, !passing)
}

export async function readPronote(login: string, password: string, today: string): Promise<PronoteReading> {
  let timer: NodeJS.Timeout | undefined
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new PronoteReadError('Pronote met trop de temps à répondre.', false)), TIMEOUT_MS)
  })
  try { return await Promise.race([read(login, password, today), tooLong]) } finally { clearTimeout(timer) }
}

async function read(username: string, password: string, today: string): Promise<PronoteReading> {
  let loggedIn = false
  try {
    const session: any = createSessionHandle()
    await loginCredentials(session, { url: url(), kind: STUDENT, username, password, deviceUUID: randomUUID() })
    loggedIn = true

    // Not `nextBusinessDay`: on a Saturday it may already be in the next week.
    const at = (date: string) => new Date(`${date}T12:00:00`)
    const current = translateToWeekNumber(at(today), session.instance.firstMonday)
    const last = translateToWeekNumber(session.instance.lastDate, session.instance.firstMonday)
    const weeks = Array.from({ length: WEEKS }, (_, i) => current + i).filter(w => w >= 1 && w <= last)

    const lessons: RawLesson[] = [], assignments: RawAssignment[] = []
    for (const week of weeks) {
      lessons.push(...((await timetableFromWeek(session, week)).classes as unknown as RawLesson[]))
      assignments.push(...((await assignmentsFromWeek(session, week)) as unknown as RawAssignment[]))
    }

    // News are a bonus: they must not cost us the timetable.
    const items = await news(session).then((n: any) => n?.items || [], (err: any) => { console.warn('[Pronote] Annonces illisibles :', err?.message); return [] })

    const monday = mondayOf(today)
    return {
      accountName: session.user?.name || username,
      accountClass: session.user?.resources?.[0]?.className || null,
      window: weeks.length ? { from: addDays(monday, (weeks[0] - current) * 7), to: addDays(monday, (weeks[weeks.length - 1] - current) * 7 + 6) } : null,
      lessons, assignments, news: items,
    }
  } catch (err) {
    throw err instanceof PronoteReadError ? err : explain(err, loggedIn)
  }
}

/** This machine's public addresses: Pronote suspends one of them, and the admin has to know which. */
export async function publicIps(): Promise<string[]> {
  const ask = (family: 4 | 6) => new Promise<string | null>(resolve => {
    const req = get({ host: 'www.cloudflare.com', path: '/cdn-cgi/trace', family, timeout: 5000 }, res => {
      let body = ''
      res.on('data', d => { body += d }).on('end', () => resolve(/^ip=(.+)$/m.exec(body)?.[1].trim() ?? null)).on('error', () => resolve(null))
    })
    req.on('timeout', () => req.destroy()).on('error', () => resolve(null))
  })
  return (await Promise.all([ask(4), ask(6)])).filter((ip): ip is string => !!ip)
}
