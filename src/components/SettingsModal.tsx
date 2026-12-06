'use client'

import { useState, useEffect, useCallback } from 'react'
import Image from 'next/image'
import { Papicon } from '@/components/icons/Papicon'
import { Modal } from '@/components/ui/Modal'
import { Tabs } from '@/components/ui/Tabs'
import { Switch } from '@/components/ui/Switch'
import { Field } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Badge'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import clsx from 'clsx'

interface SettingsModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'profile' | 'language' | 'notifications' | 'suggestions' | 'bugs'>('profile')
  const [mounted, setMounted] = useState(false)
  const [webEnabled, setWebEnabled] = useState(false)
  const [dmsEnabled, setDmsEnabled] = useState(true)
  const [showPrivacy, setShowPrivacy] = useState(false)
  const [isAdminUser, setIsAdminUser] = useState(false)
  const [dynamicStatsEnabled, setDynamicStatsEnabled] = useState(true)
  const [discordSettings, setDiscordSettings] = useState<Record<string, string>>({})
  
  const [suggestionTitle, setSuggestionTitle] = useState('')
  const [suggestionText, setSuggestionText] = useState('')
  const [bugTitle, setBugTitle] = useState('')
  const [bugText, setBugText] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState('')
  
  const { profile, supabase, refreshProfile } = useAuth()
  const { locale, setLocale, t } = useLanguage()

  useEffect(() => {
    setMounted(true)
  }, [])

  const checkAdminStatus = useCallback(async () => {
    if (!profile) return
    const { data: rolesData } = await supabase.from('user_roles').select('role:roles(name)').eq('user_id', profile.id)
    const isAdmin = (rolesData || []).some((ur: any) => ur.role?.name === 'admin')
    setIsAdminUser(isAdmin)
  }, [profile, supabase])

  const fetchAdminSettings = useCallback(async () => {
    const { data } = await supabase.from('server_settings').select('key, value')
    if (data) {
      const dynStat = data.find(d => d.key === 'global_dynamic_stats')
      if (dynStat) setDynamicStatsEnabled(dynStat.value === true)
      
      const newSettings: Record<string, string> = {}
      for (const row of data) {
        if (typeof row.value === 'string') {
          newSettings[row.key] = row.value
        }
      }
      setDiscordSettings(newSettings)
    }
  }, [supabase])

  useEffect(() => {
    const savedWeb = localStorage.getItem('lunaverse-web-notifications')
    setWebEnabled(savedWeb !== 'false')

    if (profile) {
      setDmsEnabled(profile.notifications_enabled !== false)
      
      // Check if admin
      checkAdminStatus()
      fetchAdminSettings()
    }
  }, [profile, checkAdminStatus, fetchAdminSettings])

  const toggleDynamicStats = async () => {
    const newState = !dynamicStatsEnabled
    setDynamicStatsEnabled(newState)
    await supabase.from('server_settings').upsert({ key: 'global_dynamic_stats', value: newState, updated_at: new Date().toISOString() })
  }

  const toggleDms = async () => {
    const newState = !dmsEnabled
    setDmsEnabled(newState)
    if (profile) {
      const { error } = await supabase
        .from('profiles')
        .update({ notifications_enabled: newState })
        .eq('id', profile.id)
      
      if (!error) refreshProfile()
    }
  }

  const toggleWeb = () => {
    alert("T'as compris");
  }

  const submitFeedback = async (type: 'suggestion' | 'bug') => {
    if ((type === 'suggestion' && (!suggestionTitle || !suggestionText)) ||
        (type === 'bug' && (!bugTitle || !bugText))) {
       setFeedbackMsg('Veuillez remplir tous les champs.')
       setTimeout(() => setFeedbackMsg(''), 3000)
       return
    }

    setIsSubmitting(true)
    setFeedbackMsg('')
    try {
      const payload = type === 'suggestion' 
        ? { type, title: suggestionTitle, description: suggestionText }
        : { type, title: bugTitle, description: bugText };
        
      const res = await fetch('/api/settings/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      if (res.ok) {
        if (type === 'suggestion') {
          setSuggestionTitle('')
          setSuggestionText('')
        } else {
          setBugTitle('')
          setBugText('')
        }
        setFeedbackMsg('✅ Envoyé avec succès !')
      } else {
        setFeedbackMsg('❌ Erreur lors de l\'envoi.')
      }
    } catch (e) {
      console.error(e)
      setFeedbackMsg('❌ Erreur lors de l\'envoi.')
    } finally {
      setIsSubmitting(false)
      setTimeout(() => setFeedbackMsg(''), 4000)
    }
  }



  if (!isOpen || !mounted) return null

  type TabId = typeof activeTab
  const TABS: { id: TabId; label: string; icon: 'user' | 'globe' | 'bell' | 'sparkles' | 'alert-triangle' }[] = [
    { id: 'profile', label: t('settings.general'), icon: 'user' },
    { id: 'language', label: t('settings.language'), icon: 'globe' },
    { id: 'notifications', label: t('settings.notifications'), icon: 'bell' },
    { id: 'suggestions', label: 'Suggestions', icon: 'sparkles' },
    { id: 'bugs', label: 'Signaler un bug', icon: 'alert-triangle' },
  ]

  const feedbackForm = (type: 'suggestion' | 'bug') => {
    const isBug = type === 'bug'
    const title = isBug ? bugTitle : suggestionTitle
    const text = isBug ? bugText : suggestionText
    return (
      <div className="space-y-4">
        <div>
          <h3 className="text-[17px] font-bold text-lv-text">{isBug ? 'Signaler un bug' : 'Boîte à idées'}</h3>
          <p className="mt-1 text-[14px] text-lv-muted">{isBug ? 'Dis-nous ce qui ne marche pas, on corrige.' : 'Une idée pour améliorer LunaVerse ? On lit tout.'}</p>
        </div>
        {feedbackMsg && (
          <p role="status" className="rounded-[14px] bg-lv-card px-4 py-3 text-[14px] font-semibold text-lv-text">{feedbackMsg}</p>
        )}
        <Field id={`${type}-title`} label="Titre">
          <input
            id={`${type}-title`}
            type="text"
            placeholder={isBug ? 'Résumé du problème' : 'Titre de ta suggestion'}
            className="lv-input"
            value={title}
            onChange={e => (isBug ? setBugTitle : setSuggestionTitle)(e.target.value)}
            maxLength={100}
          />
        </Field>
        <Field id={`${type}-text`} label="Détails" hint={`${text.length}/1000`}>
          <textarea
            id={`${type}-text`}
            rows={5}
            placeholder={isBug ? 'Étapes pour reproduire, ce qui s’est passé…' : 'Décris ton idée en détail…'}
            className="lv-input resize-none"
            value={text}
            onChange={e => (isBug ? setBugText : setSuggestionText)(e.target.value)}
            maxLength={1000}
          />
        </Field>
        <button onClick={() => submitFeedback(type)} disabled={isSubmitting} className="btn btn-primary w-full">
          <Papicon name="arrow-right-up" size={18} /> {isSubmitting ? 'Envoi…' : isBug ? 'Envoyer le signalement' : 'Envoyer la suggestion'}
        </button>
      </div>
    )
  }

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      size="lg"
      title={t('settings.title')}
      footer={
        <div className="flex w-full items-center justify-between gap-3 text-[12px] text-lv-muted">
          <button onClick={() => setShowPrivacy(!showPrivacy)} className="min-h-[44px] hover:text-lv-text">Confidentialité</button>
          <span>LunaVerse ENT</span>
        </div>
      }
    >
      <Tabs label="Sections des paramètres" tabs={TABS} value={activeTab} onChange={setActiveTab} className="-mx-1 mb-6 px-1" />

      {showPrivacy && (
        <p className="mb-6 rounded-[16px] bg-lv-card p-4 text-[13px] leading-relaxed text-lv-text-2">
          L’ENT n’utilise que les informations de ton compte Discord (pseudo, avatar, identifiant) et les données du serveur RP. Rien n’est partagé en dehors de LunaVerse.
        </p>
      )}

      {activeTab === 'profile' && (
        <div className="space-y-4">
          <div className="flex items-center gap-4 rounded-[var(--lv-r-card)] bg-lv-card p-5">
            <Image
              src={profile?.avatar_url || 'https://cdn.discordapp.com/embed/avatars/0.png'}
              alt="" width={56} height={56} className="h-14 w-14 rounded-full object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-[18px] font-bold text-lv-text">{profile?.username || 'Utilisateur'}</p>
              <Badge tone="positive" className="mt-1"><Papicon name="check" size={14} /> Vérifié via Discord</Badge>
            </div>
          </div>
          <p className="text-[14px] leading-relaxed text-lv-muted">
            Ton compte est géré par la liaison Discord. Pour changer ton nom ou ton avatar, modifie ton profil Discord : l’ENT se met à jour à la prochaine synchronisation.
          </p>
        </div>
      )}

      {activeTab === 'language' && (
        <div className="space-y-2" role="radiogroup" aria-label={t('settings.language')}>
          {[
            { id: 'fr', name: 'Français', flag: 'fr' },
            { id: 'en', name: 'English', flag: 'gb' },
            { id: 'es', name: 'Español', flag: 'es', disabled: true },
          ].map(lang => {
            const selected = locale === lang.id
            return (
              <button
                key={lang.id}
                role="radio"
                aria-checked={selected}
                disabled={lang.disabled}
                onClick={() => setLocale(lang.id as any)}
                className={clsx(
                  'lv-press flex min-h-[56px] w-full items-center gap-4 rounded-[16px] px-4 text-left',
                  selected ? 'bg-[var(--lv-active)] ring-1 ring-[var(--lv-accent)]' : 'bg-lv-card hover:bg-lv-card-hover',
                  lang.disabled && 'cursor-not-allowed opacity-50'
                )}
              >
                <span className="relative h-5 w-7 overflow-hidden rounded-[4px]">
                  <Image src={`https://flagcdn.com/w40/${lang.flag}.png`} alt="" fill className="object-cover" />
                </span>
                <span className="flex-1 text-[15px] font-semibold text-lv-text">{lang.name}</span>
                {selected && <Papicon name="check" size={20} className="text-lv-accent" />}
                {lang.disabled && <Badge>Bientôt</Badge>}
              </button>
            )
          })}
        </div>
      )}

      {activeTab === 'notifications' && (
        <div className="space-y-3">
          <p className="text-[14px] text-lv-muted">Choisis comment LunaVerse te prévient.</p>
          <Switch checked={webEnabled} onChange={() => toggleWeb()} label="Notifications web" description="Alertes dans le navigateur." />
          <Switch checked={dmsEnabled} onChange={() => toggleDms()} label="Alertes Discord (MP)" description="Le bot t’envoie un message privé." />
        </div>
      )}

      {activeTab === 'suggestions' && feedbackForm('suggestion')}
      {activeTab === 'bugs' && feedbackForm('bug')}
    </Modal>
  )
}
