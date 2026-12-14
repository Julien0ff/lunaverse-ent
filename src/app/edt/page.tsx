'use client'

import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '@/context/AuthContext'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { Spinner } from '@/components/ui/Spinner'
import { PronoteAlert } from '@/components/PronoteAlert'
import { Notice } from '@/components/ui/Notice'
import { areClassesMatching } from '@/lib/classes'
import { isOn } from '@/lib/dashboard-data'
import type { SyncHealth } from '@/lib/pronote/school-data'
import { addDays, longDate, mondayOf, parisNow } from '@/lib/pronote/time'
import clsx from 'clsx'

interface Course {
  id: string
  target_class: string
  subject: string
  teacher_name: string | null
  room: string | null
  course_date: string | null // null = chaque semaine
  day_of_week: number // 6 = Samedi, 0 = Dimanche
  start_time: string
  end_time: string
  color: string
  status: 'normal' | 'modifie' | 'deplace' | 'annule' | 'prof_absent'
  status_note?: string | null
  group_names: string[]
}

/** The page is built ahead of time: the current weekend is only known in the browser. */
export default function TimetablePage() {
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  return ready ? <Timetable /> : <Skeleton className="h-[320px] rounded-[18px]" />
}

function Timetable() {
  const { roles, profile } = useAuth()

  // Détection des rôles
  const isAdmin = roles.some(r =>
    ['admin', 'direction', 'cpe', 'principal', 'nova', 'aed', 'vie scolaire', 'viescolaire', 'surveillant'].includes(r.name.toLowerCase().trim())
  )
  const isTeacher = !isAdmin && roles.some(r =>
    ['professeur', 'prof', 'enseignant'].includes(r.name.toLowerCase().trim())
  )

  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [courses, setCourses] = useState<Course[]>([])
  const [classes, setClasses] = useState<{ name: string }[]>([])
  const [isStudent, setIsStudent] = useState(true)
  const [studentClass, setStudentClass] = useState<string | null>(null)
  const [pronoteStatus, setPronoteStatus] = useState<SyncHealth | null>(null)
  const [selectedClass, setSelectedClass] = useState('all')

  // L'heure de l'école, pour le week-end affiché et le badge « En cours »
  const [now, setNow] = useState(() => parisNow())
  useEffect(() => {
    const timer = setInterval(() => setNow(parisNow()), 30000)
    return () => clearInterval(timer)
  }, [])

  const thisWeek = mondayOf(now.date)
  const [week, setWeek] = useState(thisWeek)
  const [selectedDay, setSelectedDay] = useState(() => (parisNow().day === 0 ? 0 : 6)) // -1 = tous

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/edt')
      if (!res.ok) throw new Error(String(res.status))
      const data = await res.json()
      setCourses(data.courses)
      setClasses(data.classes)
      setStudentClass(data.studentClass)
      setIsStudent(!data.staff)
      setPronoteStatus(data.pronote)
      setFailed(false)
    } catch (e) {
      console.error('Erreur chargement EDT:', e)
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  // Le serveur limite déjà l'élève à sa classe et à ses clubs.
  const weekCourses = useMemo(() => {
    const me = (profile?.nickname_rp || profile?.username || '').toLowerCase().trim()
    return courses
      .filter(c => !c.course_date || mondayOf(c.course_date) === week)
      .filter(c => {
        if (isStudent || selectedClass === 'all') return true
        if (selectedClass === 'my_courses') return !!me && !!c.teacher_name?.toLowerCase().includes(me)
        return areClassesMatching(c.target_class, selectedClass)
      })
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
  }, [courses, week, isStudent, selectedClass, profile])

  const filteredCourses = selectedDay === -1 ? weekCourses : weekCourses.filter(c => c.day_of_week === selectedDay)
  const dated = courses.map(c => c.course_date).filter((d): d is string => !!d).sort()
  const firstWeek = mondayOf(dated[0] && dated[0] < thisWeek ? dated[0] : thisWeek)
  const lastWeek = mondayOf(dated.length && dated[dated.length - 1] > thisWeek ? dated[dated.length - 1] : thisWeek)

  const isCourseOngoing = (c: Course) =>
    isOn(c, now.date, now.day) && now.time >= c.start_time && now.time < c.end_time && !['annule', 'prof_absent'].includes(c.status)

  const DAY_NAMES = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
  const dateOfDay = (day: number) => addDays(week, (day + 6) % 7)
  const countOf = (day: number) => weekCourses.filter(c => c.day_of_week === day).length

  // Samedi puis dimanche ; un autre jour n'apparaît que s'il a un cours.
  const days = [1, 2, 3, 4, 5, 6, 0].filter(d => d === 6 || d === 0 || countOf(d) > 0)
  const groups = days.map(day => ({ day, items: weekCourses.filter(c => c.day_of_week === day) })).filter(g => g.items.length > 0)

  const dayTabs = [
    ...days.map(d => ({
      id: String(d), count: countOf(d),
      label: dateOfDay(d) === now.date ? `${DAY_NAMES[d]} · aujourd’hui` : `${DAY_NAMES[d]} ${Number(dateOfDay(d).slice(8))}`,
    })),
    { id: '-1', label: 'Tous les jours', count: weekCourses.length },
  ]
  const weekend = (() => {
    const [sat, sun] = [addDays(week, 5), addDays(week, 6)]
    const [, satDay, satMonth] = longDate(sat).split(' '), [, sunDay, sunMonth] = longDate(sun).split(' ')
    return satMonth === sunMonth ? `${satDay} – ${sunDay} ${sunMonth}` : `${satDay} ${satMonth} – ${sunDay} ${sunMonth}`
  })()
  const goTo = (monday: string) => {
    setWeek(monday)
    if (!days.includes(selectedDay) || (selectedDay !== 6 && selectedDay !== 0)) setSelectedDay(selectedDay === -1 ? -1 : 6)
  }
  const syncedAt = pronoteStatus?.lastSyncedAt ? parisNow(new Date(pronoteStatus.lastSyncedAt)) : null

  const classTabs = [
    ...(isTeacher ? [{ id: 'my_courses', label: 'Mes cours', icon: 'user' as const }] : []),
    { id: 'all', label: 'Toutes les classes' },
    ...classes.map(c => ({ id: c.name, label: c.name })),
  ]
  const classValue = selectedClass === 'all' || selectedClass === 'my_courses'
    ? selectedClass
    : (classes.find(c => areClassesMatching(selectedClass, c.name))?.name ?? selectedClass)

  const renderCourse = (course: Course, i: number) => {
    const isOngoing = isCourseOngoing(course)
    const isCancelled = course.status === 'annule' || course.status === 'prof_absent'
    const isModified = course.status === 'modifie' || course.status === 'deplace'
    return (
      <li
        key={course.id}
        className={clsx(
          'lv-rise relative flex gap-4 overflow-hidden rounded-[18px] bg-lv-card p-4 md:p-5',
          isOngoing && 'ring-2 ring-[var(--lv-accent)]',
          isCancelled && 'opacity-70'
        )}
        style={{ '--i': i } as React.CSSProperties}
      >
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1" style={{ background: course.color || 'var(--lv-accent)' }} />
        <div className="w-14 flex-shrink-0 pl-1 text-[14px] tabular-nums">
          <p className="font-bold text-lv-text">{course.start_time.slice(0, 5)}</p>
          <p className="text-lv-muted">{course.end_time.slice(0, 5)}</p>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={clsx('text-[17px] font-bold tracking-[-.01em] [overflow-wrap:anywhere]', isCancelled ? 'text-lv-muted line-through' : 'text-lv-text')}>
              {course.subject}
            </h3>
            {course.group_names.map(g => <Badge key={g}>{g}</Badge>)}
            {isOngoing && <Badge tone="accent"><span className="h-1.5 w-1.5 rounded-full bg-current" /> En cours</Badge>}
            {isCancelled && <Badge tone="negative">{course.status === 'prof_absent' ? 'Prof absent' : 'Annulé'}</Badge>}
            {isModified && <Badge tone="warning">{course.status === 'deplace' ? 'Déplacé' : 'Modifié'}</Badge>}
          </div>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-lv-text-2">
            <span className="inline-flex items-center gap-1.5"><Papicon name="map-pin" size={14} className="text-lv-muted" /> {course.room || 'Salle non précisée'}</span>
            <span className="inline-flex items-center gap-1.5"><Papicon name="user" size={14} className="text-lv-muted" /> {course.teacher_name || 'Professeur non précisé'}</span>
            {!isStudent && <span className="inline-flex items-center gap-1.5"><Papicon name="graduation-hat" size={14} className="text-lv-muted" /> {course.target_class}</span>}
          </p>
          {course.status_note && !/^(cours (annulé|déplacé|modifié)|prof\.? absent)$/i.test(course.status_note.trim()) && (
            <p className="mt-2 flex items-start gap-2 rounded-[12px] bg-[rgba(254,231,92,.08)] px-3 py-2 text-[13px] text-[#FEE75C]">
              <Papicon name="alert-triangle" size={16} className="mt-0.5 flex-shrink-0" /> {course.status_note}
            </p>
          )}
        </div>
      </li>
    )
  }

  return (
    <div>
      <PageHeader
        title={isStudent ? 'Mon emploi du temps' : 'Emploi du temps'}
        subtitle={studentClass ? <>Classe <strong className="text-lv-text-2">{studentClass}</strong> · cours du samedi et du dimanche</> : 'Cours du samedi et du dimanche'}
        actions={
          <div className="flex items-center gap-2">
            {syncedAt && (
              <span className="inline-flex min-h-[44px] items-center gap-2 rounded-[14px] bg-lv-card px-3 text-[13px] text-lv-text-2">
                <span className={clsx('h-2 w-2 rounded-full', pronoteStatus?.problem ? 'bg-[var(--lv-negative)]' : 'bg-[var(--lv-positive)]')} />
                Pronote <span className="text-lv-muted">· {syncedAt.date === now.date ? syncedAt.time.slice(0, 5) : longDate(syncedAt.date)}</span>
              </span>
            )}
            <button onClick={loadData} disabled={loading} className="btn btn-ghost">
              {loading && <Spinner />} Actualiser
            </button>
          </div>
        }
      />

      {isAdmin && <PronoteAlert status={pronoteStatus} />}

      <div className="mb-5 space-y-3">
        <div className="flex items-center justify-between gap-2 rounded-[18px] bg-lv-card p-2">
          <button onClick={() => goTo(addDays(week, -7))} disabled={week <= firstWeek} aria-label="Week-end précédent"
            className="lv-press flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-[12px] text-lv-text-2 hover:bg-lv-card-hover disabled:opacity-30">
            <Papicon name="chevron-left" size={20} />
          </button>
          <div className="min-w-0 text-center" aria-live="polite">
            <p className="text-[12px] text-lv-muted">{week === thisWeek ? 'Ce week-end' : 'Week-end'}</p>
            <p className="text-[15px] font-bold text-lv-text">{weekend}</p>
          </div>
          <button onClick={() => goTo(addDays(week, 7))} disabled={week >= lastWeek} aria-label="Week-end suivant"
            className="lv-press flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-[12px] text-lv-text-2 hover:bg-lv-card-hover disabled:opacity-30">
            <Papicon name="chevron-right" size={20} />
          </button>
        </div>
        <Tabs label="Jour" tabs={dayTabs} value={String(selectedDay)} onChange={id => setSelectedDay(Number(id))} />
        {!isStudent && (
          <Tabs label="Classe" tabs={classTabs} value={classValue} onChange={setSelectedClass} />
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map(i => <Skeleton key={i} className="h-[92px] rounded-[18px]" />)}
        </div>
      ) : failed ? (
        <Notice tone="negative">L’emploi du temps n’a pas pu être chargé. Réessaie dans un instant.</Notice>
      ) : filteredCourses.length === 0 ? (
        <div className="rounded-[var(--lv-r-card)] bg-lv-card px-6 py-12 text-center">
          <Papicon name="calendar" size={32} className="mx-auto text-lv-muted" />
          <h3 className="mt-3 text-[17px] font-bold text-lv-text">Aucun cours programmé</h3>
          <p className="mx-auto mt-1 max-w-md text-[14px] text-lv-muted">
            {isStudent && !studentClass
              ? 'Ta classe n’est pas encore renseignée : demande à la vie scolaire.'
              : selectedDay === -1 ? 'Aucun cours ce week-end.' : `Aucun cours le ${longDate(dateOfDay(selectedDay))}.`}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {selectedDay !== -1 && <button onClick={() => setSelectedDay(-1)} className="btn btn-ghost">Voir tous les jours</button>}
            {!isStudent && selectedClass !== 'all' && <button onClick={() => setSelectedClass('all')} className="btn btn-ghost">Toutes les classes</button>}
          </div>
        </div>
      ) : selectedDay === -1 ? (
        <div className="space-y-6">
          {groups.map(g => (
            <section key={g.day}>
              <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[.08em] text-lv-muted">{longDate(dateOfDay(g.day))}</h2>
              <ul className="space-y-2">{g.items.map(renderCourse)}</ul>
            </section>
          ))}
        </div>
      ) : (
        <ul className="space-y-2">
          {filteredCourses.map(renderCourse)}
        </ul>
      )}
    </div>
  )
}
