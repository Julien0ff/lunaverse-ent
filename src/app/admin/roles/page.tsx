'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import clsx from 'clsx'

interface Role {
  id: string
  name: string
  discord_role_id: string
  color: string
  can_connect: boolean
  salary_amount: number
  pocket_money: number
}

export default function AdminRolesPage() {
  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(true)
  const [editingRole, setEditingRole] = useState<Role | null>(null)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    fetchRoles()
  }, [])

  const fetchRoles = async () => {
    try {
      const res = await fetch('/api/admin/roles')
      if (res.ok) {
        const data = await res.json()
        setRoles(data.roles)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingRole) return
    setSaving(true)
    setErrorMsg('')

    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingRole)
      })

      if (res.ok) {
        setEditingRole(null)
        fetchRoles()
      } else {
        const err = await res.json()
        setErrorMsg(err.error || 'Erreur lors de la sauvegarde.')
      }
    } catch (e) {
      setErrorMsg('Erreur réseau.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
    <div className="space-y-8 lv-rise max-w-6xl">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text">
Rôles & Salaires
          </h1>
          <p className="text-lv-muted mt-2">Gérez les accès à l'ENT et les revenus des rôles Discord.</p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Spinner className="text-lv-accent" /></div>
      ) : (
        <div className="glass-card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-lv-line bg-[var(--lv-active)]">
                  <th className="p-4 text-xs font-bold text-lv-muted uppercase tracking-[.06em]">Rôle</th>
                  <th className="p-4 text-xs font-bold text-lv-muted uppercase tracking-[.06em] text-center">Accès ENT</th>
                  <th className="p-4 text-xs font-bold text-lv-muted uppercase tracking-[.06em] text-right">Salaire/Jour</th>
                  <th className="p-4 text-xs font-bold text-lv-muted uppercase tracking-[.06em] text-right">Argent de poche/Jour</th>
                  <th className="p-4 text-xs font-bold text-lv-muted uppercase tracking-[.06em] text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {roles.map(role => (
                  <tr key={role.id} className="border-b border-lv-line last:border-0 hover:bg-[var(--lv-active)] transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: role.color || '#99aab5' }} />
                        <span className="font-bold text-lv-text">{role.name}</span>
                      </div>
                    </td>
                    <td className="p-4 text-center">
                      <span className={clsx(
 "px-2 py-1 rounded text-[10px] font-bold uppercase tracking-[.06em]",
 role.can_connect ? "bg-[rgba(126,224,168,.12)] text-lv-positive" : "bg-[rgba(255,138,138,.12)] text-lv-negative"
 )}>
                        {role.can_connect ? 'OUI' : 'NON'}
                      </span>
                    </td>
                    <td className="p-4 text-right font-bold text-[#FEE75C]">{role.salary_amount.toLocaleString()} €</td>
                    <td className="p-4 text-right font-bold text-[#FEE75C]">{role.pocket_money.toLocaleString()} €</td>
                    <td className="p-4 text-right">
                      <button 
                        onClick={() => setEditingRole(role)}
                        className="p-2 bg-[var(--lv-active)] hover:bg-[var(--lv-active)] rounded-lg transition-colors text-lv-text inline-flex"
                      >
                        <Papicon name="pen" size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>

      {/* Modal Edition */}
      {editingRole && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm lv-rise">
          <div className="glass-card max-w-lg w-full relative lv-rise">
            <button 
              onClick={() => setEditingRole(null)}
              className="absolute top-4 right-4 p-2 bg-[var(--lv-active)] hover:bg-[var(--lv-active)] rounded-lg text-lv-muted hover:text-lv-text transition-colors"
            >
              <Papicon name="cross" size={20} />
            </button>
            <h3 className="text-2xl font-bold text-lv-text mb-2">Modifier le rôle</h3>
            <p className="text-lv-accent font-bold mb-6 flex items-center gap-2">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: editingRole.color || '#99aab5' }} />
              {editingRole.name}
            </p>

            {errorMsg && <p className="text-lv-negative text-sm font-bold bg-[rgba(255,138,138,.12)] p-3 rounded-lg mb-4">{errorMsg}</p>}
            
            <form onSubmit={handleSave} className="space-y-6">
              <div className="bg-lv-bg/60 border border-lv-line p-4 rounded-xl flex items-center justify-between">
                <div>
                  <p className="font-bold text-lv-text text-base">Autoriser la connexion à l'ENT</p>
                  <p className="text-sm text-lv-muted mt-0.5">Si activé, les membres ayant ce rôle pourront se connecter au site avec leur compte Discord.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingRole({...editingRole, can_connect: !editingRole.can_connect})}
                  className={clsx(
 "relative inline-flex h-7 w-12 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-discord-blurple focus:ring-offset-2 focus:ring-offset-[#1e1e24] shrink-0",
 editingRole.can_connect ? 'bg-[rgba(126,224,168,.16)]' : 'bg-[var(--lv-active)]'
 )}
                >
                  <span
                    className={clsx(
 "inline-block h-5 w-5 transform rounded-full bg-white transition-transform shadow-md",
 editingRole.can_connect ? 'translate-x-6' : 'translate-x-1'
 )}
                  />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] flex items-center gap-2">
                    Salaire / Jour (€)
                  </label>
                  <input 
                    type="number" value={editingRole.salary_amount} 
                    onChange={e => setEditingRole({...editingRole, salary_amount: Number(e.target.value)})} 
                    className="lv-input w-full font-mono text-lg" min="0" 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em] flex items-center gap-2">
                    Argent de poche / Jour (€)
                  </label>
                  <input 
                    type="number" value={editingRole.pocket_money} 
                    onChange={e => setEditingRole({...editingRole, pocket_money: Number(e.target.value)})} 
                    className="lv-input w-full font-mono text-lg" min="0" 
                  />
                </div>
              </div>
              
              <div className="pt-4">
                <button type="submit" disabled={saving} className="btn btn-primary w-full">
                  {saving ? <Spinner className="mx-auto" /> : <><Papicon name="check" size={20} /> Sauvegarder</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
