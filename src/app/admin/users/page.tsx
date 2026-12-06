'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/context/AuthContext'
import Image from 'next/image'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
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

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><Spinner className="text-lv-accent" /></div>

  return (
    <>
    <div className="space-y-8 lv-rise">
      {/* Header Premium */}
      <div>
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="flex items-center gap-5">
            <div>
              <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text">Utilisateurs</h1>
              <p className="text-lv-muted font-medium mt-1">Supervision globale des citoyens de l'ENT.</p>
            </div>
          </div>
          
          <div className="flex items-center gap-3 w-full md:w-auto">
          <button
            onClick={() => setAdminFilter(f => !f)}
            className={clsx(
 "flex items-center gap-2 px-4 py-3 rounded-[18px] text-xs font-bold uppercase tracking-[.06em] border transition-all flex-shrink-0",
 adminFilter ? "bg-[rgba(254,231,92,.1)] text-[#FEE75C] border-transparent" : "bg-lv-bg/60 text-lv-muted border-lv-line hover:text-lv-text"
 )}
            title="Afficher uniquement les administrateurs"
          >
            <Papicon name="crown" size={16} /> Admins
          </button>
          <div className="flex items-center w-full md:w-auto bg-lv-bg/60 border border-lv-line rounded-[18px] p-2 shadow-inner focus-within:border-lv-line focus-within:ring-1 focus-within:ring-discord-blurple/50 transition-all">
            <Papicon name="search" size={20} className="text-lv-muted ml-3 flex-shrink-0" />
            <input
              type="text"
              placeholder="Rechercher (Nom, Pseudo RP, ID)..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="bg-transparent border-none text-lv-text text-sm focus:outline-none px-3 py-2 w-full md:w-64 placeholder-white/20 font-medium"
            />
            <div className="bg-[var(--lv-active)] text-xs font-bold px-2 py-1 rounded-lg text-lv-muted ml-2">
              {filteredUsers.length}
            </div>
          </div>
          </div>
        </div>
      </div>

      <div className="bg-lv-bg/60 border border-lv-line rounded-[2rem] overflow-hidden ">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-lv-line bg-lv-bg/60">
                <th className="py-5 px-6 text-xs font-bold text-lv-muted uppercase tracking-[0.2em]">Citoyen</th>
                <th className="py-5 px-6 text-xs font-bold text-lv-muted uppercase tracking-[0.2em] text-right">Patrimoine</th>
                <th className="py-5 px-6 text-xs font-bold text-lv-muted uppercase tracking-[0.2em] text-center">Statut RP / Accès</th>
                <th className="py-5 px-6 text-xs font-bold text-lv-muted uppercase tracking-[0.2em] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-16 text-center">
                    <div className="w-16 h-16 rounded-full bg-[var(--lv-active)] flex items-center justify-center mx-auto mb-4">
                      <Papicon name="user" size={32} className="text-lv-muted" />
                    </div>
                    <p className="text-lv-muted font-bold">Aucun citoyen trouvé.</p>
                  </td>
                </tr>
              ) : (
                filteredUsers.map(u => (
                  <tr key={u.id} className="hover:bg-[var(--lv-active)] transition-colors group">
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-4">
                        <div className="relative group/avatar">
                          {u.avatar_url ? (
                            <Image src={u.avatar_url} width={48} height={48} alt="" className="rounded-[18px] border border-lv-line shadow-sm transition-transform group-hover/avatar:scale-105" />
                          ) : (
                            <div className="w-12 h-12 rounded-[18px] bg-[var(--lv-active)] flex items-center justify-center border border-lv-line">
                              <Papicon name="user" size={24} className="text-lv-text/50" />
                            </div>
                          )}
                          {!u.first_connection && (
                            <div className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-[rgba(255,138,138,.16)] rounded-full border-[3px] border-[#121316] shadow-sm animate-pulse" title="Tutoriel non terminé" />
                          )}
                          
                          {/* PFP Download Button */}
                          {u.avatar_url && (
                            <button
                              onClick={(e) => handleDownloadPfp(e, u.avatar_url!, u.username)}
                              className="absolute inset-0 bg-lv-bg/60 rounded-[18px] flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-opacity backdrop-blur-sm"
                              title="Télécharger l'avatar"
                            >
                              <Papicon name="arrow-left-down" size={20} className="text-lv-text" />
                            </button>
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-lv-text text-base tracking-tight">{u.nickname_rp || u.username}</p>
                          <div className="flex gap-2 items-center mt-1">
                            <span className="text-[10px] font-mono font-medium text-lv-muted bg-lv-bg/60 px-2 py-0.5 rounded border border-lv-line">{u.discord_id}</span>
                            {u.nickname_rp && <span className="text-[10px] font-bold text-lv-muted/80 bg-[var(--lv-active)] px-2 py-0.5 rounded uppercase tracking-wider">{u.username}</span>}
                          </div>
                        </div>
                      </div>
                    </td>
                    
                    <td className="py-4 px-6 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5 font-mono text-lg font-bold text-lv-positive">
                        {u.balance?.toLocaleString()} <span className="text-sm">€</span>
                      </div>
                    </td>
                    
                    <td className="py-4 px-6">
                      <div className="flex flex-col items-center gap-3">
                        <div className="flex flex-wrap gap-1.5 justify-center">
                          {u.roles && u.roles.length > 0 ? (
                            u.roles.map(r => (
                              <span key={r.id} className="text-[10px] uppercase font-bold tracking-[0.15em] px-2.5 py-1 rounded-lg bg-[var(--lv-active)] text-lv-accent border border-lv-line shadow-inner">
                                {r.name}
                              </span>
                            ))
                          ) : (
                            <span className="text-[10px] uppercase font-bold tracking-[0.15em] px-2.5 py-1 rounded-lg bg-[rgba(254,231,92,.1)] text-[#FEE75C] border border-transparent flex items-center justify-center gap-1.5">
                              <Papicon name="alert-circle" size={12} /> SANS RÔLE
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => toggleFirstConnection(u.id, !!u.first_connection)}
                          className={clsx(
 "text-[10px] uppercase font-bold tracking-[.06em] px-3 py-1.5 rounded-lg transition-all shadow-sm border",
 u.first_connection 
 ? "bg-[rgba(126,224,168,.12)] text-lv-positive border-transparent hover:bg-[rgba(126,224,168,.12)]" 
 : "bg-[rgba(255,138,138,.12)] text-lv-negative border-transparent hover:bg-[rgba(255,138,138,.12)]"
 )}
                          title={u.first_connection ? 'Cliquer pour forcer le tutoriel' : 'Cliquer pour valider le tutoriel'}
                        >
                          {u.first_connection ? 'CITOYEN ACTIF' : 'NOUVEAU (TUTO)'}
                        </button>
                      </div>
                    </td>
                    <td className="py-4 px-6 text-right">
                      <div className="inline-flex items-center gap-2">
                      {isSuperAdmin(u) ? (
                        <span className="text-[10px] uppercase font-bold tracking-[.06em] px-2.5 py-1.5 rounded-lg bg-[rgba(254,231,92,.1)] text-[#FEE75C] border border-transparent" title="Défini par ADMIN_DISCORD_IDS">
                          Super admin
                        </span>
                      ) : adminInfo.canManage && (
                        <button
                          onClick={() => setAdminTarget({ user: u, makeAdmin: !isUserAdmin(u) })}
                          className={clsx(
 "p-2 rounded-xl bg-[var(--lv-active)] transition-all",
 isUserAdmin(u)
 ? "text-[#FEE75C] hover:bg-[rgba(255,138,138,.12)] hover:text-lv-negative"
 : "text-lv-muted hover:bg-[rgba(254,231,92,.1)] hover:text-[#FEE75C]"
 )}
                          title={isUserAdmin(u) ? 'Retirer des administrateurs' : 'Promouvoir administrateur'}
                        >
                          {isUserAdmin(u) ? <Papicon name="unlock" size={20} /> : <Papicon name="crown" size={20} />}
                        </button>
                      )}
                      <button
                        onClick={() => setDeleteTarget(u)}
                        className="p-2 rounded-xl bg-[var(--lv-active)] hover:bg-[rgba(255,138,138,.12)] text-lv-muted hover:text-lv-negative transition-all"
                        title="Supprimer le citoyen"
                      >
                        <Papicon name="trash" size={20} />
                      </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>

      {/* Admin Change Confirmation Modal */}
      {adminTarget && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#2B2D31] rounded-[18px] w-full max-w-md p-6 border border-transparent">
            <h3 className="text-xl font-bold text-lv-text mb-2 flex items-center gap-2">
              {adminTarget.makeAdmin ? <Papicon name="crown" size={24} className="text-[#FEE75C]" /> : <Papicon name="unlock" size={24} className="text-lv-negative" />}
              {adminTarget.makeAdmin ? 'Promouvoir administrateur' : 'Retirer des administrateurs'}
            </h3>
            <p className="text-lv-muted mb-6">
              {adminTarget.makeAdmin
                ? <>Donner les droits d'administration de l'ENT à <span className="text-lv-text font-bold">{adminTarget.user.nickname_rp || adminTarget.user.username}</span> ? Le rôle Discord admin lui sera aussi attribué.</>
                : <>Retirer les droits d'administration à <span className="text-lv-text font-bold">{adminTarget.user.nickname_rp || adminTarget.user.username}</span> ? Le rôle Discord admin lui sera aussi retiré.</>}
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setAdminTarget(null)}
                className="px-4 py-2 rounded-xl text-lv-text font-bold hover:bg-[var(--lv-active)] transition-colors"
              >
                Annuler
              </button>
              <button
                onClick={confirmAdminChange}
                disabled={adminSaving}
                className={clsx(
 "px-6 py-2 rounded-xl text-lv-text font-bold transition-all disabled:opacity-50",
 adminTarget.makeAdmin ? "bg-[#FEE75C] hover:bg-[#FEE75C]" : "bg-[rgba(255,138,138,.16)] hover:bg-[rgba(255,138,138,.12)]"
 )}
              >
                {adminSaving ? <Spinner /> : 'Confirmer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#2B2D31] rounded-[18px] w-full max-w-md p-6 border border-transparent">
            <h3 className="text-xl font-bold text-lv-text mb-2 flex items-center gap-2">
              <Papicon name="alert-circle" size={24} className="text-lv-negative" />
              Suppression de profil
            </h3>
            <p className="text-lv-muted mb-6">
              Êtes-vous sûr de vouloir supprimer définitivement le citoyen <span className="text-lv-text font-bold">{deleteTarget.nickname_rp || deleteTarget.username}</span> ? Cette action détruira l'accès Auth Supabase ainsi que toutes les données associées.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-lv-text font-bold hover:bg-[var(--lv-active)] transition-colors"
              >
                Annuler
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="px-6 py-2 rounded-xl bg-[rgba(255,138,138,.16)] hover:bg-[rgba(255,138,138,.12)] text-lv-text font-bold transition-all disabled:opacity-50"
              >
                {deleting ? <Spinner /> : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
