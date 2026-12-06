'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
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

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><Spinner className="text-lv-accent" /></div>

  return (
    <div className="space-y-6 lv-rise max-w-4xl">
      <div>
        <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text">
Intégration Discord
        </h1>
        <p className="text-lv-muted mt-2">Configurez les identifiants (IDs) des salons Discord utilisés par l'ENT.</p>
      </div>

      {msg && (
        <div className={clsx("p-4 rounded-xl text-sm font-bold flex items-center gap-2", msg.type === 'success' ? "bg-[rgba(126,224,168,.12)] text-lv-positive" : "bg-[rgba(255,138,138,.12)] text-lv-negative")}>
          <Papicon name="alert-circle" size={20} /> {msg.text}
        </div>
      )}

      <div className="p-8 rounded-[40px] bg-white/[0.02] border border-lv-line">
        <div className="space-y-6">
          {DISCORD_CONFIG_KEYS.map((conf) => (
            <div key={conf.key} className="flex flex-col gap-2">
              <label className="text-xs font-bold text-lv-muted uppercase tracking-wider">{conf.label}</label>
              <input 
                type="text" 
                className="lv-input w-full bg-[var(--lv-active)] border-lv-line text-lv-text focus:border-lv-line"
                placeholder="ID du salon (ex: 123456789...)"
                value={settings[conf.key] || ''}
                onChange={(e) => handleChange(conf.key, e.target.value)}
              />
            </div>
          ))}
        </div>
        
        <div className="mt-8 flex justify-end">
          <button 
            onClick={handleSave} 
            disabled={saving} 
            className="btn bg-[var(--lv-accent)] hover:bg-[var(--lv-active)] text-lv-text flex items-center gap-2 px-6 font-bold py-3 rounded-xl"
          >
            {saving ? <Spinner /> : <Papicon name="check" size={20} />}
            Enregistrer les salons
          </button>
        </div>
      </div>
    </div>
  )
}
