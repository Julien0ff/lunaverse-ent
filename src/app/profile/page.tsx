'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import Image from 'next/image'
import { SiTiktok, SiYoutube, SiInstagram } from 'react-icons/si'
import { Papicon, type PapiconName } from '@/components/icons/Papicon'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Field } from '@/components/ui/Field'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatEuros } from '@/lib/format'
import clsx from 'clsx'

interface Stats {
  posts: number; likesReceived: number; purchases: number
  casinoWins: number; totalWon: number; totalLost: number
  partnerName: string | null; coupleSince: string | null
}

interface DiscordStatus { label: string; color: string }

/**
 * Resolves a Discord presence status to a human-readable label + color.
 * The `discord_status` column is updated by the bot via presenceUpdate events.
 * Requires: profiles table to have `discord_status VARCHAR` column.
 */
function resolveStatus(s: string | null | undefined, t: (key: string) => string): DiscordStatus {
  switch (s) {
    case 'online': return { label: t('profile.status.online'), color: '#7ee0a8' }
    case 'idle': return { label: t('profile.status.idle'), color: '#FEE75C' }
    case 'dnd': return { label: t('profile.status.dnd'), color: '#ff8a8a' }
    default: return { label: t('profile.status.offline'), color: '#8b8c99' }
  }
}

export default function ProfilePage() {
  const { profile, roles, user } = useAuth()
  const { t, locale } = useLanguage()
  const [stats, setStats] = useState<Stats>({
    posts: 0, likesReceived: 0, purchases: 0, casinoWins: 0, totalWon: 0, totalLost: 0,
    partnerName: null, coupleSince: null
  })
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [editBio, setEditBio] = useState('')
  const [editSocials, setEditSocials] = useState({
    youtube: '', instagram: '', tiktok: '', website: ''
  })
  const [editBanner, setEditBanner] = useState('')
  const [saving, setSaving] = useState(false)

  // Discord status from DB (updated by bot presenceUpdate)
  const status = resolveStatus((profile as any)?.discord_status, t)

  useEffect(() => {
    if (!profile) return
    const p = profile as any
    fetch('/api/profile/stats')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) setStats(d) })
      .finally(() => setLoading(false))

    setEditBio(p.bio || '')
    setEditBanner(p.banner_url || '')
    setEditSocials({
      youtube: p.youtube_url || '',
      instagram: p.instagram_url || '',
      tiktok: p.tiktok_url || '',
      website: p.website_url || ''
    })
  }, [profile])

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/profile/update', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bio: editBio,
          banner_url: editBanner,
          youtube_url: editSocials.youtube,
          instagram_url: editSocials.instagram,
          tiktok_url: editSocials.tiktok,
          website_url: editSocials.website
        })
      })
      if (res.ok) {
        setEditing(false)
        window.location.reload()
      }
    } catch (e) {}
    setSaving(false)
  }

  const dateLocale = locale === 'fr' ? 'fr-FR' : 'en-US'
  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString(dateLocale, { month: 'long', year: 'numeric' })
    : user?.created_at
      ? new Date(user.created_at).toLocaleDateString(dateLocale, { month: 'long', year: 'numeric' })
      : null

  const p = profile as any
  const banner: string | undefined = p?.banner_url
  const bannerStyle = banner
    ? (banner.startsWith('linear-gradient') ? { background: banner } : { background: `url(${banner}) center/cover no-repeat` })
    : { background: 'var(--lv-gradient)' }

  const kindBadges = [
    roles.some(r => r.name.toLowerCase().includes('élève') || r.name.toLowerCase().includes('eleve')) && 'Élève',
    roles.some(r => r.name.toLowerCase().includes('prof')) && 'Professeur',
    roles.some(r => r.name === 'Admin' || r.name.toLowerCase().includes('direction')) &&
      (roles.some(r => r.name.toLowerCase().includes('direction')) ? 'Direction' : t('profile.staff')),
  ].filter(Boolean) as string[]

  const SURVIVAL: { label: string; value: number; icon: PapiconName }[] = [
    { label: 'Faim', value: p?.hunger ?? 100, icon: 'cutlery' },
    { label: 'Soif', value: p?.thirst ?? 100, icon: 'sparkles' },
    { label: 'Fatigue', value: p?.fatigue ?? 100, icon: 'moon' },
    { label: 'Hygiène', value: p?.hygiene ?? 100, icon: 'sun' },
    { label: 'Santé', value: p?.health ?? 100, icon: 'heart' },
  ]

  const STATS: { label: string; value: string | number; icon: PapiconName }[] = [
    { label: t('profile.stats.posts'), value: stats.posts, icon: 'text-bubble' },
    { label: t('profile.stats.purchases'), value: stats.purchases, icon: 'card' },
    { label: t('profile.stats.casino_wins'), value: stats.casinoWins, icon: 'sparkles' },
    { label: t('profile.stats.total_won'), value: formatEuros(stats.totalWon), icon: 'crown' },
  ]

  const SOCIALS = [
    { key: 'youtube', url: p?.youtube_url, label: 'YouTube', icon: <SiYoutube className="h-4 w-4" /> },
    { key: 'instagram', url: p?.instagram_url, label: 'Instagram', icon: <SiInstagram className="h-4 w-4" /> },
    { key: 'tiktok', url: p?.tiktok_url, label: 'TikTok', icon: <SiTiktok className="h-4 w-4" /> },
    { key: 'website', url: p?.website_url, label: 'Site web', icon: <Papicon name="link" size={16} /> },
  ]

  const salaryRoles = roles.filter(r => (r as any).salary_amount > 0)
  const pocketRoles = roles.filter(r => (r as any).pocket_money > 0)
  const nextPayment = (() => {
    if (!p?.last_salary) return t('profile.available')
    const next = new Date(p.last_salary)
    next.setDate(next.getDate() + 7)
    return next > new Date() ? next.toLocaleDateString(dateLocale, { weekday: 'long', day: 'numeric', month: 'short' }) : t('profile.available')
  })()

  return (
    <div>
      <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />

      {/* Identity */}
      <section className="lv-rise overflow-hidden rounded-[var(--lv-r-card)] bg-lv-card">
        <div className="h-28 md:h-40" style={bannerStyle} />
        <div className="flex flex-col gap-5 px-5 pb-6 md:flex-row md:items-end md:px-7">
          <div className="relative -mt-12 h-24 w-24 flex-shrink-0 overflow-hidden rounded-[24px] ring-4 ring-[var(--lv-card)] md:-mt-14 md:h-28 md:w-28">
            <Image src={profile?.avatar_url || 'https://cdn.discordapp.com/embed/avatars/0.png'} alt="" fill sizes="112px" className="object-cover" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[26px] font-extrabold tracking-[-.03em] text-lv-text [overflow-wrap:anywhere]">{profile?.username || '…'}</h2>
              {kindBadges.map(b => <Badge key={b} tone="accent">{b}</Badge>)}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-lv-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: status.color }} /> {status.label}
              </span>
              {p?.nickname_rp && <span>{t('profile.rp_identity')} <strong className="text-lv-text-2">{p.nickname_rp}</strong></span>}
              {stats.partnerName && <span>{t('profile.in_relationship')} <strong className="text-lv-text-2">{stats.partnerName}</strong></span>}
              {memberSince && <span>{t('profile.member_since').replace('{date}', memberSince)}</span>}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {roles.length > 0 ? roles.map(role => (
                <span key={role.id} className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--lv-active)] px-2 py-0.5 text-[12px] font-semibold text-lv-text-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: role.color || 'var(--lv-accent)' }} />
                  {role.name}
                </span>
              )) : <Badge>{t('profile.no_role')}</Badge>}
            </div>
          </div>
          <div className="rounded-[18px] bg-[var(--lv-active)] px-5 py-4 md:text-right">
            <p className="text-[12px] font-semibold text-lv-muted">{t('profile.balance_card')}</p>
            <p className="text-[26px] font-extrabold tracking-[-.04em] text-lv-text">{formatEuros(profile?.balance ?? 0)}</p>
          </div>
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {/* Survival */}
        <Card index={1} className="lg:col-span-2">
          <h3 className="mb-4 text-[15px] font-bold text-lv-text">État physique</h3>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {SURVIVAL.map(stat => {
              const v = Math.max(0, Math.min(100, stat.value))
              const low = v <= 20
              return (
                <li key={stat.label}>
                  <div className="mb-1.5 flex items-center justify-between text-[13px]">
                    <span className="flex items-center gap-1.5 text-lv-text-2"><Papicon name={stat.icon} size={16} className="text-lv-muted" /> {stat.label}</span>
                    <span className={low ? 'font-bold text-lv-negative' : 'font-semibold text-lv-text'}>{v}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--lv-active)]" role="meter" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={stat.label}>
                    <div className="h-full rounded-full" style={{ width: `${v}%`, background: low ? 'var(--lv-negative)' : 'var(--lv-gradient)' }} />
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>

        {/* Income */}
        <Card index={2}>
          <h3 className="mb-4 text-[15px] font-bold text-lv-text">{t('profile.weekly_income')}</h3>
          {salaryRoles.length + pocketRoles.length > 0 ? (
            <>
              <ul className="space-y-2 text-[14px]">
                {salaryRoles.map(r => (
                  <li key={r.id + 'sal'} className="flex items-center justify-between gap-3">
                    <span className="truncate text-lv-text-2">{t('profile.salary').replace('{role}', r.name)}</span>
                    <span className="font-bold text-lv-positive">{formatEuros((r as any).salary_amount)}</span>
                  </li>
                ))}
                {pocketRoles.map(r => (
                  <li key={r.id + 'pock'} className="flex items-center justify-between gap-3">
                    <span className="truncate text-lv-text-2">{t('profile.pocket_money').replace('{role}', r.name)}</span>
                    <span className="font-bold text-lv-positive">{formatEuros((r as any).pocket_money)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-lv-line pt-3 text-[13px] text-lv-muted">
                {t('profile.next_payment')} : <strong className="capitalize text-lv-text">{nextPayment}</strong>
              </p>
            </>
          ) : (
            <p className="text-[14px] text-lv-muted">Aucun revenu hebdomadaire pour tes rôles.</p>
          )}
        </Card>
      </div>

      {/* Stats */}
      <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
        {STATS.map((stat, i) => (
          <Card key={stat.label} index={3 + i}>
            <Papicon name={stat.icon} size={20} className="text-lv-accent" />
            <p className="mt-3 text-[24px] font-extrabold tracking-[-.03em] text-lv-text">
              {loading ? <Skeleton className="h-7 w-14" /> : stat.value}
            </p>
            <p className="text-[13px] text-lv-muted">{stat.label}</p>
          </Card>
        ))}
      </div>

      {/* Bio, socials, banner */}
      <Card index={7} className="mt-4">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-[15px] font-bold text-lv-text">{t('profile.bio_socials')}</h3>
          <div className="flex gap-2">
            {editing && (
              <button onClick={() => setEditing(false)} className="btn btn-ghost" disabled={saving}>Annuler</button>
            )}
            <button
              onClick={() => (editing ? handleSave() : setEditing(true))}
              disabled={saving}
              className={clsx('btn', editing ? 'btn-primary' : 'btn-ghost')}
            >
              <Papicon name={editing ? 'check' : 'pen'} size={16} />
              {editing ? (saving ? t('profile.saving') : t('profile.save')) : t('profile.edit')}
            </button>
          </div>
        </div>

        {editing ? (
          <div className="space-y-5">
            <div>
              <p className="mb-2 text-[13px] font-semibold text-lv-text-2">Bannière</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
                {[
                  { id: 'lv', type: 'gradient', value: 'linear-gradient(135deg, #000044 0%, #0a1590 55%, #3346ff 100%)', label: 'LunaVerse' },
                  { id: 'grad1', type: 'gradient', value: 'linear-gradient(90deg, #5865F2, #9333EA)', label: 'Blurple' },
                  { id: 'grad2', type: 'gradient', value: 'linear-gradient(90deg, #ED4245, #FEE75C)', label: 'Fire' },
                  { id: 'grad3', type: 'gradient', value: 'linear-gradient(90deg, #2DD4BF, #5865F2)', label: 'Ocean' },
                  { id: 'grad4', type: 'gradient', value: 'linear-gradient(90deg, #18191C, #2C2F33)', label: 'Dark' },
                  { id: 'fox2', type: 'image', value: '/banners/fox_2.jpg', label: 'Renard' },
                ].map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => setEditBanner(opt.value)}
                    aria-pressed={editBanner === opt.value}
                    className={clsx('lv-press relative h-14 overflow-hidden rounded-[12px]', editBanner === opt.value ? 'ring-2 ring-white' : 'opacity-75 hover:opacity-100')}
                    style={{ background: opt.type === 'gradient' ? opt.value : `url(${opt.value}) center/cover` }}
                  >
                    <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-semibold text-white">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <Field id="bio" label={t('profile.bio_label')}>
              <textarea id="bio" className="lv-input min-h-[100px]" placeholder={t('profile.bio_placeholder')} value={editBio} onChange={e => setEditBio(e.target.value)} />
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              {SOCIALS.map(social => (
                <Field key={social.key} id={`social-${social.key}`} label={social.label}>
                  <input
                    id={`social-${social.key}`}
                    type="url"
                    className="lv-input"
                    placeholder="https://…"
                    value={(editSocials as any)[social.key]}
                    onChange={e => setEditSocials(prev => ({ ...prev, [social.key]: e.target.value }))}
                  />
                </Field>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6 md:flex-row">
            <p className="flex-1 whitespace-pre-wrap text-[14px] leading-relaxed text-lv-text-2 [overflow-wrap:anywhere]">
              {p?.bio || <span className="text-lv-muted">{t('profile.no_bio')}</span>}
            </p>
            <div className="w-full space-y-1 md:w-64">
              {SOCIALS.filter(s => s.url).map(social => (
                <a key={social.key} href={social.url} target="_blank" rel="noopener noreferrer"
                  className="lv-press flex min-h-[44px] items-center gap-3 rounded-[12px] px-3 text-[14px] font-semibold text-lv-text hover:bg-[var(--lv-active)]">
                  <span className="text-lv-muted">{social.icon}</span>
                  <span className="flex-1">{social.label}</span>
                  <Papicon name="external-link" size={14} className="text-lv-muted" />
                </a>
              ))}
              {!SOCIALS.some(s => s.url) && <p className="text-[13px] text-lv-muted">{t('profile.no_socials')}</p>}
            </div>
          </div>
        )}
      </Card>

      {/* Discord */}
      <Card index={8} className="mt-4">
        <h3 className="mb-4 text-[15px] font-bold text-lv-text">{t('profile.discord_info')}</h3>
        <dl className="grid gap-3 md:grid-cols-3">
          {[
            { label: t('profile.username'), value: profile?.username },
            { label: t('profile.discord_id'), value: profile?.discord_id },
            { label: t('profile.last_activity'), value: p?.updated_at ? new Date(p.updated_at).toLocaleString(dateLocale) : t('profile.today') },
          ].map(info => (
            <div key={info.label} className="rounded-[14px] bg-[var(--lv-active)] px-4 py-3">
              <dt className="text-[12px] text-lv-muted">{info.label}</dt>
              <dd className="truncate text-[14px] font-semibold text-lv-text">{info.value || '—'}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  )
}
