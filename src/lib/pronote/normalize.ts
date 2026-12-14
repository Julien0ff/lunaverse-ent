import { createHash } from 'node:crypto'
import { dayOf } from './time'

export type CourseStatus = 'normal' | 'modifie' | 'deplace' | 'annule' | 'prof_absent'

export interface CourseData {
  target_class: string
  course_date: string
  day_of_week: number
  start_time: string
  end_time: string
  subject: string
  teacher_name: string | null
  room: string | null
  color: string
  status: CourseStatus
  status_note: string | null
  group_names: string[]
  sync_key: string
}

export interface HomeworkData {
  target_class: string
  subject: string
  title: string
  description: string
  due_date: string
  group_names: string[]
  sync_key: string
}

/** What the library gives us, reduced to the fields we use. */
export interface RawLesson {
  is?: string
  startDate: Date
  endDate: Date
  subject?: { name?: string } | null
  teacherNames?: string[]
  classrooms?: string[]
  groupNames?: string[]
  canceled?: boolean
  status?: string
  backgroundColor?: string
}
export interface RawAssignment {
  subject?: { name?: string } | null
  description?: string
  deadline: Date
}

const pad = (n: number) => String(n).padStart(2, '0')
// The library builds its dates from Pronote's wall clock, so the local getters
// give the school's time back whatever the server's zone.
const dateOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const timeOf = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}:00`
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()

/** « [DROITS-3G] » → « DROITS-3G » */
export const groupName = (raw: string) => raw.replace(/^\s*\[|\]\s*$/g, '').trim()

export function courseStatus(canceled: boolean | undefined, label: string | undefined): CourseStatus {
  const s = plain(label || '')
  if (s.includes('absent')) return 'prof_absent'
  if (canceled || s.includes('annul')) return 'annule'
  if (s.includes('deplace')) return 'deplace'
  if (/modifi|chang|remplac/.test(s)) return 'modifie'
  return 'normal'
}
export const isCancelled = (s: string) => s === 'annule' || s === 'prof_absent'

/**
 * Courses of one account. The key never uses Pronote's own ids: they change at
 * each login.
 */
export function normalizeCourses(lessons: RawLesson[], targetClass: string): CourseData[] {
  const byKey = new Map<string, CourseData>()
  for (const l of lessons) {
    if (l.is && l.is !== 'lesson') continue
    const date = dateOf(l.startDate), start = timeOf(l.startDate)
    const subject = (l.subject?.name || 'Cours').trim()
    const groups = Array.from(new Set((l.groupNames || []).map(groupName).filter(g => g && plain(g) !== plain(targetClass)))).sort()
    const course: CourseData = {
      target_class: targetClass,
      course_date: date,
      day_of_week: dayOf(date),
      start_time: start,
      end_time: timeOf(l.endDate),
      subject,
      teacher_name: l.teacherNames?.filter(Boolean).join(', ') || null,
      room: l.classrooms?.filter(Boolean).join(', ') || null,
      color: l.backgroundColor || '#5865F2',
      status: courseStatus(l.canceled, l.status),
      status_note: l.status?.trim() || null,
      group_names: groups,
      sync_key: ['c', plain(targetClass), date, start, plain(subject), groups.map(plain).join('+')].join('|'),
    }
    const seen = byKey.get(course.sync_key)
    if (!seen || (isCancelled(seen.status) && !isCancelled(course.status))) byKey.set(course.sync_key, course)
  }
  return Array.from(byKey.values())
}

export function cleanPronoteHtml(html: string): string {
  if (!html) return ''
  return html
    .replace(/<br\s*[\/]?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<strong[^>]*>(.*?)<\/strong>/gi, '**$1**')
    .replace(/<b>(.*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>(.*?)<\/em>/gi, '*$1*')
    .replace(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gi, '[$2]($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Homework is shown as plain text on the site, so Discord's markup is dropped. */
const plainText = (html: string) => cleanPronoteHtml(html.replace(/<\/?(strong|b|em)(\s[^>]*)?>/gi, ''))

export function normalizeHomeworks(assignments: RawAssignment[], targetClass: string, courses: Pick<CourseData, 'subject' | 'group_names'>[]): HomeworkData[] {
  const byKey = new Map<string, HomeworkData>()
  for (const a of assignments) {
    const subject = (a.subject?.name || 'Devoirs').trim()
    const description = plainText(a.description || '')
    const due = dateOf(a.deadline)
    const [firstLine = `Travail à faire en ${subject}`, ...rest] = description.split('\n').map(l => l.trim()).filter(Boolean)
    const key = ['h', plain(targetClass), plain(subject), due, createHash('sha256').update(plain(description)).digest('hex').slice(0, 16)].join('|')
    byKey.set(key, {
      target_class: targetClass,
      subject,
      title: firstLine.length > 80 ? `${firstLine.slice(0, 79)}…` : firstLine,
      // The title is not repeated, unless it had to be cut.
      description: firstLine.length > 80 ? description : rest.join('\n'),
      due_date: due,
      group_names: groupsOfSubject(subject, courses),
      sync_key: key,
    })
  }
  return Array.from(byKey.values())
}

/**
 * Pronote does not give the group of a homework. When every course of the
 * subject belongs to the same group, the homework does too; else it is the
 * whole class's.
 */
export function groupsOfSubject(subject: string, courses: Pick<CourseData, 'subject' | 'group_names'>[]): string[] {
  const own = courses.filter(c => plain(c.subject) === plain(subject))
  const first = own[0]?.group_names ?? []
  return first.length && own.every(c => c.group_names.join('+') === first.join('+')) ? first : []
}
