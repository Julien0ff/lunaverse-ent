'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { Card } from '@/components/ui/Card'
import { Badge, type Tone } from '@/components/ui/Badge'
import { Field } from '@/components/ui/Field'
import { Skeleton } from '@/components/ui/Skeleton'
import clsx from 'clsx'

export default function AbsencesPage() {
  const { profile, roles } = useAuth()
  const { t } = useLanguage()
  const isAdmin = roles.some(r => r.name === 'admin')
  const [activeTab, setActiveTab] = useState<'declare' | 'history'>('declare')
  const [reason, setReason] = useState('')
  const [duration, setDuration] = useState('')
  const [attachments, setAttachments] = useState('')
  const [absences, setAbsences] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null)

  useEffect(() => {
    if (profile) loadAbsences()
  }, [profile])

  const loadAbsences = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/absences')
      const data = await res.json()
      console.log('[Absences] Loaded data:', data)
      if (data.items) setAbsences(data.items)
    } catch (e) {}
    setLoading(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reason || !duration) return
    setSubmitting(true)
    setMessage(null)
    try {
      const res = await fetch('/api/absences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, duration, attachments })
      })
      const data = await res.json()
      if (res.ok) {
        setMessage({ type: 'success', text: t('absences_page.success') })
        setReason('')
        setDuration('')
        setAttachments('')
        loadAbsences()
        setActiveTab('history')
      } else {
        setMessage({ type: 'error', text: data.error || t('bank_page.error_occurred') })
      }
    } catch (e) {
      setMessage({ type: 'error', text: t('bank_page.connection_error') })
    }
    setSubmitting(false)
  }

  const statusInfo = (status: string): { tone: Tone; text: string } => {
    if (status === 'accepted' || status === 'justified') return { tone: 'positive', text: t('absences_page.validated') }
    if (status === 'refused' || status === 'rejected') return { tone: 'negative', text: t('absences_page.refused') }
    return { tone: 'warning', text: t('absences_page.pending') }
  }

  const mine = absences.filter(a => a.user_id === profile?.id)

  return (
    <div>
      <PageHeader title={t('absences_page.title')} subtitle={t('absences_page.subtitle')} />

      <Tabs
        label="Absences"
        className="mb-5"
        value={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'declare', label: t('absences_page.new_case'), icon: 'plus' },
          { id: 'history', label: 'Historique', icon: 'clock', count: mine.length },
        ]}
      />

      {message && (
        <p role="status" className={clsx('mb-4 rounded-[14px] px-4 py-3 text-[14px] font-semibold',
          message.type === 'success' ? 'bg-[rgba(126,224,168,.12)] text-lv-positive' : 'bg-[rgba(255,138,138,.12)] text-lv-negative')}>
          {message.text}
        </p>
      )}

      {activeTab === 'declare' ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <Card index={0}>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Field id="abs-reason" label={t('absences_page.reason')}>
                <textarea id="abs-reason" placeholder={t('absences_page.reason_placeholder')} className="lv-input min-h-[110px]" required value={reason} onChange={e => setReason(e.target.value)} />
              </Field>
              <Field id="abs-duration" label={t('absences_page.duration')}>
                <input id="abs-duration" type="text" placeholder={t('absences_page.duration_placeholder')} className="lv-input" required value={duration} onChange={e => setDuration(e.target.value)} />
              </Field>
              <Field id="abs-attach" label={t('absences_page.attachments')} hint="Lien vers un justificatif (facultatif).">
                <input id="abs-attach" type="text" placeholder={t('absences_page.attachments_placeholder')} className="lv-input" value={attachments} onChange={e => setAttachments(e.target.value)} />
              </Field>
              <button type="submit" disabled={submitting} className="btn btn-primary w-full text-[15px]">
                <Papicon name="arrow-right-up" size={18} /> {submitting ? t('absences_page.sending') : t('absences_page.submit')}
              </button>
            </form>
          </Card>
          <Card index={1} className="h-fit">
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-lv-text"><Papicon name="info" size={18} className="text-lv-accent" /> {t('absences_page.reminder_title')}</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-lv-text-2">{t('absences_page.reminder_text')}</p>
          </Card>
        </div>
      ) : loading ? (
        <div className="space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[88px] rounded-[18px]" />)}</div>
      ) : mine.length === 0 ? (
        <div className="rounded-[var(--lv-r-card)] bg-lv-card px-6 py-12 text-center">
          <Papicon name="clock" size={32} className="mx-auto text-lv-muted" />
          <p className="mt-3 text-[15px] font-semibold text-lv-text">{t('absences_page.no_absences')}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {mine.map((abs, i) => {
            const st = statusInfo(abs.status)
            return (
              <li key={abs.id} className="lv-rise rounded-[18px] bg-lv-card p-4 md:p-5" style={{ '--i': i } as React.CSSProperties}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold text-lv-text [overflow-wrap:anywhere]">{abs.reason}</p>
                    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-lv-muted">
                      <span className="inline-flex items-center gap-1.5"><Papicon name="clock" size={14} /> {abs.duration}</span>
                      <span className="inline-flex items-center gap-1.5"><Papicon name="calendar" size={14} /> {new Date(abs.created_at).toLocaleDateString('fr-FR')}</span>
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge tone={st.tone}>{st.text}</Badge>
                    {abs.status !== 'pending' && (
                      <span className="text-[12px] text-lv-muted">
                        {abs.reviewer ? `Par ${abs.reviewer.nickname_rp || abs.reviewer.username}` : 'Par l’administration'}
                      </span>
                    )}
                  </div>
                </div>
                {abs.attachments && (
                  <p className="mt-3 flex items-center gap-2 truncate rounded-[12px] bg-[var(--lv-active)] px-3 py-2 text-[13px] text-lv-text-2">
                    <Papicon name="link" size={14} className="flex-shrink-0 text-lv-muted" /> {t('absences_page.attachment_label')} : {abs.attachments}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
