'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import { PageHeader } from '@/components/ui/PageHeader'
import { Field } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
import { EmptyBlock } from '@/components/ui/EmptyBlock'
import Link from 'next/link'
import clsx from 'clsx'

interface Announcement {
  id: string
  type: string
  target_class: string
  subject: string
  teacher_id: string
  replacement_teacher_id: string
  info_status: string
  info_text: string
  status: string
  created_at: string
  start_time?: string
  teacher?: { username: string, nickname_rp: string }
  replacement?: { username: string, nickname_rp: string }
}

interface User {
  id: string
  username: string
  nickname_rp: string
}

interface RpClass {
  name: string
  roleId: string
  channelId: string
}



export default function AdminAnnoncesPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [classes, setClasses] = useState<RpClass[]>([])
  const [subjects, setSubjects] = useState<string[]>([])
  const [salonDiscord, setSalonDiscord] = useState('')
  const [loading, setLoading] = useState(true)
  
  const [showModal, setShowModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [processingId, setProcessingId] = useState<string | null>(null)

  const [formData, setFormData] = useState<Partial<Announcement>>({
    type: 'info',
    target_class: 'all',
    subject: 'MATHÉMATIQUES',
    info_status: 'information',
    teacher_id: '',
    replacement_teacher_id: '',
    info_text: ''
  })

  const [discordChannels, setDiscordChannels] = useState<{id: string, name: string}[]>([])

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    try {
      const [annRes, usrRes, clsRes, chanRes] = await Promise.all([
        fetch('/api/admin/announcements'),
        fetch('/api/admin/users'),
        fetch('/api/admin/classes'),
        fetch('/api/discord/channels')
      ])
      
      if (annRes.ok) {
        const d = await annRes.json()
        setAnnouncements(d.items || [])
        setSalonDiscord(d.salon_annonces || '')
        setSubjects(d.matieres || [])
        if (d.matieres?.length > 0) {
          setFormData(prev => ({...prev, subject: d.matieres[0]}))
        }
      }
      if (usrRes.ok) {
        const u = await usrRes.json()
        setUsers(u.users || [])
      }
      if (clsRes.ok) {
        const c = await clsRes.json()
        setClasses(c.classes || [])
      }
      if (chanRes.ok) {
        const ch = await chanRes.json()
        setDiscordChannels(ch.channels || [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async (e?: React.FormEvent, publishImmediately: boolean = false) => {
    if (e) e.preventDefault()
    
    // Check if channelId is missing for specific class
    if (formData.target_class !== 'all') {
      const cls = classes.find(c => c.name.trim().toLowerCase() === formData.target_class?.trim().toLowerCase())
      if (!cls || !cls.channelId || !cls.channelId.trim()) {
        alert("⚠️ Cette classe n'a pas de salon Discord (Channel ID) configuré dans l'onglet Classes. Rendez-vous dans 'Classes' pour configurer son salon.")
        return
      }
    }

    setSaving(true)
    try {
      const res = await fetch('/api/admin/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, publish: publishImmediately })
      })
      if (res.ok) {
        setShowModal(false)
        fetchData()
      } else {
        const err = await res.json()
        alert(err.error || 'Erreur')
      }
    } catch (e) {
      alert('Erreur réseau')
    } finally {
      setSaving(false)
    }
  }

  const handleAction = async (id: string, action: 'publish' | 'unpublish' | 'delete') => {
    setProcessingId(id)
    try {
      if (action === 'delete') {
        if (!confirm('Voulez-vous supprimer cette annonce ?')) {
          setProcessingId(null)
          return
        }
        await fetch(`/api/admin/announcements?id=${id}`, { method: 'DELETE' })
      } else {
        await fetch('/api/admin/announcements', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, action })
        })
      }
      fetchData()
    } catch (e) {
      console.error(e)
    } finally {
      setProcessingId(null)
    }
  }

  const handleSaveSettings = async () => {
    try {
      await fetch('/api/admin/effectifs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ salon_annonces: salonDiscord })
      })
      alert('✅ Salon sauvegardé')
    } catch (e) {
      alert('❌ Erreur de sauvegarde')
    }
  }

  const KIND: Record<string, { label: string; tone: 'accent' | 'neutral' | 'negative' | 'warning' }> = {
    annonce_cours: { label: 'Nouveau cours', tone: 'accent' },
    information: { label: 'Information', tone: 'neutral' },
    supprime: { label: 'Cours supprimé', tone: 'negative' },
    remplace: { label: 'Cours remplacé', tone: 'warning' },
    retard: { label: 'Professeur en retard', tone: 'warning' },
    deplace: { label: 'Cours déplacé', tone: 'warning' },
  }
  const person = (p?: { username: string; nickname_rp: string }) => p?.nickname_rp || p?.username
  const channelName = (raw: string) => discordChannels.find(c => c.id === raw.replace(/[<#>]/g, ''))?.name
  const targetCls = formData.target_class !== 'all'
    ? classes.find(c => c.name.trim().toLowerCase() === formData.target_class?.trim().toLowerCase())
    : undefined
  const iconBtn = 'flex h-10 w-10 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover disabled:opacity-50'

  return (
    <div>
      <PageHeader
        title="Annonces"
        subtitle="Perturbations et informations de cours, publiées dans le salon Discord de la classe."
        actions={<button onClick={() => setShowModal(true)} className="btn btn-primary"><Papicon name="plus" size={18} /> Nouvelle annonce</button>}
      />

      {loading ? (
        <div className="space-y-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[110px] rounded-[var(--lv-r-card)]" />)}</div>
      ) : announcements.length === 0 ? (
        <EmptyBlock icon="newspaper" title="Aucune annonce" action={<button onClick={() => setShowModal(true)} className="btn btn-primary">Créer une annonce</button>} />
      ) : (
        <ul className="space-y-2">
          {announcements.map((ann, i) => {
            const busy = processingId === ann.id
            const kind = KIND[ann.info_status] ?? { label: ann.info_status, tone: 'neutral' as const }
            return (
              <li key={ann.id} className="lv-rise flex flex-col gap-3 rounded-[var(--lv-r-card)] bg-lv-card p-4 sm:flex-row sm:items-start md:p-5" style={{ '--i': Math.min(i, 10) } as React.CSSProperties}>
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap gap-1.5">
                    <Badge tone={ann.status === 'sent' ? 'positive' : 'neutral'}>{ann.status === 'sent' ? 'Publiée' : 'Brouillon'}</Badge>
                    <Badge tone={kind.tone}>{kind.label}</Badge>
                  </div>
                  <h2 className="text-[16px] font-bold text-lv-text">{ann.subject} <span className="font-medium text-lv-muted">· {ann.target_class === 'all' ? 'Toutes les classes' : ann.target_class}</span></h2>
                  <p className="mt-1 flex flex-wrap gap-x-3 text-[13px] text-lv-text-2">
                    <span>{person(ann.teacher) || 'Aucun professeur'}{ann.info_status === 'remplace' && <> → {person(ann.replacement) || 'inconnu'}</>}</span>
                    {ann.start_time && <span className="text-lv-muted">{new Date(ann.start_time).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>}
                  </p>
                  {ann.info_text && (
                    <p className="mt-2 text-[14px] text-lv-text-2 [overflow-wrap:anywhere]">
                      {ann.info_status === 'annonce_cours' ? <>Salle <strong className="text-lv-text">#{channelName(ann.info_text) || 'salon inconnu'}</strong></> : <>« {ann.info_text} »</>}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 sm:pt-1">
                  {ann.status === 'pending' ? (
                    <button onClick={() => handleAction(ann.id, 'publish')} disabled={busy} className="btn btn-primary disabled:opacity-50">
                      {busy ? <Spinner /> : <Papicon name="arrow-right-up" size={16} />} Publier
                    </button>
                  ) : (
                    <>
                      <button onClick={() => handleAction(ann.id, 'publish')} disabled={busy} className="lv-chip disabled:opacity-50" title="Republier pour mettre à jour le message Discord">
                        {busy ? <Spinner /> : 'Actualiser'}
                      </button>
                      <button onClick={() => handleAction(ann.id, 'unpublish')} disabled={busy} aria-label="Retirer de Discord (repasser en brouillon)" title="Retirer de Discord" className={clsx(iconBtn, 'hover:text-lv-text')}>
                        <Papicon name="archive" size={16} />
                      </button>
                    </>
                  )}
                  <button onClick={() => handleAction(ann.id, 'delete')} disabled={busy} aria-label="Supprimer l’annonce" title="Supprimer" className={clsx(iconBtn, 'hover:text-lv-negative')}>
                    <Papicon name="trash" size={16} />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title="Nouvelle annonce"
        size="lg"
        footer={<>
          <button type="button" onClick={() => setShowModal(false)} className="btn btn-ghost">Annuler</button>
          <button type="button" onClick={e => handleSave(e, false)} disabled={saving} className="btn btn-ghost disabled:opacity-50">{saving ? <Spinner /> : 'Enregistrer en brouillon'}</button>
          <button type="button" onClick={e => handleSave(e, true)} disabled={saving} className="btn btn-primary disabled:opacity-50">{saving ? <Spinner /> : 'Publier sur Discord'}</button>
        </>}
      >
        <form id="annonce-form" onSubmit={e => handleSave(e, false)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="an-class" label="Classe">
              <select id="an-class" value={formData.target_class} onChange={e => setFormData({ ...formData, target_class: e.target.value })} required className="lv-input">
                <option value="all">Toutes les classes</option>
                {classes.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
              </select>
            </Field>
            <Field id="an-kind" label="Type">
              <select id="an-kind" value={formData.info_status} onChange={e => {
                const newStatus = e.target.value
                setFormData({ ...formData, info_status: newStatus, info_text: newStatus === 'annonce_cours' ? '' : formData.info_text })
              }} required className="lv-input">
                <option value="information">Information générale</option>
                <option value="annonce_cours">Nouveau cours</option>
                <option value="supprime">Cours supprimé</option>
                <option value="remplace">Cours remplacé</option>
                <option value="retard">Professeur en retard</option>
                <option value="deplace">Cours déplacé</option>
              </select>
            </Field>
          </div>

          {formData.target_class !== 'all' && (
            !targetCls || !targetCls.channelId || !targetCls.channelId.trim() ? (
              <Notice tone="warning">Cette classe n’a pas encore de salon Discord. Ajoutez-le dans <Link href="/admin/classes" className="underline">Classes</Link>.</Notice>
            ) : (
              <Notice tone="info">Publié dans <strong className="text-lv-text">#{channelName(targetCls.channelId) || targetCls.channelId}</strong></Notice>
            )
          )}

          <Field id="an-subject" label="Matière">
            <select id="an-subject" value={formData.subject} onChange={e => setFormData({ ...formData, subject: e.target.value })} required className="lv-input">
              {subjects.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="an-teacher" label="Professeur">
              <select id="an-teacher" value={formData.teacher_id} onChange={e => setFormData({ ...formData, teacher_id: e.target.value })} className="lv-input">
                <option value="">Aucun</option>
                {users.map(u => <option key={u.id} value={u.id}>{u.nickname_rp || u.username}</option>)}
              </select>
            </Field>
            <Field id="an-when" label="Date et heure">
              <input id="an-when" type="datetime-local" className="lv-input"
                value={formData.start_time ? new Date(new Date(formData.start_time).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}
                onChange={e => setFormData({ ...formData, start_time: e.target.value ? new Date(e.target.value).toISOString() : undefined })} />
            </Field>
          </div>
          {formData.info_status === 'remplace' && (
            <Field id="an-repl" label="Professeur remplaçant">
              <select id="an-repl" value={formData.replacement_teacher_id} onChange={e => setFormData({ ...formData, replacement_teacher_id: e.target.value })} className="lv-input">
                <option value="">Aucun</option>
                {users.map(u => <option key={u.id} value={u.id}>{u.nickname_rp || u.username}</option>)}
              </select>
            </Field>
          )}
          {formData.info_status === 'annonce_cours' ? (
            <Field id="an-room" label="Salle de cours">
              <select id="an-room" value={formData.info_text?.replace(/[<#>]/g, '') || ''} onChange={e => setFormData({ ...formData, info_text: `<#${e.target.value}>` })} required className="lv-input">
                <option value="">Choisir un salon</option>
                {discordChannels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
          ) : (
            <Field id="an-text" label="Précisions">
              <textarea id="an-text" value={formData.info_text} onChange={e => setFormData({ ...formData, info_text: e.target.value })} placeholder="Motif, salle, consignes…" className="lv-input min-h-[90px]" />
            </Field>
          )}
        </form>
      </Modal>
    </div>
  )
}
