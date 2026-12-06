'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/context/AuthContext'
import Image from 'next/image'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import { PageHeader } from '@/components/ui/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyBlock } from '@/components/ui/EmptyBlock'
import { formatEuros } from '@/lib/format'
import clsx from 'clsx'

interface AdminUser {
  id: string; discord_id: string; username: string
  avatar_url: string | null; balance: number; created_at: string
  pronote_id: string | null; nickname_rp?: string
  health: number; hunger: number; thirst: number; fatigue: number; hygiene: number; alcohol: number
  first_connection?: boolean
  roles?: { id: string; name: string }[]
}

export default function AdminUsersPage() {
  const { roles } = useAuth()
  const [loading, setLoading] = useState(true)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [search, setSearch] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [adminInfo, setAdminInfo] = useState<{ canManage: boolean; adminUserIds: string[]; superAdminDiscordIds: string[] }>({ canManage: false, adminUserIds: [], superAdminDiscordIds: [] })
  const [adminFilter, setAdminFilter] = useState(false)
  const [adminTarget, setAdminTarget] = useState<{ user: AdminUser; makeAdmin: boolean } | null>(null)
  const [adminSaving, setAdminSaving] = useState(false)

  useEffect(() => {
    loadUsers()
  }, [])

  const loadUsers = async () => {
    setLoading(true)
    try {
      const r = await fetch('/api/admin/users')
      if (r.ok) {
        const data = await r.json()
        setUsers(data.users || [])
      }
      const a = await fetch('/api/admin/admins')
      if (a.ok) setAdminInfo(await a.json())
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const toggleFirstConnection = async (userId: string, current: boolean) => {
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, first_connection: !current })
      })
      if (res.ok) {
        setUsers(users.map(u => u.id === userId ? { ...u, first_connection: !current } : u))
      }
    } catch (e) {
      console.error(e)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/admin/users?id=${deleteTarget.id}`, { method: 'DELETE' })
      if (res.ok) {
        setUsers(users.filter(u => u.id !== deleteTarget.id))
        setDeleteTarget(null)
      } else {
        const errorData = await res.json().catch(() => ({}))
        alert("Erreur lors de la suppression : " + (errorData.error || 'Erreur réseau/serveur'))
      }
    } catch (e) {
      console.error(e)
      alert("Erreur lors de la requête de suppression.")
    } finally {
      setDeleting(false)
    }
  }

  const isSuperAdmin = (u: AdminUser) => adminInfo.superAdminDiscordIds.includes(u.discord_id)
  const isUserAdmin = (u: AdminUser) => isSuperAdmin(u) || adminInfo.adminUserIds.includes(u.id)

  const confirmAdminChange = async () => {
    if (!adminTarget) return
    const { user: target, makeAdmin } = adminTarget
    setAdminSaving(true)
    try {
      const res = makeAdmin
        ? await fetch('/api/admin/admins', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: target.id }) })
        : await fetch(`/api/admin/admins?userId=${target.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        alert(data.error || 'Erreur serveur')
        return
      }
      if (data.warning) alert(data.warning)
      setAdminTarget(null)
      await loadUsers()
    } catch (e) {
      console.error(e)
      alert('Erreur réseau')
    } finally {
      setAdminSaving(false)
    }
  }

  const handleDownloadPfp = async (e: React.MouseEvent, url: string, username: string) => {
    e.stopPropagation()
    try {
      const response = await fetch(url)
      const blob = await response.blob()
      const downloadUrl = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = downloadUrl
      link.download = `pfp_${username.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.png`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(downloadUrl)
    } catch (error) {
      console.error('Error downloading PFP:', error)
      window.open(url, '_blank') // fallback
    }
  }

  const filteredUsers = users.filter(u => !adminFilter || isUserAdmin(u)).filter(u =>
    u.username.toLowerCase().includes(search.toLowerCase()) ||
    (u.nickname_rp && u.nickname_rp.toLowerCase().includes(search.toLowerCase())) ||
    u.discord_id.includes(search)
  )

  const iconBtn = 'flex h-10 w-10 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover'
  const name = (u: AdminUser) => u.nickname_rp || u.username

  return (
    <div>
      <PageHeader title="Utilisateurs" subtitle={loading ? 'Chargement…' : `${users.length} membre${users.length > 1 ? 's' : ''} inscrit${users.length > 1 ? 's' : ''} sur l’ENT`} />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-md">
          <Papicon name="search" size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lv-muted" />
          <input type="search" placeholder="Pseudo, nom RP ou ID Discord…" aria-label="Rechercher un utilisateur" value={search} onChange={e => setSearch(e.target.value)} className="lv-input !pl-10" />
        </div>
        <button onClick={() => setAdminFilter(f => !f)} aria-pressed={adminFilter}
          className={clsx('lv-chip', adminFilter && '!bg-[var(--lv-accent)] !text-white')}>
          <Papicon name="crown" size={16} /> Admins seulement
        </button>
        {!loading && <span className="text-[13px] text-lv-muted">{filteredUsers.length} affiché{filteredUsers.length > 1 ? 's' : ''}</span>}
      </div>

      {loading ? (
        <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[76px] rounded-[18px]" />)}</div>
      ) : filteredUsers.length === 0 ? (
        <EmptyBlock icon="user" title="Aucun utilisateur trouvé" />
      ) : (
        <ul className="space-y-2">
          {filteredUsers.map((u, i) => (
            <li key={u.id} className="lv-rise flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[18px] bg-lv-card px-4 py-3" style={{ '--i': Math.min(i, 10) } as React.CSSProperties}>
              <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                <div className="group relative flex-shrink-0">
                  {u.avatar_url
                    ? <Image src={u.avatar_url} width={44} height={44} alt="" className="h-11 w-11 rounded-full object-cover" />
                    : <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--lv-active)] text-lv-muted"><Papicon name="user" size={20} /></span>}
                  {u.avatar_url && (
                    <button onClick={e => handleDownloadPfp(e, u.avatar_url!, u.username)} aria-label={`Télécharger l’avatar de ${name(u)}`}
                      className="absolute inset-0 flex items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100">
                      <Papicon name="arrow-left-down" size={18} />
                    </button>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate text-[15px] font-semibold text-lv-text">
                    {name(u)}
                    {isUserAdmin(u) && <Papicon name="crown" size={14} className="flex-shrink-0 text-[#FEE75C]" />}
                  </p>
                  <p className="truncate text-[12px] text-lv-muted">
                    {u.nickname_rp && <>{u.username} · </>}<span className="font-mono">{u.discord_id}</span>
                  </p>
                </div>
              </div>

              <div className="flex min-w-0 flex-[2] basis-64 flex-wrap items-center gap-1.5">
                {u.roles && u.roles.length > 0
                  ? u.roles.map(r => <Badge key={r.id}>{r.name}</Badge>)
                  : <Badge tone="negative">Sans rôle</Badge>}
                <button onClick={() => toggleFirstConnection(u.id, !!u.first_connection)}
                  title={u.first_connection ? 'Cliquer pour lui refaire passer le tutoriel' : 'Cliquer pour valider le tutoriel'}
                  className="rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--lv-accent)]">
                  <Badge tone={u.first_connection ? 'positive' : 'warning'}>{u.first_connection ? 'Tutoriel fait' : 'Tutoriel en cours'}</Badge>
                </button>
              </div>

              <span className="w-28 text-right text-[15px] font-bold tabular-nums text-lv-text">{formatEuros(u.balance ?? 0)}</span>

              <div className="flex items-center">
                {isSuperAdmin(u) ? (
                  <span className="px-2"><Badge tone="accent">Super admin</Badge></span>
                ) : adminInfo.canManage && (
                  <button onClick={() => setAdminTarget({ user: u, makeAdmin: !isUserAdmin(u) })}
                    aria-label={isUserAdmin(u) ? `Retirer ${name(u)} des administrateurs` : `Promouvoir ${name(u)} administrateur`}
                    title={isUserAdmin(u) ? 'Retirer des administrateurs' : 'Promouvoir administrateur'}
                    className={clsx(iconBtn, 'hover:text-[#FEE75C]')}>
                    <Papicon name={isUserAdmin(u) ? 'unlock' : 'crown'} size={18} />
                  </button>
                )}
                <button onClick={() => setDeleteTarget(u)} aria-label={`Supprimer ${name(u)}`} title="Supprimer" className={clsx(iconBtn, 'hover:text-lv-negative')}>
                  <Papicon name="trash" size={18} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={!!adminTarget}
        onClose={() => setAdminTarget(null)}
        title={adminTarget?.makeAdmin ? 'Promouvoir administrateur' : 'Retirer des administrateurs'}
        size="sm"
        footer={<>
          <button onClick={() => setAdminTarget(null)} className="btn btn-ghost">Annuler</button>
          <button onClick={confirmAdminChange} disabled={adminSaving} className="btn btn-primary disabled:opacity-50">{adminSaving ? <Spinner /> : 'Confirmer'}</button>
        </>}
      >
        {adminTarget && (
          <p className="text-[15px] text-lv-text-2">
            {adminTarget.makeAdmin
              ? <>Donner les droits d’administration de l’ENT à <strong className="text-lv-text">{name(adminTarget.user)}</strong> ? Le rôle Discord admin lui sera aussi attribué.</>
              : <>Retirer les droits d’administration à <strong className="text-lv-text">{name(adminTarget.user)}</strong> ? Le rôle Discord admin lui sera aussi retiré.</>}
          </p>
        )}
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Supprimer ce profil ?"
        size="sm"
        footer={<>
          <button onClick={() => setDeleteTarget(null)} className="btn btn-ghost">Annuler</button>
          <button onClick={confirmDelete} disabled={deleting} className="btn btn-error disabled:opacity-50">{deleting ? <Spinner /> : 'Supprimer'}</button>
        </>}
      >
        {deleteTarget && (
          <p className="text-[15px] text-lv-text-2">
            <strong className="text-lv-text">{name(deleteTarget)}</strong> sera supprimé définitivement : son accès et toutes ses données associées. Cette action est irréversible.
          </p>
        )}
      </Modal>
    </div>
  )
}
