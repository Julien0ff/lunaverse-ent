'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/context/AuthContext'
import Image from 'next/image'
import { Search, Loader2, User, Activity, AlertCircle, Download, ShieldCheck, HeartPulse, Trash2, Crown, ShieldOff } from 'lucide-react'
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

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><Loader2 className="w-10 h-10 animate-spin text-discord-blurple" /></div>

  return (
    <>
    <div className="space-y-8 animate-fadeIn">
      {/* Header Premium */}
      <div className="relative bg-black/40 border border-white/5 rounded-3xl p-8 overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-discord-blurple/10 rounded-full blur-3xl -mr-32 -mt-32 pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="flex items-center gap-5">
            <div className="w-14 h-14 rounded-2xl bg-discord-blurple/20 flex items-center justify-center border border-discord-blurple/30 shadow-lg shadow-discord-blurple/10">
              <ShieldCheck className="w-7 h-7 text-discord-blurple" />
            </div>
            <div>
              <h2 className="text-3xl font-black text-white tracking-tight">Utilisateurs</h2>
              <p className="text-discord-muted font-medium mt-1">Supervision globale des citoyens de l'ENT.</p>
            </div>
          </div>
          
          <div className="flex items-center gap-3 w-full md:w-auto">
          <button
            onClick={() => setAdminFilter(f => !f)}
            className={clsx(
              "flex items-center gap-2 px-4 py-3 rounded-2xl text-xs font-black uppercase tracking-widest border transition-all flex-shrink-0",
              adminFilter ? "bg-amber-500/20 text-amber-300 border-amber-500/40" : "bg-black/50 text-discord-muted border-white/10 hover:text-white"
            )}
            title="Afficher uniquement les administrateurs"
          >
            <Crown className="w-4 h-4" /> Admins
          </button>
          <div className="flex items-center w-full md:w-auto bg-black/50 border border-white/10 rounded-2xl p-2 shadow-inner focus-within:border-discord-blurple/50 focus-within:ring-1 focus-within:ring-discord-blurple/50 transition-all">
            <Search className="w-5 h-5 text-discord-muted ml-3 flex-shrink-0" />
            <input
              type="text"
              placeholder="Rechercher (Nom, Pseudo RP, ID)..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="bg-transparent border-none text-white text-sm focus:outline-none px-3 py-2 w-full md:w-64 placeholder-white/20 font-medium"
            />
            <div className="bg-white/5 text-xs font-bold px-2 py-1 rounded-lg text-discord-muted ml-2">
              {filteredUsers.length}
            </div>
          </div>
          </div>
        </div>
      </div>

      <div className="bg-black/20 border border-white/5 rounded-[2rem] overflow-hidden shadow-xl">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/5 bg-black/40">
                <th className="py-5 px-6 text-xs font-black text-discord-muted uppercase tracking-[0.2em]">Citoyen</th>
                <th className="py-5 px-6 text-xs font-black text-discord-muted uppercase tracking-[0.2em] text-right">Patrimoine</th>
                <th className="py-5 px-6 text-xs font-black text-discord-muted uppercase tracking-[0.2em] text-center">Statut RP / Accès</th>
                <th className="py-5 px-6 text-xs font-black text-discord-muted uppercase tracking-[0.2em] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-16 text-center">
                    <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4">
                      <User className="w-8 h-8 text-discord-muted" />
                    </div>
                    <p className="text-discord-muted font-bold">Aucun citoyen trouvé.</p>
                  </td>
                </tr>
              ) : (
                filteredUsers.map(u => (
                  <tr key={u.id} className="hover:bg-white/5 transition-colors group">
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-4">
                        <div className="relative group/avatar">
                          {u.avatar_url ? (
                            <Image src={u.avatar_url} width={48} height={48} alt="" className="rounded-2xl border border-white/10 shadow-sm transition-transform group-hover/avatar:scale-105" />
                          ) : (
                            <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center border border-white/5">
                              <User className="w-6 h-6 text-white/50" />
                            </div>
                          )}
                          {!u.first_connection && (
                            <div className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-discord-error rounded-full border-[3px] border-[#121316] shadow-sm animate-pulse" title="Tutoriel non terminé" />
                          )}
                          
                          {/* PFP Download Button */}
                          {u.avatar_url && (
                            <button
                              onClick={(e) => handleDownloadPfp(e, u.avatar_url!, u.username)}
                              className="absolute inset-0 bg-black/60 rounded-2xl flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-opacity backdrop-blur-sm"
                              title="Télécharger l'avatar"
                            >
                              <Download className="w-5 h-5 text-white" />
                            </button>
                          )}
                        </div>
                        <div>
                          <p className="font-black text-white text-base tracking-tight">{u.nickname_rp || u.username}</p>
                          <div className="flex gap-2 items-center mt-1">
                            <span className="text-[10px] font-mono font-medium text-discord-muted bg-black/50 px-2 py-0.5 rounded border border-white/5">{u.discord_id}</span>
                            {u.nickname_rp && <span className="text-[10px] font-bold text-discord-muted/80 bg-white/5 px-2 py-0.5 rounded uppercase tracking-wider">{u.username}</span>}
                          </div>
                        </div>
                      </div>
                    </td>
                    
                    <td className="py-4 px-6 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5 font-mono text-lg font-black text-discord-success drop-shadow-[0_0_8px_rgba(87,242,135,0.2)]">
                        {u.balance?.toLocaleString()} <span className="text-sm">€</span>
                      </div>
                    </td>
                    
                    <td className="py-4 px-6">
                      <div className="flex flex-col items-center gap-3">
                        <div className="flex flex-wrap gap-1.5 justify-center">
                          {u.roles && u.roles.length > 0 ? (
                            u.roles.map(r => (
                              <span key={r.id} className="text-[10px] uppercase font-black tracking-[0.15em] px-2.5 py-1 rounded-lg bg-discord-blurple/20 text-discord-blurple border border-discord-blurple/30 shadow-inner">
                                {r.name}
                              </span>
                            ))
                          ) : (
                            <span className="text-[10px] uppercase font-black tracking-[0.15em] px-2.5 py-1 rounded-lg bg-discord-warning/20 text-discord-warning border border-discord-warning/30 flex items-center justify-center gap-1.5">
                              <AlertCircle className="w-3 h-3" /> SANS RÔLE
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => toggleFirstConnection(u.id, !!u.first_connection)}
                          className={clsx(
                            "text-[10px] uppercase font-black tracking-widest px-3 py-1.5 rounded-lg transition-all shadow-sm border",
                            u.first_connection 
                              ? "bg-discord-success/10 text-discord-success border-discord-success/20 hover:bg-discord-success/20" 
                              : "bg-discord-error/10 text-discord-error border-discord-error/20 hover:bg-discord-error/20"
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
                        <span className="text-[10px] uppercase font-black tracking-widest px-2.5 py-1.5 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/30" title="Défini par ADMIN_DISCORD_IDS">
                          Super admin
                        </span>
                      ) : adminInfo.canManage && (
                        <button
                          onClick={() => setAdminTarget({ user: u, makeAdmin: !isUserAdmin(u) })}
                          className={clsx(
                            "p-2 rounded-xl bg-white/5 transition-all",
                            isUserAdmin(u)
                              ? "text-amber-300 hover:bg-discord-error/20 hover:text-discord-error"
                              : "text-discord-muted hover:bg-amber-500/20 hover:text-amber-300"
                          )}
                          title={isUserAdmin(u) ? 'Retirer des administrateurs' : 'Promouvoir administrateur'}
                        >
                          {isUserAdmin(u) ? <ShieldOff className="w-5 h-5" /> : <Crown className="w-5 h-5" />}
                        </button>
                      )}
                      <button
                        onClick={() => setDeleteTarget(u)}
                        className="p-2 rounded-xl bg-white/5 hover:bg-discord-error/20 text-discord-muted hover:text-discord-error transition-all"
                        title="Supprimer le citoyen"
                      >
                        <Trash2 className="w-5 h-5" />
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
          <div className="bg-[#2B2D31] rounded-2xl w-full max-w-md p-6 shadow-2xl border border-amber-500/20">
            <h3 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
              {adminTarget.makeAdmin ? <Crown className="w-6 h-6 text-amber-300" /> : <ShieldOff className="w-6 h-6 text-discord-error" />}
              {adminTarget.makeAdmin ? 'Promouvoir administrateur' : 'Retirer des administrateurs'}
            </h3>
            <p className="text-discord-muted mb-6">
              {adminTarget.makeAdmin
                ? <>Donner les droits d'administration de l'ENT à <span className="text-white font-bold">{adminTarget.user.nickname_rp || adminTarget.user.username}</span> ? Le rôle Discord admin lui sera aussi attribué.</>
                : <>Retirer les droits d'administration à <span className="text-white font-bold">{adminTarget.user.nickname_rp || adminTarget.user.username}</span> ? Le rôle Discord admin lui sera aussi retiré.</>}
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setAdminTarget(null)}
                className="px-4 py-2 rounded-xl text-white font-bold hover:bg-white/5 transition-colors"
              >
                Annuler
              </button>
              <button
                onClick={confirmAdminChange}
                disabled={adminSaving}
                className={clsx(
                  "px-6 py-2 rounded-xl text-white font-bold transition-all disabled:opacity-50",
                  adminTarget.makeAdmin ? "bg-amber-600 hover:bg-amber-500" : "bg-discord-error hover:bg-discord-error/80"
                )}
              >
                {adminSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Confirmer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#2B2D31] rounded-2xl w-full max-w-md p-6 shadow-2xl border border-discord-error/20">
            <h3 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
              <AlertCircle className="w-6 h-6 text-discord-error" />
              Suppression de profil
            </h3>
            <p className="text-discord-muted mb-6">
              Êtes-vous sûr de vouloir supprimer définitivement le citoyen <span className="text-white font-bold">{deleteTarget.nickname_rp || deleteTarget.username}</span> ? Cette action détruira l'accès Auth Supabase ainsi que toutes les données associées.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-white font-bold hover:bg-white/5 transition-colors"
              >
                Annuler
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="px-6 py-2 rounded-xl bg-discord-error hover:bg-discord-error/80 text-white font-bold transition-all disabled:opacity-50"
              >
                {deleting ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
