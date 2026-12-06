'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
import clsx from 'clsx'
import { supabase } from '@/lib/supabase'

const DISCORD_CONFIG_KEYS = [
  { key: 'salon_annonces_generales', label: 'Salon Annonces Générales (Pronote Infos & Sondages)' },
  { key: 'salon_annonces', label: 'Salon Alertes Pronote / Info-Trafic' },
  { key: 'salon_inscription', label: 'Salon Inscription (Embed)' },
  { key: 'cantine_channel_id', label: 'Salon Cantine (RP)' },
  { key: 'discord_canteen_menu_channel_id', label: 'Salon Menu Cantine' },
  { key: 'social_feed_channel_id', label: 'Salon Réseau Social' }
]

export default function AdminDiscordPage() {
  const [settings, setSettings] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    fetchSettings()
  }, [])

  const fetchSettings = async () => {
    setLoading(true)
    const { data } = await supabase.from('server_settings').select('key, value')
    if (data) {
      const newSettings: Record<string, string> = {}
      for (const row of data) {
        if (typeof row.value === 'string') {
          newSettings[row.key] = row.value
        }
      }
      setSettings(newSettings)
    }
    setLoading(false)
  }

  const showMsg = (type: 'success'|'error', text: string) => {
    setMsg({ type, text })
    setTimeout(() => setMsg(null), 3000)
  }

  const handleChange = (key: string, value: string) => {
    setSettings(prev => ({ ...prev, [key]: value }))
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      for (const key of DISCORD_CONFIG_KEYS) {
        const val = settings[key.key] || ''
        await supabase.from('server_settings').upsert({ 
          key: key.key, 
          value: val, 
          updated_at: new Date().toISOString() 
        })
      }
      showMsg('success', 'Paramètres Discord sauvegardés.')
    } catch (e) {
      showMsg('error', 'Erreur lors de la sauvegarde.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Discord"
        subtitle="Identifiants des salons Discord utilisés par l’ENT."
        actions={<button onClick={handleSave} disabled={saving || loading} className="btn btn-primary">{saving ? <Spinner /> : 'Enregistrer'}</button>}
      />
      {msg && <Notice tone={msg.type === 'success' ? 'positive' : 'negative'} className="mb-4">{msg.text}</Notice>}
      <Card index={0}>
        {loading ? (
          <div className="space-y-4">{DISCORD_CONFIG_KEYS.map(k => <Skeleton key={k.key} className="h-[68px] rounded-[14px]" />)}</div>
        ) : (
          <div className="space-y-4">
            {DISCORD_CONFIG_KEYS.map(conf => (
              <Field key={conf.key} id={`dc-${conf.key}`} label={conf.label}>
                <input id={`dc-${conf.key}`} type="text" inputMode="numeric" placeholder="ID du salon, ex. 123456789012345678"
                  value={settings[conf.key] || ''} onChange={e => handleChange(conf.key, e.target.value)} className="lv-input font-mono" />
              </Field>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
