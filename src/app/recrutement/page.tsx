'use client'

import { useState, useEffect, useMemo } from 'react'
import Image from 'next/image'
import { Papicon, type PapiconName } from '@/components/icons/Papicon'
import { Modal } from '@/components/ui/Modal'
import { Field } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { Spinner } from '@/components/ui/Spinner'
import Link from 'next/link'
import clsx from 'clsx'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/context/AuthContext'

// Fallback static info for known roles
const ROLE_TEMPLATES: Record<string, any> = {
  'Professeur': {
    icon: 'graduation-hat' as PapiconName,
    description: 'En tant que professeur, vous êtes le cœur de l\'enseignement à LunaVerse. Vous devrez préparer et donner des cours, encadrer les élèves et faire respecter la discipline dans vos classes.',
    requis: ['Maîtrise d\'une ou plusieurs matières (RP)', 'Bonne élocution et pédagogie', 'Patience et autorité naturelle', 'Activité régulière']
  },
  'AED': {
    icon: 'lock' as PapiconName,
    description: 'Les AED sont les garants de la sécurité et du bon fonctionnement de l\'établissement. Vous gérerez les conflits, surveillerez les couloirs et appliquerez les sanctions.',
    requis: ['Sang-froid et fermeté face aux conflits', 'Bonne connaissance du règlement intérieur', 'Capacité à travailler en équipe', 'Impartialité']
  },
  'Infirmier(e)': {
    icon: 'heart' as PapiconName,
    description: 'L\'infirmerie est un lieu de passage fréquent. Vous devrez soigner les petites blessures, gérer les urgences médicales et écouter les élèves dans le besoin.',
    requis: ['Bases du RP Médical / Secourisme', 'Grande écoute et empathie', 'Réactivité en cas d\'accident', 'Respect strict du secret médical']
  },
  'Psychologue': {
    icon: 'text-bubble' as PapiconName,
    description: 'Le/La psychologue de l\'école accompagne les élèves en difficulté (harcèlement, phobie scolaire, problèmes familiaux).',
    requis: ['Maturité et grand sens de l\'écoute', 'Capacité d\'analyse psychologique', 'Bon relationnel avec les jeunes', 'Très bonne orthographe']
  }
}

export default function RecrutementPage() {
  const { profile, ready } = useAuth()
  const [effectifs, setEffectifs] = useState<{ classiques: any[], personnel: any[] }>({ classiques: [], personnel: [] })
  const [rpOptions, setRpOptions] = useState<any[]>([])
  const [loadingEffectifs, setLoadingEffectifs] = useState(true)

  const [myApplication, setMyApplication] = useState<any>(null)
  const [loadingApp, setLoadingApp] = useState(true)

  // Modals / States
  const [selectedRoleToApply, setSelectedRoleToApply] = useState<any>(null)

  // Form states
  const [rpFirstname, setRpFirstname] = useState('')
  const [rpLastname, setRpLastname] = useState('')
  const [motivation, setMotivation] = useState('')
  const [disponibilites, setDisponibilites] = useState('')
  const [selectedMatiere, setSelectedMatiere] = useState<string>('')
  const [cvFile, setCvFile] = useState<File | null>(null)
  
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  // Reschedule states
  const [showRescheduleModal, setShowRescheduleModal] = useState(false)
  const [rescheduleDate, setRescheduleDate] = useState('')
  const [rescheduleReason, setRescheduleReason] = useState('')
  const [isRescheduling, setIsRescheduling] = useState(false)
  const [rescheduleError, setRescheduleError] = useState('')
  const [rescheduleSuccess, setRescheduleSuccess] = useState('')

  useEffect(() => {
    const fetchEffectifs = async () => {
      try {
        const res = await fetch('/api/recrutement/effectifs')
        if (res.ok) {
          const data = await res.json()
          setEffectifs(data.effectifs)
          setRpOptions(data.options || [])
        }
      } catch (e) {
        console.error('Failed to load effectifs', e)
      } finally {
        setLoadingEffectifs(false)
      }
    }
    fetchEffectifs()
  }, [])

  useEffect(() => {
    if (!ready || !profile) {
      setLoadingApp(false)
      return
    }
    const fetchApp = async () => {
      try {
        const res = await fetch('/api/recrutement/my-application')
        if (res.ok) {
          const data = await res.json()
          setMyApplication(data.application || null)
        }
      } catch (e) {
        console.error(e)
      } finally {
        setLoadingApp(false)
      }
    }
    fetchApp()
    
    // Auto-refresh every 10 seconds to update timeline dynamically
    const intervalId = setInterval(fetchApp, 10000)
    return () => clearInterval(intervalId)
  }, [ready, profile])

  const handleLogin = async () => {
    const redirectUrl = `${window.location.origin}/api/auth/callback?next=/recrutement`
    await supabase.auth.signInWithOAuth({
      provider: 'discord',
      options: { redirectTo: redirectUrl }
    })
  }

  const handleSelectRole = (role: any) => {
    setSelectedRoleToApply(role)
    // Reset form
    setSuccessMsg('')
    setErrorMsg('')
    setSelectedMatiere('')
  }

  const toggleMatiere = (mat: string) => {
    setSelectedMatiere(mat)
  }

  const handleSubmit = async (roleId: string) => {
    if (!rpFirstname || !rpLastname) {
      setErrorMsg('Veuillez renseigner votre Prénom et Nom RP.')
      return
    }
    if (roleId === 'Professeur' && !selectedMatiere) {
      setErrorMsg('Veuillez sélectionner au moins une matière.')
      return
    }

    setIsSubmitting(true)
    setErrorMsg('')
    setSuccessMsg('')

    try {
      let cv_url = ''
      if (cvFile) {
        const ext = cvFile.name.split('.').pop()
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`
        const { error: uploadError, data } = await supabase.storage
          .from('cvs')
          .upload(fileName, cvFile)

        if (uploadError) {
          console.error("CV Upload failed", uploadError)
        } else if (data) {
          const { data: publicData } = supabase.storage.from('cvs').getPublicUrl(data.path)
          cv_url = publicData.publicUrl
        }
      }

      const payload = {
        target_role: roleId,
        rp_firstname: rpFirstname,
        rp_lastname: rpLastname,
        motivation,
        disponibilites,
        matieres: selectedMatiere ? [selectedMatiere] : [],
        cv_url
      }

      const res = await fetch('/api/recrutement/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      if (!res.ok) {
        const errorData = await res.json()
        throw new Error(errorData.error || 'Erreur lors de l\'envoi de la candidature.')
      }

      const resData = await res.json()
      setSuccessMsg('Votre candidature a été envoyée avec succès ! L\'équipe administrative vous recontactera très vite.')
      
      setMyApplication(resData.interview)
      
      setRpFirstname('')
      setRpLastname('')
      setMotivation('')
      setDisponibilites('')
      setSelectedMatiere('')
      setCvFile(null)
    } catch (err: any) {
      setErrorMsg(err.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rescheduleDate || !rescheduleReason.trim()) {
      setRescheduleError('Veuillez renseigner une date/heure et le motif de votre indisponibilité.')
      return
    }

    setIsRescheduling(true)
    setRescheduleError('')
    setRescheduleSuccess('')

    try {
      const res = await fetch('/api/recrutement/reschedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request',
          proposed_date: rescheduleDate,
          reason: rescheduleReason.trim()
        })
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Erreur lors de la transmission de la demande.')
      }

      setMyApplication(data.interview)
      setRescheduleSuccess('Votre demande de report a été transmise au staff avec succès !')
      setTimeout(() => {
        setShowRescheduleModal(false)
        setRescheduleSuccess('')
        setRescheduleDate('')
        setRescheduleReason('')
      }, 1500)
    } catch (err: any) {
      setRescheduleError(err.message)
    } finally {
      setIsRescheduling(false)
    }
  }

  const handleCancelReschedule = async () => {
    if (!confirm('Voulez-vous annuler votre demande de report ?')) return
    setIsRescheduling(true)
    try {
      const res = await fetch('/api/recrutement/reschedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel' })
      })
      const data = await res.json()
      if (res.ok && data.interview) {
        setMyApplication(data.interview)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setIsRescheduling(false)
    }
  }

  // Dynamically generate available roles
  const dynamicRoles = useMemo(() => {
    const roles: any[] = []
    
    // Check Professeur
    const hasProf = effectifs.classiques?.some((c: any) => (c.total || c.capacity) > 0 && c.capacity > 0)
    if (hasProf) {
      roles.push({
        id: 'Professeur',
        title: 'Professeur',
        ...ROLE_TEMPLATES['Professeur']
      })
    }

    // Check Personnel
    if (effectifs.personnel) {
      effectifs.personnel.forEach((p: any) => {
        if (p.capacity > 0) {
          const tplName = Object.keys(ROLE_TEMPLATES).find(k => p.name.includes(k) || k.includes(p.name))
          const template = tplName ? ROLE_TEMPLATES[tplName] : {
            icon: 'user' as PapiconName,
            description: `Le poste de ${p.name} est actuellement ouvert au recrutement.`,
            requis: ['Sérieux et motivation', 'Activité régulière']
          }
          roles.push({
            id: p.name,
            title: p.name,
            ...template
          })
        }
      })
    }
    return roles
  }, [effectifs])

  const inApplication = !!(selectedRoleToApply || myApplication)
  const finished = myApplication && ['accepted', 'refused'].includes(myApplication.status)
  const openReschedule = () => {
    setRescheduleDate(''); setRescheduleReason(''); setRescheduleError(''); setRescheduleSuccess('')
    setShowRescheduleModal(true)
  }
  const steps: { label: string; done: boolean; icon: PapiconName; tone?: 'positive' | 'negative' }[] = [
    { label: 'Candidature', done: !!myApplication, icon: 'paper' },
    { label: 'Planification', done: !!myApplication?.scheduled_at, icon: 'calendar' },
    { label: 'Convocation', done: !!myApplication?.vocal_channel_name, icon: 'phone' },
    {
      label: 'Résultat', done: !!finished, icon: 'star',
      tone: myApplication?.status === 'accepted' ? 'positive' : myApplication?.status === 'refused' ? 'negative' : undefined,
    },
  ]
  const choiceClass = (on: boolean) => clsx('lv-press min-h-[40px] rounded-[12px] px-3 text-[14px] font-semibold',
    on ? 'bg-[var(--lv-accent)] text-white' : 'bg-[var(--lv-active)] text-lv-text-2 hover:bg-lv-card-hover hover:text-lv-text')

  return (
    <div className="min-h-[100dvh] bg-lv-bg pb-24 text-lv-text">
      <nav className="sticky top-0 z-50 border-b border-lv-line bg-lv-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Link href="/" className="flex items-center gap-3">
            <Image src="/logo.png" alt="" width={36} height={36} className="rounded-[10px]" />
            <span>
              <span className="block text-[16px] font-bold leading-tight">LunaVerse</span>
              <span className="block text-[12px] text-lv-muted">Recrutement</span>
            </span>
          </Link>
          {ready && profile ? (
            <div className="flex items-center gap-3">
              <span className="hidden text-[13px] text-lv-muted sm:block">Connecté : {profile.username}</span>
              <Link href="/dashboard" className="btn btn-ghost">Aller sur l’ENT</Link>
            </div>
          ) : (
            <button onClick={handleLogin} className="btn btn-primary">Se connecter avec Discord</button>
          )}
        </div>
      </nav>

      <header className="mx-auto max-w-3xl px-4 pb-10 pt-14 text-center">
        {inApplication ? (
          <h1 className="text-[32px] font-extrabold tracking-[-.03em] md:text-[44px]">Votre candidature</h1>
        ) : (
          <h1 className="text-[32px] font-extrabold leading-[1.1] tracking-[-.03em] md:text-[52px]">
            Rejoignez l’équipe <span className="bg-clip-text text-transparent" style={{ backgroundImage: 'linear-gradient(90deg,#a9b4ff,#3346ff)' }}>éducative</span> de LunaVerse
          </h1>
        )}
        <p className="mx-auto mt-4 max-w-xl text-[16px] text-lv-text-2">
          {inApplication ? 'Suivez l’avancement de votre candidature en temps réel.' : 'L’académie recrute. Consultez les postes ouverts et déposez votre candidature.'}
        </p>
      </header>

      <div className="mx-auto max-w-6xl px-4">
        {inApplication ? (
          <div className="mx-auto max-w-3xl rounded-[var(--lv-r-panel)] bg-lv-panel p-5 md:p-8">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[13px] text-lv-muted">Poste</p>
                <h2 className="text-[22px] font-extrabold tracking-[-.02em]">{myApplication?.target_role || selectedRoleToApply?.title}</h2>
              </div>
              {!myApplication && (
                <button onClick={() => setSelectedRoleToApply(null)} className="btn btn-ghost"><Papicon name="arrow-left" size={18} /> Les postes</button>
              )}
            </div>

            {/* Progress */}
            <ol className="mb-8 grid grid-cols-4 gap-2">
              {steps.map(st => (
                <li key={st.label} className="flex flex-col items-center gap-2 text-center">
                  <span className={clsx('flex h-10 w-10 items-center justify-center rounded-full',
                    st.tone === 'positive' ? 'bg-[var(--lv-positive)] text-lv-bg'
                      : st.tone === 'negative' ? 'bg-[var(--lv-negative)] text-lv-bg'
                      : st.done ? 'bg-[var(--lv-accent)] text-white' : 'bg-lv-card text-lv-muted')}>
                    <Papicon name={st.done && !st.tone ? 'check' : st.tone === 'negative' ? 'cross' : st.icon} size={18} />
                  </span>
                  <span className={clsx('text-[12px] font-semibold sm:text-[13px]', st.done ? 'text-lv-text' : 'text-lv-muted')}>{st.label}</span>
                </li>
              ))}
            </ol>

            {!myApplication ? (
              <section className="rounded-[var(--lv-r-card)] bg-lv-card p-5 md:p-6">
                <h3 className="mb-5 text-[18px] font-bold">Formulaire de candidature</h3>
                {!ready || !profile ? (
                  <div className="py-4 text-center">
                    <p className="mb-4 text-[14px] text-lv-muted">Connectez-vous avec Discord pour postuler.</p>
                    <button onClick={handleLogin} className="btn btn-primary">Se connecter avec Discord</button>
                  </div>
                ) : successMsg ? (
                  <p role="status" className="rounded-[14px] bg-[rgba(126,224,168,.12)] px-4 py-3 text-center text-[15px] font-semibold text-lv-positive">{successMsg}</p>
                ) : (
                  <div className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <Field id="rp-first" label="Prénom RP *">
                        <input id="rp-first" type="text" value={rpFirstname} onChange={e => setRpFirstname(e.target.value)} className="lv-input" placeholder="ex. John" />
                      </Field>
                      <Field id="rp-last" label="Nom RP *">
                        <input id="rp-last" type="text" value={rpLastname} onChange={e => setRpLastname(e.target.value)} className="lv-input" placeholder="ex. Doe" />
                      </Field>
                    </div>

                    {selectedRoleToApply?.id === 'Professeur' && (
                      <>
                        <fieldset>
                          <legend className="mb-2 text-[14px] font-semibold text-lv-text-2">Matière souhaitée *</legend>
                          <div className="flex flex-wrap gap-2">
                            {effectifs.classiques?.filter((subj: any) => subj.capacity > 0).map((subj: any) => (
                              <button key={subj.name} type="button" onClick={() => toggleMatiere(subj.name)} aria-pressed={selectedMatiere === subj.name} className={choiceClass(selectedMatiere === subj.name)}>{subj.name}</button>
                            ))}
                            {(!effectifs.classiques || effectifs.classiques.length === 0) && <span className="text-[13px] text-lv-muted">Aucune matière disponible</span>}
                          </div>
                        </fieldset>
                        {rpOptions && rpOptions.length > 0 && (
                          <fieldset>
                            <legend className="mb-2 text-[14px] font-semibold text-lv-text-2">Ou option souhaitée *</legend>
                            <div className="flex flex-wrap gap-2">
                              {rpOptions.filter((opt: any) => opt.capacity > 0).map((opt: any) => {
                                const name = opt.name || opt
                                return <button key={name} type="button" onClick={() => toggleMatiere(name)} aria-pressed={selectedMatiere === name} className={choiceClass(selectedMatiere === name)}>{name}</button>
                              })}
                            </div>
                          </fieldset>
                        )}
                      </>
                    )}

                    <Field id="motivation" label="Lettre de motivation *">
                      <textarea id="motivation" value={motivation} onChange={e => setMotivation(e.target.value)} className="lv-input min-h-[140px] resize-y" placeholder="Expliquez pourquoi ce poste vous intéresse…" />
                    </Field>
                    <Field id="dispo" label="Vos disponibilités *">
                      <input id="dispo" type="text" value={disponibilites} onChange={e => setDisponibilites(e.target.value)} className="lv-input" placeholder="ex. tous les soirs après 20 h" />
                    </Field>
                    <div>
                      <p className="mb-2 text-[14px] font-semibold text-lv-text-2">CV ou ressources (facultatif)</p>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="btn btn-ghost cursor-pointer">
                          <Papicon name="paper" size={18} /> Joindre un fichier
                          <input type="file" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" className="hidden" onChange={e => e.target.files && setCvFile(e.target.files[0])} />
                        </label>
                        {cvFile && <span className="truncate text-[13px] font-semibold text-lv-accent">{cvFile.name}</span>}
                      </div>
                    </div>

                    {errorMsg && <p role="alert" className="text-[14px] font-semibold text-lv-negative">{errorMsg}</p>}
                    <button onClick={() => handleSubmit(selectedRoleToApply?.id)} disabled={isSubmitting} className="btn btn-primary w-full">
                      {isSubmitting ? <Spinner /> : 'Envoyer ma candidature'}
                    </button>
                  </div>
                )}
              </section>
            ) : (
              <div className="space-y-4">
                {finished && (
                  <section className={clsx('rounded-[var(--lv-r-card)] p-5', myApplication.status === 'accepted' ? 'bg-[rgba(126,224,168,.1)]' : 'bg-[rgba(255,138,138,.1)]')}>
                    <h3 className={clsx('text-[18px] font-bold', myApplication.status === 'accepted' ? 'text-lv-positive' : 'text-lv-negative')}>
                      {myApplication.status === 'accepted' ? 'Candidature acceptée !' : 'Candidature refusée'}
                    </h3>
                    <p className="mt-2 text-[14px] text-lv-text-2">
                      {myApplication.status === 'accepted'
                        ? 'Félicitations, vous avez réussi l’entretien et faites désormais partie de l’équipe éducative.'
                        : 'Malheureusement, votre profil n’a pas été retenu cette fois-ci.'}
                    </p>
                  </section>
                )}

                {!finished && (myApplication.vocal_channel_name || myApplication.scheduled_at) && (() => {
                  const rescheduleRequests: any[] = Array.isArray(myApplication.reschedule_requests) ? myApplication.reschedule_requests : []
                  const pendingReschedule = rescheduleRequests.find((r: any) => r.status === 'pending')
                  const latestRefusedReschedule = !pendingReschedule && rescheduleRequests.slice().reverse().find((r: any) => r.status === 'refused')
                  return (
                    <section className="space-y-4 rounded-[var(--lv-r-card)] bg-lv-card p-5 md:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-[18px] font-bold">Convocation à l’oral</h3>
                          <p className="mt-1 text-[14px] text-lv-muted">Votre dossier a été validé : votre entretien est planifié.</p>
                        </div>
                        {myApplication.scheduled_at && <Badge tone="accent">Planifié</Badge>}
                      </div>
                      <div className="grid gap-3 md:grid-cols-2">
                        {myApplication.scheduled_at && (
                          <div className="rounded-[14px] bg-[var(--lv-active)] p-4">
                            <p className="flex items-center gap-1.5 text-[12px] text-lv-muted"><Papicon name="calendar" size={14} /> Date et heure</p>
                            <p className="mt-1 text-[15px] font-semibold capitalize">{new Date(myApplication.scheduled_at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
                            <p className="text-[15px] font-bold text-lv-accent">à {new Date(myApplication.scheduled_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</p>
                          </div>
                        )}
                        <div className="rounded-[14px] bg-[var(--lv-active)] p-4">
                          <p className="flex items-center gap-1.5 text-[12px] text-lv-muted"><Papicon name="phone" size={14} /> Lieu</p>
                          <p className="mt-1 text-[15px] font-semibold">{myApplication.vocal_channel_name ? `#${myApplication.vocal_channel_name}` : 'Salon vocal à définir'}</p>
                          <p className="text-[13px] text-lv-muted">Sur le serveur Discord LunaVerse</p>
                        </div>
                      </div>

                      {pendingReschedule && (
                        <div className="rounded-[14px] bg-[rgba(254,231,92,.08)] p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[14px] font-semibold text-[#FEE75C]">Demande de report en attente de validation</p>
                            <Badge tone="warning">En examen</Badge>
                          </div>
                          <p className="mt-2 text-[14px] text-lv-text-2">Créneau souhaité : <strong className="text-lv-text">{new Date(pendingReschedule.proposed_date).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' })}</strong></p>
                          <p className="mt-2 rounded-[10px] bg-black/25 p-3 text-[13px] italic text-lv-text-2">« {pendingReschedule.reason} »</p>
                          <div className="mt-2 flex justify-end">
                            <button onClick={handleCancelReschedule} disabled={isRescheduling} className="min-h-[44px] text-[13px] font-semibold text-lv-negative hover:underline disabled:opacity-50">Annuler cette demande</button>
                          </div>
                        </div>
                      )}

                      {latestRefusedReschedule && (
                        <div className="rounded-[14px] bg-[rgba(255,138,138,.1)] p-4">
                          <p className="text-[14px] font-semibold text-lv-negative">Votre précédente proposition de date n’a pas été retenue</p>
                          {latestRefusedReschedule.refusal_reason && (
                            <p className="mt-2 rounded-[10px] bg-black/25 p-3 text-[13px] text-lv-text-2"><strong className="text-lv-negative">Motif :</strong> {latestRefusedReschedule.refusal_reason}</p>
                          )}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[13px] text-lv-muted">La convocation initiale reste valable.</span>
                            <button onClick={openReschedule} className="btn btn-primary"><Papicon name="calendar" size={16} /> Proposer une autre date</button>
                          </div>
                        </div>
                      )}

                      {!pendingReschedule && !latestRefusedReschedule && (
                        <div className="flex flex-col gap-3 border-t border-lv-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                          <span className="text-[13px] text-lv-muted">Un empêchement à cette heure-là ?</span>
                          <button onClick={openReschedule} className="btn btn-ghost"><Papicon name="calendar" size={16} /> Proposer une autre date</button>
                        </div>
                      )}
                    </section>
                  )
                })()}

                {!finished && !myApplication.vocal_channel_name && !myApplication.scheduled_at && (
                  <section className="rounded-[var(--lv-r-card)] bg-lv-card p-5">
                    <h3 className="text-[18px] font-bold">Dossier en cours d’analyse</h3>
                    <p className="mt-2 text-[14px] text-lv-text-2">
                      Candidature envoyée le <strong className="text-lv-text">{new Date(myApplication.created_at).toLocaleDateString('fr-FR')}</strong>. L’administration étudie votre profil et vous convoquera à un oral si votre dossier est retenu.
                    </p>
                  </section>
                )}
              </div>
            )}

            {finished && (
              <div className="mt-8 text-center">
                <button onClick={() => setMyApplication(null)} className="btn btn-ghost">Soumettre une autre candidature</button>
              </div>
            )}
          </div>
        ) : (
          <section>
            <h2 className="mb-4 flex items-center gap-2 px-1 text-[13px] font-semibold uppercase tracking-[.08em] text-lv-muted">
              Postes ouverts {loadingEffectifs && <Spinner className="h-3.5 w-3.5" />}
            </h2>
            {loadingEffectifs && dynamicRoles.length === 0 ? (
              <div className="grid gap-4 md:grid-cols-2">{[0, 1].map(i => <Skeleton key={i} className="h-[320px] rounded-[var(--lv-r-card)]" />)}</div>
            ) : dynamicRoles.length === 0 ? (
              <p className="rounded-[var(--lv-r-card)] bg-lv-card px-6 py-12 text-center text-[15px] text-lv-muted">Aucun poste n’est ouvert au recrutement pour le moment.</p>
            ) : (
              <ul className="grid gap-4 md:grid-cols-2">
                {dynamicRoles.map((role, i) => (
                  <li key={role.id} className="lv-rise flex flex-col rounded-[var(--lv-r-card)] bg-lv-card p-5 md:p-6" style={{ '--i': i } as React.CSSProperties}>
                    <div className="flex items-center gap-3">
                      <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[var(--lv-active)] text-lv-accent"><Papicon name={role.icon} size={24} /></span>
                      <div>
                        <h3 className="text-[19px] font-extrabold tracking-[-.02em]">{role.title}</h3>
                        <Badge tone="positive">Poste ouvert</Badge>
                      </div>
                    </div>
                    <p className="mt-4 text-[14px] leading-relaxed text-lv-text-2">{role.description}</p>
                    <h4 className="mb-2 mt-5 text-[13px] font-semibold text-lv-muted">Prérequis</h4>
                    <ul className="space-y-1.5">
                      {role.requis.map((req: string, k: number) => (
                        <li key={k} className="flex items-start gap-2 text-[14px] text-lv-text-2">
                          <Papicon name="check" size={16} className="mt-0.5 flex-shrink-0 text-lv-positive" /> {req}
                        </li>
                      ))}
                    </ul>
                    <button onClick={() => handleSelectRole(role)} className="btn btn-primary mt-6 self-start">Candidater</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      <Modal
        open={showRescheduleModal}
        onClose={() => setShowRescheduleModal(false)}
        title="Proposer une nouvelle date"
        footer={<>
          <button type="button" onClick={() => setShowRescheduleModal(false)} className="btn btn-ghost">Annuler</button>
          <button type="submit" form="reschedule-form" disabled={isRescheduling} className="btn btn-primary disabled:opacity-50">{isRescheduling ? <Spinner /> : 'Envoyer la demande'}</button>
        </>}
      >
        <form id="reschedule-form" onSubmit={handleRescheduleSubmit} className="space-y-4">
          {myApplication?.scheduled_at && (
            <p className="rounded-[12px] bg-[var(--lv-active)] px-3 py-2.5 text-[13px] text-lv-text-2">
              Date prévue : <strong className="text-lv-text">{new Date(myApplication.scheduled_at).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' })}</strong>
            </p>
          )}
          <Field id="rs-date" label="Nouvelle date et heure *" hint="Choisissez un créneau où vous êtes sûr(e) d’être disponible.">
            <input id="rs-date" type="datetime-local" value={rescheduleDate} onChange={e => setRescheduleDate(e.target.value)} min={new Date(Date.now() + 5 * 60000).toISOString().slice(0, 16)} className="lv-input" required />
          </Field>
          <Field id="rs-reason" label="Motif *">
            <textarea id="rs-reason" value={rescheduleReason} onChange={e => setRescheduleReason(e.target.value)} className="lv-input min-h-[110px] resize-y" placeholder="ex. contrainte professionnelle. Indiquez d’autres créneaux si vous en avez." required />
          </Field>
          {rescheduleError && <p role="alert" className="rounded-[12px] bg-[rgba(255,138,138,.12)] px-3 py-2.5 text-[14px] font-semibold text-lv-negative">{rescheduleError}</p>}
          {rescheduleSuccess && <p role="status" className="rounded-[12px] bg-[rgba(126,224,168,.12)] px-3 py-2.5 text-[14px] font-semibold text-lv-positive">{rescheduleSuccess}</p>}
        </form>
      </Modal>
    </div>
  )
}
