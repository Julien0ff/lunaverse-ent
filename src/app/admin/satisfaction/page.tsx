'use client'

import { useState, useEffect, useMemo } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Tabs } from '@/components/ui/Tabs'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyBlock } from '@/components/ui/EmptyBlock'
import Link from 'next/link'
import clsx from 'clsx'

export default function SatisfactionListPage() {
  const { t } = useLanguage()
  const [forms, setForms] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'drafts' | 'completed' | 'stats'>('drafts')

  const [showDiscordModal, setShowDiscordModal] = useState(false)
  const [discordChannelId, setDiscordChannelId] = useState('')
  const [discordMessage, setDiscordMessage] = useState('')
  const [publishing, setPublishing] = useState(false)

  const handlePublishDiscord = async () => {
    if (!discordChannelId) return alert('Veuillez entrer un ID de salon Discord.')
    setPublishing(true)
    try {
      const res = await fetch('/api/admin/satisfaction/discord', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelId: discordChannelId, customMessage: discordMessage })
      })
      if (res.ok) {
        alert('✅ Annonce publiée avec succès sur Discord !')
        setShowDiscordModal(false)
        setDiscordMessage('')
        setDiscordChannelId('')
      } else {
        const err = await res.json()
        alert(`❌ Erreur: ${err.error}`)
      }
    } catch (e) {
      alert('Erreur réseau.')
    } finally {
      setPublishing(false)
    }
  }

  const fetchForms = async () => {
    try {
      const res = await fetch('/api/admin/satisfaction')
      if (res.ok) {
        const data = await res.json()
        setForms(data.forms || [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchForms()
  }, [])

  const handleCreate = async () => {
    try {
      const res = await fetch('/api/admin/satisfaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_discord_id: 'pending_selection'
        })
      })
      if (res.ok) {
        const data = await res.json()
        window.location.href = `/admin/satisfaction/${data.form.id}`
      } else {
        const errText = await res.text()
        console.error('[Satisfaction POST 500 Error]', errText)
        alert('Erreur: ' + errText)
      }
    } catch (e) {
      console.error(e)
    }
  }

  const drafts = forms.filter(f => f.status === 'draft')
  const completed = forms.filter(f => f.status === 'completed')

  // Calculate simple stats
  const stats = useMemo(() => {
    if (completed.length === 0) return null
    const total = completed.length
    const avgRegSimp = completed.reduce((acc, f) => acc + (f.q_reg_simplicity || 0), 0) / total
    const avgRegSpeed = completed.reduce((acc, f) => acc + (f.q_reg_speed || 0), 0) / total
    const pcCount = completed.filter(f => f.q_pronote_device === 'PC').length
    const mobileCount = completed.filter(f => f.q_pronote_device === 'Mobile').length
    const pronoteWorked = completed.filter(f => f.q_pronote_worked === true).length
    
    return {
      total,
      avgRegSimp: avgRegSimp.toFixed(1),
      avgRegSpeed: avgRegSpeed.toFixed(1),
      pcPercent: Math.round((pcCount / total) * 100),
      mobilePercent: Math.round((mobileCount / total) * 100),
      pronoteWorkedPercent: Math.round((pronoteWorked / total) * 100)
    }
  }, [completed])

  const who = (f: any) => f.profile?.nickname_rp || f.profile?.username || f.target_username || (f.target_discord_id === 'pending_selection' ? 'Cible à définir' : f.target_discord_id) || 'Nouveau questionnaire'
  const avatar = (f: any) => f.profile?.avatar_url
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={f.profile.avatar_url} alt="" className="h-10 w-10 flex-shrink-0 rounded-full object-cover" />
    : <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[var(--lv-active)] text-[14px] font-bold uppercase text-lv-text-2">{f.target_username?.[0] || f.profile?.username?.[0] || '?'}</span>

  const renderList = (list: any[]) => {
    if (loading) return <div className="space-y-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[68px] rounded-[18px]" />)}</div>
    if (list.length === 0) return <EmptyBlock icon="paper" title="Aucun questionnaire" />
    return (
      <ul className="space-y-2">
        {list.map((f, i) => (
          <li key={f.id} className="lv-rise" style={{ '--i': Math.min(i, 10) } as React.CSSProperties}>
            <Link href={`/admin/satisfaction/${f.id}`} className="lv-press flex min-h-[68px] items-center gap-3 rounded-[18px] bg-lv-card px-4 py-3 hover:bg-lv-card-hover">
              {avatar(f)}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-lv-text">{who(f)}</p>
                <p className="text-[13px] text-lv-muted">Créé le {new Date(f.created_at).toLocaleDateString('fr-FR')}</p>
              </div>
              <Papicon name="chevron-right" size={18} className="text-lv-muted" />
            </Link>
          </li>
        ))}
      </ul>
    )
  }

  const Bar = ({ label, value, max = 100, suffix = '%' }: { label: string; value: number; max?: number; suffix?: string }) => (
    <div>
      <div className="mb-1.5 flex justify-between text-[14px]"><span className="text-lv-text-2">{label}</span><span className="font-bold tabular-nums text-lv-text">{value}{suffix}</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--lv-active)]"><div className="h-full rounded-full bg-[var(--lv-accent)]" style={{ width: `${(value / max) * 100}%` }} /></div>
    </div>
  )
  const written = completed.filter(f => f.q_ent_likes || f.q_ent_improvements || f.q_pronote_exp)

  return (
    <div>
      <PageHeader
        title="Satisfaction"
        subtitle="Recueillir et analyser les retours des utilisateurs."
        actions={<>
          <button onClick={() => setShowDiscordModal(true)} className="btn btn-ghost"><Papicon name="newspaper" size={18} /> Publier sur Discord</button>
          <button onClick={handleCreate} className="btn btn-primary"><Papicon name="plus" size={18} /> Nouveau questionnaire</button>
        </>}
      />
      <Tabs
        label="Questionnaires"
        className="mb-5"
        value={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'drafts', label: 'Brouillons', icon: 'paper', count: drafts.length },
          { id: 'completed', label: 'Terminés', icon: 'check', count: completed.length },
          { id: 'stats', label: 'Statistiques', icon: 'pie' },
        ]}
      />

      {activeTab === 'drafts' && renderList(drafts)}
      {activeTab === 'completed' && renderList(completed)}
      {activeTab === 'stats' && (
        !stats ? <EmptyBlock icon="pie" title="Pas encore assez de réponses" text="Les statistiques apparaissent dès le premier questionnaire terminé." /> : (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Card index={0}>
                <h2 className="mb-4 text-[16px] font-bold text-lv-text">Inscription <span className="font-normal text-lv-muted">· {stats.total} réponse{stats.total > 1 ? 's' : ''}</span></h2>
                <div className="space-y-4">
                  <Bar label="Simplicité" value={parseFloat(stats.avgRegSimp)} max={10} suffix=" / 10" />
                  <Bar label="Accueil sur Discord" value={parseFloat(stats.avgRegSpeed)} max={10} suffix=" / 10" />
                </div>
              </Card>
              <Card index={1}>
                <h2 className="mb-4 text-[16px] font-bold text-lv-text">Pronote</h2>
                <div className="space-y-4">
                  <div>
                    <p className="mb-1.5 text-[14px] text-lv-text-2">Appareil utilisé</p>
                    <div className="flex h-8 overflow-hidden rounded-[10px] bg-[var(--lv-active)] text-[12px] font-bold text-white">
                      {stats.pcPercent > 0 && <div className="flex items-center justify-center bg-[var(--lv-accent)]" style={{ width: `${stats.pcPercent}%` }}>Ordinateur {stats.pcPercent} %</div>}
                      {stats.mobilePercent > 0 && <div className="flex items-center justify-center bg-[#0a1590]" style={{ width: `${stats.mobilePercent}%` }}>Téléphone {stats.mobilePercent} %</div>}
                    </div>
                  </div>
                  <Bar label="La connexion a marché" value={stats.pronoteWorkedPercent} suffix=" %" />
                </div>
              </Card>
            </div>
            <Card index={2}>
              <h2 className="mb-3 text-[16px] font-bold text-lv-text">Derniers retours écrits</h2>
              {written.length === 0 ? <p className="py-4 text-center text-[14px] text-lv-muted">Aucun retour écrit pour le moment.</p> : (
                <ul className="divide-y divide-[var(--lv-line)]">
                  {written.slice(0, 5).map(f => (
                    <li key={f.id} className="py-4 first:pt-0 last:pb-0">
                      <div className="mb-2 flex items-center gap-3">
                        {avatar(f)}
                        <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-lv-text">{f.profile?.nickname_rp || f.profile?.username || f.target_username || 'Anonyme'}</span>
                        <span className="text-[12px] text-lv-muted">{new Date(f.created_at).toLocaleDateString('fr-FR')}</span>
                      </div>
                      <dl className="space-y-2 text-[14px]">
                        {[['Ce qui plaît', f.q_ent_likes], ['À améliorer', f.q_ent_improvements], ['Pronote', f.q_pronote_exp]].filter(([, v]) => v).map(([k, v]) => (
                          <div key={k}><dt className="text-[12px] text-lv-muted">{k}</dt><dd className="text-lv-text-2 [overflow-wrap:anywhere]">« {v} »</dd></div>
                        ))}
                      </dl>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )
      )}

      <Modal
        open={showDiscordModal}
        onClose={() => setShowDiscordModal(false)}
        title="Publier sur Discord"
        footer={<>
          <button onClick={() => setShowDiscordModal(false)} className="btn btn-ghost">Annuler</button>
          <button onClick={handlePublishDiscord} disabled={publishing} className="btn btn-primary disabled:opacity-50">{publishing ? <Spinner /> : 'Envoyer l’annonce'}</button>
        </>}
      >
        <div className="space-y-4">
          <Field id="sat-channel" label="ID du salon Discord">
            <input id="sat-channel" type="text" inputMode="numeric" value={discordChannelId} onChange={e => setDiscordChannelId(e.target.value)} placeholder="123456789012345678" className="lv-input font-mono" />
          </Field>
          <Field id="sat-msg" label="Message (facultatif)" hint="Affiché au-dessus de l’annonce.">
            <textarea id="sat-msg" value={discordMessage} onChange={e => setDiscordMessage(e.target.value)} className="lv-input min-h-[100px]" />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
