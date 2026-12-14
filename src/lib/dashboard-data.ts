import { areClassesMatching } from './classes'

export type Course = {
  subject: string
  teacher_name?: string | null
  room?: string | null
  /** 0 = Sunday … 6 = Saturday */
  day_of_week: number
  /** YYYY-MM-DD; absent for a course held every week */
  course_date?: string | null
  status?: string
  start_time: string
  end_time: string
}

export type Homework = { subject: string; title?: string | null; due_date: string; completed?: boolean }

export type MenuItem = { label: string; kind: 'Entrée' | 'Plat' | 'Dessert' }

type MenuRow = { menu_date?: string; starter?: string | null; main?: string | null; side?: string | null; dessert?: string | null }

/** Local calendar date as YYYY-MM-DD. */
export function localDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

export function greeting(now: Date): 'Bonjour' | 'Bonsoir' {
  return now.getHours() >= 18 ? 'Bonsoir' : 'Bonjour'
}

/** Whether a course takes place on that day. */
export const isOn = (c: Pick<Course, 'course_date' | 'day_of_week'>, date: string, day: number) =>
  c.course_date ? c.course_date === date : c.day_of_week === day

/** The course under way or next today, else the first of the next day that has any (within 7 days). Skips cancelled ones. */
export function nextLesson(courses: Course[], now: Date): Course | null {
  const byStart = courses.filter(c => c.status !== 'annule' && c.status !== 'prof_absent').sort((a, b) => a.start_time.localeCompare(b.start_time))
  const time = hhmm(now)
  for (let offset = 0; offset <= 7; offset++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
    const found = byStart.find(c => isOn(c, localDate(d), d.getDay()) && (offset > 0 || c.end_time.slice(0, 5) > time))
    if (found) return found
  }
  return null
}

export function upcomingHomework<T extends Homework>(list: T[], now: Date, max = 2): T[] {
  const today = localDate(now)
  return list
    .filter(h => !h.completed && h.due_date.slice(0, 10) >= today)
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, max)
}

const oneLine = (s: string) => s.split('\n').map(l => l.trim()).filter(Boolean).join(', ')

/** The menu being served, else today's menu; null when there is none. */
export function pickMenu(
  resp: { active?: MenuRow | null; menus?: MenuRow[] } | null | undefined,
  now: Date = new Date(),
): { items: MenuItem[] } | null {
  const today = localDate(now)
  const menu = resp?.active ?? resp?.menus?.find(m => m.menu_date === today) ?? null
  if (!menu) return null
  const items: MenuItem[] = []
  if (menu.starter?.trim()) items.push({ kind: 'Entrée', label: oneLine(menu.starter) })
  const plat = [menu.main, menu.side].filter((s): s is string => !!s?.trim()).map(oneLine).join(', ')
  if (plat) items.push({ kind: 'Plat', label: plat })
  if (menu.dessert?.trim()) items.push({ kind: 'Dessert', label: oneLine(menu.dessert) })
  return items.length ? { items } : null
}

export function homeworkSubtitle(count: number): string {
  if (count <= 0) return 'Aucun devoir à venir'
  return `${count} devoir${count > 1 ? 's' : ''} à venir`
}

/** Items for the student's own class (plus whole-school ones); staff (no class) see everything. */
export function forStudentClass<T>(items: (T & { target_class?: string | null })[], studentClass: string | null | undefined): T[] {
  if (!studentClass) return items
  return items.filter(i => !i.target_class || areClassesMatching(i.target_class, studentClass))
}
