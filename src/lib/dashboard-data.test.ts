import { describe, expect, it } from 'vitest'
import { forStudentClass, greeting, homeworkSubtitle, nextLesson, pickMenu, upcomingHomework, type Course } from './dashboard-data'

// 2026-12-05 is a Saturday (day_of_week 6), 2026-12-07 a Monday (1).
const at = (iso: string) => new Date(iso)
const course = (day: number, start: string, end: string, subject = 'Maths'): Course => ({
  subject, teacher_name: 'M. X', room: 'B12', day_of_week: day, start_time: start, end_time: end,
})

describe('greeting', () => {
  it('says Bonjour before 18:00', () => expect(greeting(at('2026-12-05T17:59:00'))).toBe('Bonjour'))
  it('says Bonsoir from 18:00', () => expect(greeting(at('2026-12-05T18:00:00'))).toBe('Bonsoir'))
})

describe('nextLesson', () => {
  it('is null without courses', () => expect(nextLesson([], at('2026-12-05T13:00:00'))).toBeNull())
  it('returns a course later today', () => {
    const c = course(6, '14:00:00', '15:00:00')
    expect(nextLesson([c], at('2026-12-05T13:00:00'))).toBe(c)
  })
  it('returns the ongoing course', () => {
    const c = course(6, '12:30:00', '13:30:00')
    expect(nextLesson([c], at('2026-12-05T13:00:00'))).toBe(c)
  })
  it('skips finished courses and looks ahead to the next school day', () => {
    const sat = course(6, '14:00:00', '15:00:00')
    const mon = course(1, '08:00:00', '09:00:00', 'Français')
    expect(nextLesson([mon, sat], at('2026-12-05T16:00:00'))).toBe(mon)
  })
  it('picks the earliest course of that day', () => {
    const late = course(1, '10:00:00', '11:00:00')
    const early = course(1, '08:00:00', '09:00:00')
    expect(nextLesson([late, early], at('2026-12-05T16:00:00'))).toBe(early)
  })
})

describe('nextLesson with dated courses', () => {
  const dated = (course_date: string, over: Partial<Course> = {}): Course => ({ ...course(6, '14:00:00', '15:00:00'), course_date, ...over })
  it('does not take another weekend’s course for today’s', () =>
    expect(nextLesson([dated('2026-12-19')], at('2026-12-05T13:00:00'))).toBeNull())
  it('finds the course of the coming weekend', () => {
    const c = dated('2026-12-12')
    expect(nextLesson([dated('2026-12-05'), c], at('2026-12-07T13:00:00'))).toBe(c)
  })
  it('skips a cancelled course', () =>
    expect(nextLesson([dated('2026-12-05', { status: 'annule' })], at('2026-12-05T13:00:00'))).toBeNull())
})

describe('upcomingHomework', () => {
  const now = at('2026-12-05T13:00:00')
  it('skips completed and past items, sorts by date and caps at 2', () => {
    const list = [
      { subject: 'A', due_date: '2026-12-09' },
      { subject: 'B', due_date: '2026-12-04' },
      { subject: 'C', due_date: '2026-12-05' },
      { subject: 'D', due_date: '2026-12-06', completed: true },
      { subject: 'E', due_date: '2026-12-07' },
    ]
    expect(upcomingHomework(list, now).map(h => h.subject)).toEqual(['C', 'E'])
  })
  it('handles an empty list', () => expect(upcomingHomework([], now)).toEqual([]))
})

describe('pickMenu', () => {
  it('is null without a menu', () => expect(pickMenu({ active: null, menus: [] })).toBeNull())
  it('is null on a failed response', () => expect(pickMenu(null)).toBeNull())
  it('maps the active menu to labelled items', () => {
    const r = pickMenu({ active: { starter: 'Carottes râpées', main: 'Lasagnes\nSalade', dessert: 'Yaourt' }, menus: [] })
    expect(r?.items).toEqual([
      { kind: 'Entrée', label: 'Carottes râpées' },
      { kind: 'Plat', label: 'Lasagnes, Salade' },
      { kind: 'Dessert', label: 'Yaourt' },
    ])
  })
  it("falls back to today's menu outside serving hours", () => {
    const r = pickMenu({ active: null, menus: [{ menu_date: '2026-12-05', main: 'Pâtes' }, { menu_date: '2026-12-06', main: 'Riz' }] }, at('2026-12-05T09:00:00'))
    expect(r?.items).toEqual([{ kind: 'Plat', label: 'Pâtes' }])
  })
})

describe('homeworkSubtitle', () => {
  it('has a zero form', () => expect(homeworkSubtitle(0)).toBe('Aucun devoir à venir'))
  it('has a singular', () => expect(homeworkSubtitle(1)).toBe('1 devoir à venir'))
  it('has a plural', () => expect(homeworkSubtitle(2)).toBe('2 devoirs à venir'))
})

describe('forStudentClass', () => {
  const items = [
    { target_class: '3eA', subject: 'Maths' },
    { target_class: '4B', subject: 'Anglais' },
    { target_class: 'all', subject: 'Sport' },
  ]
  it("keeps only the student's class and whole-school items", () => {
    expect(forStudentClass(items, '3GA').map(i => i.subject)).toEqual(['Maths', 'Sport'])
  })
  it('keeps everything when there is no student class (staff)', () => {
    expect(forStudentClass(items, null)).toHaveLength(3)
  })
})
