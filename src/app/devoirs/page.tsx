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

interface Homework {
  id: string
  target_class: string
  subject: string
  title: string
  description?: string
  due_date: string
  teacher_name?: string
  completed?: boolean
}

// Classes masquées temporairement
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

  // Mots-clés universels (devoirs pour toute l'école / tout le monde)
  const universal = ['all', 'tous', 'toutes', 'general', 'generale', 'commun', 'commune', 'tout']
  const targetAlnum = cleanTarget.replace(/[^a-z0-9]/g, '')
  const selectedAlnum = cleanSelected.replace(/[^a-z0-9]/g, '')

  if (universal.includes(targetAlnum) || universal.includes(selectedAlnum)) return true
  if (targetAlnum === selectedAlnum) return true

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

export default function DevoirsPage() {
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
  const [homeworks, setHomeworks] = useState<Homework[]>([])
  const [classes, setClasses] = useState<{ name: string }[]>([])
  const [selectedClass, setSelectedClass] = useState<string>('all')
  const [apiStudentClass, setApiStudentClass] = useState<string | null>(null)
  const [pronoteStatus, setPronoteStatus] = useState<any>(null)
  const initialClassSet = useRef(false)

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

  const loadData = async (forceSync = false) => {
    try {
      setLoading(true)
      const res = await fetch(forceSync ? '/api/devoirs?sync=1' : '/api/devoirs')

      if (res.ok) {
        const contentType = res.headers.get('content-type')
        if (contentType && contentType.includes('application/json')) {
          const data = await res.json()
          setHomeworks(data.homeworks || [])
          if (data.studentClass) {
            setApiStudentClass(data.studentClass)
          }
          if (data.pronote) {
            setPronoteStatus(data.pronote)
            console.log('[Devoirs] Pronote diagnostics:', data.pronote, 'homeworks:', (data.homeworks || []).length)
          }
          if (data.classes) {
            const clsList = (data.classes || []).filter((c: any) => !isHiddenClass(c.name))
            setClasses(clsList)
          }
        }
      }
    } catch (e) {
      console.error('Erreur chargement devoirs:', e)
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

  // Filtrage selon la classe : l'élève ne voit STRICTEMENT que sa classe (ou devoirs universels)
  const filteredHomeworks = useMemo(() => {
    return homeworks.filter(hw => {
      // Exclure classes masquées
      if (isHiddenClass(hw.target_class)) return false

      if (isStudent) {
        return areClassesMatching(hw.target_class, studentClass)
      }

      if (selectedClass === 'all') return true
      return areClassesMatching(hw.target_class, selectedClass)
    })
  }, [homeworks, selectedClass, isStudent, studentClass])

  const stats = useMemo(() => {
    const total = filteredHomeworks.length
    const done = filteredHomeworks.filter(h => h.completed).length
    return { total, done, remaining: total - done }
  }, [filteredHomeworks])

  const today = new Date(new Date().setHours(0, 0, 0, 0))
  const todo = filteredHomeworks.filter(h => !h.completed).sort((a, b) => a.due_date.localeCompare(b.due_date))
  const done = filteredHomeworks.filter(h => h.completed).sort((a, b) => b.due_date.localeCompare(a.due_date))

  const classTabs = [{ id: 'all', label: 'Toutes les classes' }, ...classes.map(c => ({ id: c.name, label: c.name }))]
  const classValue = selectedClass === 'all' ? 'all' : (classes.find(c => areClassesMatching(selectedClass, c.name))?.name ?? selectedClass)

  const renderHomework = (hw: Homework, i: number) => {
    const dueDate = new Date(hw.due_date)
    const dueFormatted = dueDate.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
    const isLate = !hw.completed && dueDate < today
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
            {isStudent && <>Classe <strong className="text-lv-text-2">{studentClass}</strong> · </>}
            {loading ? 'Chargement…' : `${stats.remaining} à faire · ${stats.done} terminé${stats.done > 1 ? 's' : ''}`}
          </>
        }
        actions={
          <button onClick={() => loadData(true)} disabled={loading} className="btn btn-ghost" title="Forcer la synchronisation des devoirs">
            {loading && <Spinner />} Actualiser
          </button>
        }
      />

      {isAdmin && <PronoteAlert status={pronoteStatus} />}

      {!isStudent && <Tabs label="Classe" tabs={classTabs} value={classValue} onChange={setSelectedClass} className="mb-5" />}

      {loading ? (
        <div className="space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[110px] rounded-[18px]" />)}</div>
      ) : filteredHomeworks.length === 0 ? (
        <div className="rounded-[var(--lv-r-card)] bg-lv-card px-6 py-12 text-center">
          <Papicon name="check" size={32} className="mx-auto text-lv-positive" />
          <h3 className="mt-3 text-[17px] font-bold text-lv-text">Aucun devoir à rendre</h3>
          <p className="mx-auto mt-1 max-w-md text-[14px] text-lv-muted">
            {isStudent
              ? `Rien de prévu pour ta classe (${studentClass}) pour l’instant.`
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
