'use client'

import { useCallback, useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Badge'
import { Tabs } from '@/components/ui/Tabs'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
import { EmptyBlock } from '@/components/ui/EmptyBlock'
import { Spinner } from '@/components/ui/Spinner'
import { EMPTY_STUDENT, StudentDialog, type StudentDraft } from '@/components/admin/StudentDialog'
import { namesOf, type PronoteLoginMode } from '@/lib/inscriptions'
import clsx from 'clsx'

interface Inscription {
  id: string
  discord_id: string
  prenom: string
  nom: string
  dob: string | null
  classe: string | null
  options: string[]
  status: 'pending' | 'accepted' | 'refused' | 'completed'
  photo?: string
  created_at: string
}

export default function AdminInscriptionsPage() {
  const [inscriptions, setInscriptions] = useState<Inscription[]>([])
  const [classes, setClasses] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [filter, setFilter] = useState<'pending' | 'accepted' | 'refused' | 'all'>('pending')
  
  const [salonAdmin, setSalonAdmin] = useState('')
  const [salonReponses, setSalonReponses] = useState('')
  const [savingSettings, setSavingSettings] = useState(false)
  const [deploying, setDeploying] = useState(false)
  
  // Modal state
  const [acceptModalOpen, setAcceptModalOpen] = useState(false)
  const [selectedInscriptionId, setSelectedInscriptionId] = useState<string | null>(null)
  const [selectedClass, setSelectedClass] = useState('')

  const [clubs, setClubs] = useState<string[]>([])
  const [loginMode, setLoginMode] = useState<PronoteLoginMode>('discord')
  const [savingMode, setSavingMode] = useState(false)
  const [student, setStudent] = useState<StudentDraft | null>(null)
  const [credentialsFor, setCredentialsFor] = useState<Inscription | null>(null)
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const [rIns, rClass, rSettings, rOptions] = await Promise.all([
        fetch('/api/admin/inscriptions'),
        fetch('/api/admin/classes'),
        fetch('/api/admin/inscriptions/settings'),
        fetch('/api/admin/options')
      ])
      if (rIns.ok) {
        const data = await rIns.json()
        setInscriptions(data.items || [])
      }
      if (rClass.ok) {
        const data = await rClass.json()
        setClasses(data.classes || [])
      }
      if (rSettings.ok) {
        const data = await rSettings.json()
        setSalonAdmin(data.salon_admin || '')
        setSalonReponses(data.salon_reponses || '')
        setLoginMode(data.pronote_login_mode === 'password' ? 'password' : 'discord')
      }
      if (rOptions.ok) {
        setClubs(namesOf((await rOptions.json()).options))
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const showMsg = (type: 'success'|'error', text: string) => {
    setMsg({ type, text })
    setTimeout(() => setMsg(null), 3000)
  }

  // A success with a Discord warning stays readable longer than a plain one
  const showResult = (text: string, warning?: string | null) => {
    if (!warning) return showMsg('success', text)
    setMsg({ type: 'error', text: `${text} Mais : ${warning}` })
    setTimeout(() => setMsg(null), 10000)
  }

  const changeLoginMode = async (mode: PronoteLoginMode) => {
    if (mode === loginMode) return
    setSavingMode(true)
    try {
      const res = await fetch('/api/admin/inscriptions/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pronote_login_mode: mode })
      })
      if (res.ok) setLoginMode(mode)
      else showMsg('error', 'Le mode de connexion n’a pas été changé.')
    } catch {
      showMsg('error', 'Erreur de connexion.')
    } finally {
      setSavingMode(false)
    }
  }

  // Stable: Modal takes the focus back whenever its onClose changes
  const closeCredentials = useCallback(() => { setCredentialsFor(null); setLogin(''); setPassword('') }, [])
  const closeStudent = useCallback(() => setStudent(null), [])

  const copyId = (id: string) => {
    navigator.clipboard.writeText(id).then(() => showMsg('success', 'ID Discord copié !'))
  }

  const openPhoto = (url?: string) => {
    if (url) window.open(url, '_blank')
    else showMsg('error', 'Aucune photo disponible.')
  }

  const saveSettings = async () => {
    setSavingSettings(true)
    try {
      const res = await fetch('/api/admin/inscriptions/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ salon_admin: salonAdmin, salon_reponses: salonReponses })
      })
      if (res.ok) {
        showMsg('success', 'Paramètres Discord sauvegardés.')
      } else {
        showMsg('error', 'Erreur lors de la sauvegarde des paramètres.')
      }
    } catch (e) {
      showMsg('error', 'Erreur de connexion.')
    } finally {
      setSavingSettings(false)
    }
  }

  const deployEmbed = async () => {
    setDeploying(true)
    try {
      const res = await fetch('/api/admin/inscriptions/deploy', { method: 'POST' })
      if (res.ok) {
        showMsg('success', 'Embed déployé sur Discord !')
      } else {
        const err = await res.json()
        showMsg('error', err.error || 'Erreur lors du déploiement.')
      }
    } catch (e) {
      showMsg('error', 'Erreur de connexion.')
    } finally {
      setDeploying(false)
    }
  }

  const handleAction = async (id: string, status: 'accepted' | 'refused', classe?: string) => {
    setActionLoading(id)
    try {
      const res = await fetch('/api/admin/inscriptions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status, classe })
      })
      if (res.ok) {
        const data = await res.json()
        showResult(`Inscription ${status === 'accepted' ? 'acceptée' : 'refusée'}.`, data.warning)
        loadData()
      } else {
        const err = await res.json()
        showMsg('error', err.error || 'Erreur lors de l\'action')
      }
    } catch (e) {
      showMsg('error', 'Erreur de connexion')
    } finally {
      setActionLoading(null)
      setAcceptModalOpen(false)
      setSelectedInscriptionId(null)
      setSelectedClass('')
    }
  }

  const openAcceptModal = (id: string) => {
    setSelectedInscriptionId(id)
    setAcceptModalOpen(true)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Voulez-vous vraiment supprimer cette inscription ?')) return
    setActionLoading(id)
    try {
      const res = await fetch('/api/admin/inscriptions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      })
      if (res.ok) {
        showMsg('success', 'Inscription supprimée.')
        loadData()
      } else {
        const err = await res.json()
        showMsg('error', err.error || 'Erreur lors de la suppression')
      }
    } catch (e) {
      showMsg('error', 'Erreur de connexion')
    } finally {
      setActionLoading(null)
    }
  }

  const handleFait = async (id: string, credentials?: { login: string; password: string }) => {
    setActionLoading(id)
    try {
      const res = await fetch('/api/admin/inscriptions/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...credentials })
      })
      if (res.ok) {
        const data = await res.json()
        closeCredentials()
        setInscriptions(inscriptions.map(inc => inc.id === id ? { ...inc, status: 'completed' } : inc))
        showResult('Élève prévenu sur Discord.', data.warning)
      } else {
        const err = await res.json()
        showMsg('error', err.error || 'Erreur lors de l\'envoi')
      }
    } catch (e) {
      showMsg('error', 'Erreur de connexion')
    } finally {
      setActionLoading(null)
    }
  }

  const filtered = filter === 'all' 
    ? inscriptions 
    : filter === 'accepted' 
      ? inscriptions.filter(i => i.status === 'accepted' || i.status === 'completed')
      : inscriptions.filter(i => i.status === filter)

  const count = {
    pending: inscriptions.filter(i => i.status === 'pending').length,
    accepted: inscriptions.filter(i => i.status === 'accepted' || i.status === 'completed').length,
    refused: inscriptions.filter(i => i.status === 'refused').length,
  }
  const STATUS: Record<string, { label: string; tone: 'warning' | 'positive' | 'negative' | 'accent' }> = {
    pending: { label: 'En attente', tone: 'warning' },
    accepted: { label: 'Acceptée', tone: 'positive' },
    completed: { label: 'Ajoutée sur Pronote', tone: 'accent' },
    refused: { label: 'Refusée', tone: 'negative' },
  }
  const ghostSm = 'inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] bg-[var(--lv-active)] px-3 text-[13px] font-semibold text-lv-text-2 hover:text-lv-text'

  return (
    <div>
      <PageHeader title="Inscriptions" subtitle="Demandes d’inscription au serveur RP, reçues depuis Discord." actions={
        <button onClick={() => setStudent({ ...EMPTY_STUDENT })} className="btn btn-primary"><Papicon name="plus" size={18} /> Ajouter un élève</button>
      } />
      {msg && <Notice tone={msg.type === 'success' ? 'positive' : 'negative'} className="mb-4">{msg.text}</Notice>}

      <Card className="mb-3 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-lv-text">Connexion à Pronote</h2>
          <p className="mt-0.5 text-[13px] text-lv-muted">
            {loginMode === 'password' ? 'L’élève récupère ses identifiants avec un bouton privé dans le salon des réponses.' : 'L’élève se connecte à Pronote avec son compte Discord.'}
          </p>
        </div>
        <div role="radiogroup" aria-label="Connexion à Pronote" className="flex flex-shrink-0 gap-1 rounded-full bg-[var(--lv-active)] p-1">
          {([['discord', 'Discord'], ['password', 'Identifiant et mot de passe']] as const).map(([id, label]) => (
            <button key={id} type="button" role="radio" aria-checked={loginMode === id} disabled={savingMode || loading} onClick={() => changeLoginMode(id)}
              className={clsx('min-h-[40px] flex-1 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold disabled:opacity-50', loginMode === id ? 'bg-lv-text text-lv-bg' : 'text-lv-text-2 hover:text-lv-text')}>
              {label}
            </button>
          ))}
        </div>
      </Card>

      <details className="lv-collapse group mb-5 rounded-[var(--lv-r-card)] bg-lv-card">
        <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 px-5 text-[15px] font-semibold text-lv-text [&::-webkit-details-marker]:hidden">
          <Papicon name="gears" size={18} className="text-lv-muted" /> Salons Discord
          <span className="ml-auto text-[13px] font-normal text-lv-muted">{salonAdmin && salonReponses ? 'Configurés' : 'À configurer'}</span>
          <Papicon name="chevron-down" size={16} className="text-lv-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-lv-line p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="ins-admin" label="Salon des candidatures" hint="Où est publié le message pour s’inscrire.">
              <input id="ins-admin" type="text" inputMode="numeric" value={salonAdmin} onChange={e => setSalonAdmin(e.target.value)} placeholder="ID du salon" className="lv-input font-mono" />
            </Field>
            <Field id="ins-rep" label="Salon des réponses" hint="Où les élèves sont prévenus et récupèrent leurs identifiants.">
              <input id="ins-rep" type="text" inputMode="numeric" value={salonReponses} onChange={e => setSalonReponses(e.target.value)} placeholder="ID du salon" className="lv-input font-mono" />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button onClick={saveSettings} disabled={savingSettings} className="btn btn-ghost disabled:opacity-50">{savingSettings ? <Spinner /> : 'Enregistrer les salons'}</button>
            <button onClick={deployEmbed} disabled={deploying} className="btn btn-primary disabled:opacity-50">{deploying ? <Spinner /> : 'Publier sur Discord'}</button>
          </div>
        </div>
      </details>

      <Tabs
        label="Filtrer les inscriptions"
        className="mb-5"
        value={filter}
        onChange={setFilter}
        tabs={[
          { id: 'pending', label: 'En attente', count: count.pending },
          { id: 'accepted', label: 'Acceptées', count: count.accepted },
          { id: 'refused', label: 'Refusées', count: count.refused },
          { id: 'all', label: 'Toutes' },
        ]}
      />

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[220px] rounded-[var(--lv-r-card)]" />)}</div>
      ) : filtered.length === 0 ? (
        <EmptyBlock icon="paper" title="Aucune inscription" text="Rien dans ce filtre pour l’instant." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((i, idx) => {
            const busy = actionLoading === i.id
            const st = STATUS[i.status] ?? STATUS.pending
            return (
              <li key={i.id} className="lv-rise flex flex-col rounded-[var(--lv-r-card)] bg-lv-card p-5" style={{ '--i': Math.min(idx, 10) } as React.CSSProperties}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-[17px] font-bold text-lv-text">{i.prenom} {i.nom.toUpperCase()}</h2>
                    <p className="font-mono text-[12px] text-lv-muted">{i.discord_id}</p>
                  </div>
                  <Badge tone={st.tone}>{st.label}</Badge>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
                  <div><dt className="text-lv-muted">Naissance</dt><dd className="font-semibold text-lv-text">{i.dob || 'Non renseignée'}</dd></div>
                  {i.classe && i.classe !== 'À définir' && <div><dt className="text-lv-muted">Classe</dt><dd className="font-semibold text-lv-text">{i.classe}</dd></div>}
                  <div className="min-w-0"><dt className="text-lv-muted">Spécialités</dt><dd className="font-semibold text-lv-text">{i.options?.length ? i.options.join(', ') : 'Aucune'}</dd></div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button onClick={() => copyId(i.discord_id)} className={ghostSm}><Papicon name="paper" size={14} /> Copier l’ID</button>
                  {(i.status === 'accepted' || i.status === 'completed') && (
                    <button onClick={() => setStudent({ id: i.id, discord_id: i.discord_id, prenom: i.prenom, nom: i.nom, dob: i.dob || '', classe: i.classe || '', options: i.options || [] })} className={ghostSm}><Papicon name="pen" size={14} /> Classe et clubs</button>
                  )}
                  {i.status === 'completed' && loginMode === 'password' && (
                    <button onClick={() => setCredentialsFor(i)} className={ghostSm}><Papicon name="lock" size={14} /> Renvoyer des identifiants</button>
                  )}
                  {i.photo && <button onClick={() => openPhoto(i.photo)} className={ghostSm}><Papicon name="gallery" size={14} /> Photo</button>}
                </div>
                <p className="mt-3 flex-1 text-[12px] text-lv-muted">Reçue le {new Date(i.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</p>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-lv-line pt-4">
                  {i.status === 'pending' ? (
                    <>
                      <button onClick={() => handleAction(i.id, 'refused')} disabled={busy} className="btn btn-ghost flex-1 disabled:opacity-50">Refuser</button>
                      <button onClick={() => openAcceptModal(i.id)} disabled={busy} className="btn btn-primary flex-1 disabled:opacity-50">{busy ? <Spinner /> : <Papicon name="check" size={18} />} Accepter</button>
                    </>
                  ) : (
                    <>
                      {i.status === 'accepted' && (
                        <button onClick={() => (loginMode === 'password' ? setCredentialsFor(i) : handleFait(i.id))} disabled={busy} className="btn btn-primary flex-1 whitespace-nowrap disabled:opacity-50" title="Prévient le joueur sur Discord qu’il a été ajouté sur Pronote">
                          {busy ? <Spinner /> : <Papicon name="check" size={18} />} Ajouté sur Pronote
                        </button>
                      )}
                      <button onClick={() => handleDelete(i.id)} disabled={busy} className="btn btn-ghost disabled:opacity-50" aria-label="Supprimer l’inscription">
                        <Papicon name="trash" size={16} /> Supprimer
                      </button>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Modal
        open={acceptModalOpen}
        onClose={() => setAcceptModalOpen(false)}
        title="Accepter l’inscription"
        size="sm"
        footer={<>
          <button onClick={() => setAcceptModalOpen(false)} className="btn btn-ghost">Annuler</button>
          <button onClick={() => selectedInscriptionId && handleAction(selectedInscriptionId, 'accepted', selectedClass)} disabled={!selectedClass} className="btn btn-primary disabled:opacity-50">Accepter</button>
        </>}
      >
        <Field id="ins-class" label="Classe de l’élève" hint="Le joueur est prévenu automatiquement sur Discord.">
          <select id="ins-class" value={selectedClass} onChange={e => setSelectedClass(e.target.value)} className="lv-input">
            <option value="" disabled>Choisir une classe</option>
            {classes.map((c: any) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
        </Field>
      </Modal>

      <StudentDialog
        draft={student}
        classes={namesOf(classes)}
        clubs={clubs}
        onClose={closeStudent}
        onSaved={warning => {
          showResult(student?.id ? 'Élève modifié.' : 'Élève ajouté.', warning)
          if (!student?.id) setFilter('accepted')
          setStudent(null)
          loadData()
        }}
      />

      <Modal
        open={credentialsFor !== null}
        onClose={closeCredentials}
        title="Identifiants Pronote"
        size="sm"
        footer={<>
          <button onClick={closeCredentials} className="btn btn-ghost">Annuler</button>
          <button onClick={() => credentialsFor && handleFait(credentialsFor.id, { login, password })} disabled={!login.trim() || !password.trim() || actionLoading !== null} className="btn btn-primary disabled:opacity-50">{actionLoading ? <Spinner /> : 'Prévenir l’élève'}</button>
        </>}
      >
        <div className="space-y-4">
          {msg?.type === 'error' && <Notice tone="negative">{msg.text}</Notice>}
          <p className="text-[14px] text-lv-text-2">Crée d’abord le compte de {credentialsFor?.prenom} dans Pronote, puis recopie ses accès ici.</p>
          <Field id="cr-login" label="Identifiant"><input id="cr-login" maxLength={100} autoComplete="off" value={login} onChange={e => setLogin(e.target.value)} className="lv-input font-mono" /></Field>
          <Field id="cr-pass" label="Mot de passe provisoire" hint="Chiffré, puis effacé au bout de 7 jours. Tu ne pourras pas le relire ici.">
            <input id="cr-pass" maxLength={100} autoComplete="off" spellCheck={false} value={password} onChange={e => setPassword(e.target.value)} className="lv-input font-mono" />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
