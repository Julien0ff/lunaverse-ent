'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { useAuth } from '@/context/AuthContext'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { Spinner } from '@/components/ui/Spinner'
import { PronoteAlert } from '@/components/PronoteAlert'
import clsx from 'clsx'

interface Course {
  id: string
  target_class: string
  subject: string
  teacher_name: string
  room: string
  day_of_week: number // 6 = Samedi, 0 = Dimanche
  start_time: string
  end_time: string
  color: string
  status: 'normal' | 'modifie' | 'deplace' | 'annule' | 'prof_absent'
  status_note?: string
}

// Classes masquées temporairement à la demande de l'utilisateur
const HIDDEN_CLASSES = ['2gt1', '3pm', '2pro1']

function isHiddenClass(className: string): boolean {
  if (!className) return false
  const clean = className.toLowerCase().replace(/[^a-z0-9]/g, '')
  return HIDDEN_CLASSES.includes(clean)
}

/**
 * Compare deux dénominations de classe en tenant compte des alias courants (3GA, 3A, 3ea, 3ème A, etc.)
 */
function areClassesMatching(targetClass: string, selectedClass: string): boolean {
  if (!targetClass || !selectedClass) return false
  if (selectedClass === 'all' || targetClass === 'all') return true

  const cleanTarget = targetClass.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  const cleanSelected = selectedClass.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

  if (cleanTarget === cleanSelected) return true

  // Mots-clés universels (cours pour toute l'école / tout le monde)
  const universal = ['all', 'tous', 'toutes', 'general', 'generale', 'commun', 'commune', 'tout']
  const targetAlnum = cleanTarget.replace(/[^a-z0-9]/g, '')
  const selectedAlnum = cleanSelected.replace(/[^a-z0-9]/g, '')

  if (universal.includes(targetAlnum) || universal.includes(selectedAlnum)) return true
  if (targetAlnum === selectedAlnum) return true

  // Groupe d'alias 3ème Générale A
  const is3A_Target = ['3ga', '3a', '3ea', '3emea', '3eme', 'troisieme'].some(t => targetAlnum.includes(t))
  const is3A_Selected = ['3ga', '3a', '3ea', '3emea', '3eme', 'troisieme'].some(t => selectedAlnum.includes(t))
  if (is3A_Target && is3A_Selected) return true

  // Nettoyage des préfixes "classe", "groupe"
  const strip = (s: string) => s.replace(/^(classe|groupe|niveau)/i, '').replace(/[^a-z0-9]/g, '').trim()
  const sTarget = strip(cleanTarget)
  const sSelected = strip(cleanSelected)
  if (sTarget && sSelected) {
    if (sTarget === sSelected) return true
    if (sTarget.includes(sSelected) || sSelected.includes(sTarget)) return true
  }

  return targetAlnum.includes(selectedAlnum) || selectedAlnum.includes(targetAlnum)
}

export default function TimetablePage() {
  const { roles, profile } = useAuth()

  // Détection des rôles
  const isAdmin = roles.some(r =>
    ['admin', 'direction', 'cpe', 'principal', 'nova', 'aed', 'vie scolaire', 'viescolaire', 'surveillant'].includes(r.name.toLowerCase().trim())
  )
  const isTeacher = !isAdmin && roles.some(r =>
    ['professeur', 'prof', 'enseignant'].includes(r.name.toLowerCase().trim())
  )
  const isStudent = !isAdmin && !isTeacher

  const [loading, setLoading] = useState(true)
  const [courses, setCourses] = useState<Course[]>([])
  const [classes, setClasses] = useState<{ name: string; roleId?: string; channelId?: string }[]>([])
  const [selectedClass, setSelectedClass] = useState<string>('all')
  const [selectedDay, setSelectedDay] = useState<number>(6) // Samedi (6) par défaut, ou -1 pour tous
  const [lastSync, setLastSync] = useState<string>('')
  const [apiStudentClass, setApiStudentClass] = useState<string | null>(null)
  const [pronoteStatus, setPronoteStatus] = useState<any>(null)
  const initialClassSet = useRef(false)
  const initialDaySet = useRef(false)

  // Heure actuelle pour le badge "En cours"
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])

  // Déterminer la classe personnelle de l'élève
  const studentClass = useMemo(() => {
    // 1. Classe détectée côté serveur via inscriptions ou profil
    if (apiStudentClass && !isHiddenClass(apiStudentClass)) return apiStudentClass

    // 2. Chercher dans les rôles Discord si un rôle correspond à une classe visible
    const matchedClass = classes.find(c =>
      roles.some(r => areClassesMatching(r.name, c.name))
    )
    if (matchedClass) return matchedClass.name

    // 3. Chercher dans les rôles si un rôle contient "3A", "3GA" ou "3EA"
    const has3A = roles.some(r => {
      const clean = r.name.toLowerCase().replace(/[^a-z0-9]/g, '')
      return clean.includes('3a') || clean.includes('3ga') || clean.includes('3ea')
    })
    const class3 = classes.find(c => areClassesMatching(c.name, '3eA') || areClassesMatching(c.name, '3GA'))
    if (has3A && class3) return class3.name

    // 4. Chercher dans le pseudo RP (ex: "3eA・Pseudo" ou "3GA・Pseudo") uniquement s'il correspond à une classe valide
    if (profile?.nickname_rp && profile.nickname_rp.includes('・')) {
      const prefix = profile.nickname_rp.split('・')[0].trim()
      if (prefix && !isHiddenClass(prefix)) {
        const foundInClasses = classes.find(c => areClassesMatching(c.name, prefix))
        if (foundInClasses) return foundInClasses.name
        if (areClassesMatching(prefix, '3eA') || areClassesMatching(prefix, '3GA')) {
          return class3?.name || '3eA'
        }
      }
    }

    // 5. Première classe enregistrée dans l'établissement
    if (class3) return class3.name
    if (classes.length > 0) return classes[0].name

    return '3eA'
  }, [apiStudentClass, roles, classes, profile])

  // Déterminer les jours disponibles (Lundi à Dimanche)
  // Déterminer les jours disponibles (Strictement Samedi et Dimanche pour LunaVerse RP)
  const availableDays = useMemo(() => [
    { day: 6, label: 'Samedi' },
    { day: 0, label: 'Dimanche' },
  ], [])

  const loadData = async (forceSync = false) => {
    try {
      setLoading(true)
      const res = await fetch(forceSync ? '/api/edt?sync=1' : '/api/edt')
      if (res.ok) {
        const contentType = res.headers.get('content-type')
        if (contentType && contentType.includes('application/json')) {
          const data = await res.json()
          setCourses(data.courses || [])
          if (data.studentClass) {
            setApiStudentClass(data.studentClass)
          }
          if (data.pronote) {
            setPronoteStatus(data.pronote)
            console.log('[EDT] Pronote diagnostics:', data.pronote, 'courses:', (data.courses || []).length)
          }

          // Filtrer les classes pour exclure les classes masquées (2GT1, 3PM, 2PRO1)
          const dynamicClasses = (data.classes || []).filter((c: any) => !isHiddenClass(c.name))
          setClasses(dynamicClasses)

          setLastSync(new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))
        }
      }
    } catch (e) {
      console.error('Erreur chargement EDT:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  // Initialisation de la classe sélectionnée une seule fois
  useEffect(() => {
    if (!initialClassSet.current && classes.length > 0) {
      if (!isStudent) {
        setSelectedClass('all')
      }
      initialClassSet.current = true
    }
  }, [classes, isStudent])

  // Nombre de cours par jour pour l'utilisateur connecté
  const dayCourseCount = useMemo(() => {
    const counts: Record<number, number> = {}
    courses.forEach(c => {
      if (isHiddenClass(c.target_class)) return
      if (isStudent && !areClassesMatching(c.target_class, studentClass)) return
      if (!isStudent && selectedClass !== 'all' && selectedClass !== 'my_courses' && !areClassesMatching(c.target_class, selectedClass)) return
      counts[c.day_of_week] = (counts[c.day_of_week] || 0) + 1
    })
    return counts
  }, [courses, isStudent, studentClass, selectedClass])

  const totalCourseCount = useMemo(() => {
    return Object.values(dayCourseCount).reduce((a, b) => a + b, 0)
  }, [dayCourseCount])

  // Sélection intelligente du jour initial (strictement Samedi ou Dimanche)
  useEffect(() => {
    if (!initialDaySet.current && courses.length > 0) {
      const today = new Date().getDay()
      const preferredDay = today === 0 || today === 6 ? today : 6
      if ((dayCourseCount[preferredDay] || 0) > 0) {
        setSelectedDay(preferredDay)
      } else if ((dayCourseCount[6] || 0) > 0) {
        setSelectedDay(6)
      } else if ((dayCourseCount[0] || 0) > 0) {
        setSelectedDay(0)
      } else {
        setSelectedDay(-1)
      }
      initialDaySet.current = true
    }
  }, [courses, dayCourseCount])

  // Filtrer les cours pour le jour et la classe sélectionnés
  const filteredCourses = useMemo(() => {
    return courses.filter(c => {
      // Exclure formellement les cours des classes masquées (2GT1, 3PM, 2PRO1)
      if (isHiddenClass(c.target_class)) return false

      const matchesDay = selectedDay === -1 || c.day_of_week === selectedDay

      // Si l'utilisateur est un élève : STRICTEMENT les cours de SA classe (ou annonces générales)
      if (isStudent) {
        return matchesDay && areClassesMatching(c.target_class, studentClass)
      }

      // Enseignant filtrant sur ses propres cours
      if (isTeacher && selectedClass === 'my_courses') {
        const teacherName = (profile?.nickname_rp || profile?.username || '').toLowerCase().trim()
        const isMyCourse = teacherName && c.teacher_name?.toLowerCase().includes(teacherName)
        return matchesDay && isMyCourse
      }

      // Filtrage par classe pour le staff/profs (ou toutes si 'all')
      const matchesClass = !selectedClass || selectedClass === 'all' || areClassesMatching(c.target_class, selectedClass)
      return matchesDay && matchesClass
    })
  }, [courses, selectedDay, selectedClass, isTeacher, isStudent, studentClass, profile])

  // Détection du cours actuellement en cours
  const isCourseOngoing = (c: Course) => {
    const currentDay = now.getDay()
    if (currentDay !== c.day_of_week) return false
    const nowTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    const startStr = c.start_time.slice(0, 5)
    const endStr = c.end_time.slice(0, 5)
    return nowTimeStr >= startStr && nowTimeStr <= endStr && c.status === 'normal'
  }

  const DAY_NAMES = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
  const pronoteState: 'ok' | 'warn' | 'error' =
    pronoteStatus?.tokenExpired || pronoteStatus?.lastError ? 'error'
      : pronoteStatus && !pronoteStatus.isConnected ? 'warn' : 'ok'

  // Group by day when showing the whole week; Saturday first, as the RP week starts then.
  const DAY_ORDER = [6, 0, 1, 2, 3, 4, 5]
  const groups = DAY_ORDER
    .map(day => ({
      day,
      items: filteredCourses
        .filter(c => c.day_of_week === day)
        .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    }))
    .filter(g => g.items.length > 0)

  const dayTabs = [
    ...availableDays.map(d => ({ id: String(d.day), label: now.getDay() === d.day ? `${d.label} · aujourd’hui` : d.label, count: dayCourseCount[d.day] || 0 })),
    { id: '-1', label: 'Tous les jours', count: totalCourseCount },
  ]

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
            {isOngoing && <Badge tone="accent"><span className="h-1.5 w-1.5 rounded-full bg-current" /> En cours</Badge>}
            {isCancelled && <Badge tone="negative">{course.status === 'prof_absent' ? 'Prof absent' : 'Annulé'}</Badge>}
            {isModified && <Badge tone="warning">{course.status === 'deplace' ? 'Déplacé' : 'Modifié'}</Badge>}
          </div>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-lv-text-2">
            <span className="inline-flex items-center gap-1.5"><Papicon name="map-pin" size={14} className="text-lv-muted" /> {course.room || 'Salle non précisée'}</span>
            <span className="inline-flex items-center gap-1.5"><Papicon name="user" size={14} className="text-lv-muted" /> {course.teacher_name || 'Professeur non précisé'}</span>
            {!isStudent && <span className="inline-flex items-center gap-1.5"><Papicon name="graduation-hat" size={14} className="text-lv-muted" /> {course.target_class}</span>}
          </p>
          {course.status_note && (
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
        subtitle={isStudent ? <>Classe <strong className="text-lv-text-2">{studentClass}</strong> · cours du samedi et du dimanche</> : 'Samedi et dimanche, 12 h 00 – 19 h 30'}
        actions={
          <div className="flex items-center gap-2">
            <span className="inline-flex min-h-[44px] items-center gap-2 rounded-[14px] bg-lv-card px-3 text-[13px] text-lv-text-2">
              <span className={clsx('h-2 w-2 rounded-full', pronoteState === 'error' ? 'bg-[var(--lv-negative)]' : pronoteState === 'warn' ? 'bg-[#FEE75C]' : 'bg-[var(--lv-positive)]')} />
              Pronote{lastSync && <span className="text-lv-muted">· {lastSync}</span>}
            </span>
            <button onClick={() => loadData(true)} disabled={loading} className="btn btn-ghost" title="Forcer la synchronisation Pronote">
              {loading && <Spinner />} Actualiser
            </button>
          </div>
        }
      />

      {isAdmin && <PronoteAlert status={pronoteStatus} />}

      <div className="mb-5 space-y-3">
        <Tabs label="Jour" tabs={dayTabs} value={String(selectedDay)} onChange={id => setSelectedDay(Number(id))} />
        {!isStudent && (
          <Tabs label="Classe" tabs={classTabs} value={classValue} onChange={setSelectedClass} />
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map(i => <Skeleton key={i} className="h-[92px] rounded-[18px]" />)}
        </div>
      ) : filteredCourses.length === 0 ? (
        <div className="rounded-[var(--lv-r-card)] bg-lv-card px-6 py-12 text-center">
          <Papicon name="calendar" size={32} className="mx-auto text-lv-muted" />
          <h3 className="mt-3 text-[17px] font-bold text-lv-text">Aucun cours programmé</h3>
          <p className="mx-auto mt-1 max-w-md text-[14px] text-lv-muted">
            {isStudent
              ? (selectedDay === -1 ? `Aucun cours n’est programmé pour ta classe (${studentClass}).` : `Aucun cours ce jour pour ta classe (${studentClass}).`)
              : (selectedDay === -1
                ? `Aucun cours sur la semaine${selectedClass && selectedClass !== 'all' ? ` pour ${selectedClass}` : ''}.`
                : `Aucun cours ce jour${selectedClass && selectedClass !== 'all' ? ` pour ${selectedClass}` : ''}.`)}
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
              <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[.08em] text-lv-muted">{DAY_NAMES[g.day]}</h2>
              <ul className="space-y-2">{g.items.map(renderCourse)}</ul>
            </section>
          ))}
        </div>
      ) : (
        <ul className="space-y-2">
          {[...filteredCourses].sort((a, b) => a.start_time.localeCompare(b.start_time)).map(renderCourse)}
        </ul>
      )}
    </div>
  )
}
