'use client'

import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '@/context/AuthContext'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
import { Spinner } from '@/components/ui/Spinner'
import { PronoteAlert } from '@/components/PronoteAlert'
import { areClassesMatching } from '@/lib/classes'
import type { SyncHealth } from '@/lib/pronote/school-data'
import { longDate } from '@/lib/pronote/time'
import { localDate } from '@/lib/dashboard-data'
import clsx from 'clsx'

interface Homework {
  id: string
  target_class: string
  subject: string
  title: string
  description?: string
  due_date: string
  teacher_name?: string
  group_names?: string[]
  completed?: boolean
}

export default function DevoirsPage() {
  const { roles } = useAuth()

  // Détection des rôles
  const isAdmin = roles.some(r =>
    ['admin', 'direction', 'cpe', 'principal', 'nova', 'aed', 'vie scolaire', 'viescolaire', 'surveillant'].includes(r.name.toLowerCase().trim())
  )
  const [isStudent, setIsStudent] = useState(true)

  const [loading, setLoading] = useState(true)
  const [homeworks, setHomeworks] = useState<Homework[]>([])
  const [classes, setClasses] = useState<{ name: string }[]>([])
  const [selectedClass, setSelectedClass] = useState<string>('all')
  const [studentClass, setStudentClass] = useState<string | null>(null)
  const [pronoteStatus, setPronoteStatus] = useState<SyncHealth | null>(null)
  const [failed, setFailed] = useState(false)

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/devoirs')
      if (!res.ok) throw new Error(String(res.status))
      const data = await res.json()
      setHomeworks(data.homeworks)
      setClasses(data.classes)
      setStudentClass(data.studentClass)
      setIsStudent(!data.staff)
      setPronoteStatus(data.pronote)
      setFailed(false)
    } catch (e) {
      console.error('Erreur chargement devoirs:', e)
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleToggleComplete = async (hw: Homework) => {
    const nextCompleted = !hw.completed
    // Mise à jour optimiste
    setHomeworks(prev => prev.map(item => item.id === hw.id ? { ...item, completed: nextCompleted } : item))

    try {
      await fetch('/api/devoirs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ homework_id: hw.id, completed: nextCompleted })
      })
    } catch (e) {
      console.error('Failed to update homework status:', e)
      // Rollback
      setHomeworks(prev => prev.map(item => item.id === hw.id ? { ...item, completed: !nextCompleted } : item))
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer ce devoir ?')) return
    try {
      const res = await fetch(`/api/devoirs?id=${id}`, { method: 'DELETE' })
      if (res.ok) {
        loadData()
      }
    } catch (e) {
      console.error(e)
    }
  }

  // The server already keeps a student to their own class and clubs.
  const filteredHomeworks = useMemo(
    () => homeworks.filter(hw => isStudent || selectedClass === 'all' || areClassesMatching(hw.target_class, selectedClass)),
    [homeworks, selectedClass, isStudent])

  const stats = useMemo(() => {
    const total = filteredHomeworks.length
    const done = filteredHomeworks.filter(h => h.completed).length
    return { total, done, remaining: total - done }
  }, [filteredHomeworks])

  const today = localDate(new Date())
  const todo = filteredHomeworks.filter(h => !h.completed).sort((a, b) => a.due_date.localeCompare(b.due_date))
  const done = filteredHomeworks.filter(h => h.completed).sort((a, b) => b.due_date.localeCompare(a.due_date))

  const classTabs = [{ id: 'all', label: 'Toutes les classes' }, ...classes.map(c => ({ id: c.name, label: c.name }))]
  const classValue = selectedClass === 'all' ? 'all' : (classes.find(c => areClassesMatching(selectedClass, c.name))?.name ?? selectedClass)

  const renderHomework = (hw: Homework, i: number) => {
    const dueFormatted = longDate(hw.due_date)
    const isLate = !hw.completed && hw.due_date < today
    return (
      <li key={hw.id} className={clsx('lv-rise flex gap-3 rounded-[18px] bg-lv-card p-4 md:p-5', hw.completed && 'opacity-60')} style={{ '--i': i } as React.CSSProperties}>
        <button
          onClick={() => handleToggleComplete(hw)}
          role="checkbox"
          aria-checked={!!hw.completed}
          aria-label={hw.completed ? 'Marquer comme à faire' : 'Marquer comme fait'}
          className="lv-press -m-2 flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl"
        >
          <span className={clsx(
            'flex h-6 w-6 items-center justify-center rounded-[8px] border-2',
            hw.completed ? 'border-[var(--lv-positive)] bg-[var(--lv-positive)] text-lv-bg' : 'border-lv-line hover:border-[var(--lv-accent)]'
          )}>
            {hw.completed && <Papicon name="check" size={14} />}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <Badge tone="accent">{hw.subject}</Badge>
            {!isStudent && <Badge>{hw.target_class}</Badge>}
            {hw.group_names?.map(g => <Badge key={g}>{g}</Badge>)}
            {hw.teacher_name && <span className="text-lv-muted">{hw.teacher_name}</span>}
          </div>
          <h3 className={clsx('mt-1.5 text-[16px] font-bold [overflow-wrap:anywhere]', hw.completed ? 'text-lv-muted line-through' : 'text-lv-text')}>{hw.title}</h3>
          {hw.description && <p className="mt-1 whitespace-pre-line text-[14px] leading-relaxed text-lv-text-2 [overflow-wrap:anywhere]">{hw.description}</p>}
          <p className={clsx('mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold capitalize', isLate ? 'text-lv-negative' : 'text-lv-text-2')}>
            <Papicon name="calendar" size={14} /> {isLate ? 'En retard · ' : 'Pour '}{dueFormatted}
          </p>
        </div>
        {isAdmin && (
          <button onClick={() => handleDelete(hw.id)} aria-label="Supprimer ce devoir"
            className="lv-press flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-negative">
            <Papicon name="trash" size={18} />
          </button>
        )}
      </li>
    )
  }

  return (
    <div>
      <PageHeader
        title={isStudent ? 'Mes devoirs' : 'Devoirs'}
        subtitle={
          <>
            {studentClass && <>Classe <strong className="text-lv-text-2">{studentClass}</strong> · </>}
            {loading ? 'Chargement…' : `${stats.remaining} à faire · ${stats.done} terminé${stats.done > 1 ? 's' : ''}`}
          </>
        }
        actions={
          <button onClick={loadData} disabled={loading} className="btn btn-ghost">
            {loading && <Spinner />} Actualiser
          </button>
        }
      />

      {isAdmin && <PronoteAlert status={pronoteStatus} />}

      {!isStudent && <Tabs label="Classe" tabs={classTabs} value={classValue} onChange={setSelectedClass} className="mb-5" />}

      {loading ? (
        <div className="space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[110px] rounded-[18px]" />)}</div>
      ) : failed ? (
        <Notice tone="negative">Les devoirs n’ont pas pu être chargés. Réessaie dans un instant.</Notice>
      ) : filteredHomeworks.length === 0 ? (
        <div className="rounded-[var(--lv-r-card)] bg-lv-card px-6 py-12 text-center">
          <Papicon name="check" size={32} className="mx-auto text-lv-positive" />
          <h3 className="mt-3 text-[17px] font-bold text-lv-text">Aucun devoir à rendre</h3>
          <p className="mx-auto mt-1 max-w-md text-[14px] text-lv-muted">
            {isStudent
              ? (studentClass ? `Rien de prévu pour ta classe (${studentClass}) pour l’instant.` : 'Ta classe n’est pas encore renseignée : demande à la vie scolaire.')
              : `Aucun devoir ${selectedClass !== 'all' ? `pour ${selectedClass}` : 'dans l’établissement'}.`}
          </p>
          {!isStudent && selectedClass !== 'all' && (
            <button onClick={() => setSelectedClass('all')} className="btn btn-ghost mt-5">Toutes les classes</button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {todo.length > 0 && (
            <section>
              <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[.08em] text-lv-muted">À faire · {todo.length}</h2>
              <ul className="space-y-2">{todo.map(renderHomework)}</ul>
            </section>
          )}
          {done.length > 0 && (
            <section>
              <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[.08em] text-lv-muted">Terminés · {done.length}</h2>
              <ul className="space-y-2">{done.map(renderHomework)}</ul>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
