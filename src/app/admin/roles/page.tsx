'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Switch } from '@/components/ui/Switch'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
import { formatEuros } from '@/lib/format'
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

  const dot = (color?: string) => <span className="h-3 w-3 flex-shrink-0 rounded-full" style={{ backgroundColor: color || '#99aab5' }} />
  return (
    <div>
      <PageHeader title="Rôles et salaires" subtitle="Accès à l’ENT et revenus quotidiens de chaque rôle Discord." />
      {loading ? (
        <div className="space-y-2">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-[60px] rounded-[14px]" />)}</div>
      ) : (
        <div className="overflow-hidden rounded-[var(--lv-r-card)] bg-lv-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[14px]">
              <thead>
                <tr className="border-b border-lv-line text-[12px] text-lv-muted">
                  <th scope="col" className="px-5 py-3 font-semibold">Rôle</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Accès ENT</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Salaire / jour</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Argent de poche / jour</th>
                  <th scope="col" className="px-5 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {roles.map(role => (
                  <tr key={role.id} className="border-b border-lv-line last:border-0 hover:bg-[var(--lv-active)]">
                    <td className="px-5 py-3"><span className="flex items-center gap-2.5 font-semibold text-lv-text">{dot(role.color)} {role.name}</span></td>
                    <td className="px-5 py-3"><Badge tone={role.can_connect ? 'positive' : 'neutral'}>{role.can_connect ? 'Autorisé' : 'Non'}</Badge></td>
                    <td className="px-5 py-3 text-right tabular-nums text-lv-text">{formatEuros(role.salary_amount)}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-lv-text">{formatEuros(role.pocket_money)}</td>
                    <td className="px-3 py-1 text-right">
                      <button onClick={() => setEditingRole(role)} aria-label={`Modifier ${role.name}`} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-text">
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

      <Modal
        open={!!editingRole}
        onClose={() => setEditingRole(null)}
        title={editingRole ? <span className="flex items-center gap-2">{dot(editingRole.color)} {editingRole.name}</span> : ''}
        size="sm"
        footer={<>
          <button type="button" onClick={() => setEditingRole(null)} className="btn btn-ghost">Annuler</button>
          <button type="submit" form="role-form" disabled={saving} className="btn btn-primary disabled:opacity-50">{saving ? <Spinner /> : 'Enregistrer'}</button>
        </>}
      >
        {editingRole && (
          <form id="role-form" onSubmit={handleSave} className="space-y-4">
            {errorMsg && <Notice tone="negative">{errorMsg}</Notice>}
            <Switch checked={!!editingRole.can_connect} onChange={v => setEditingRole({ ...editingRole, can_connect: v })}
              label="Accès à l’ENT" description="Les membres avec ce rôle peuvent se connecter au site avec Discord." />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="role-salary" label="Salaire / jour (€)">
                <input id="role-salary" type="number" min="0" inputMode="decimal" value={editingRole.salary_amount} onChange={e => setEditingRole({ ...editingRole, salary_amount: Number(e.target.value) })} className="lv-input tabular-nums" />
              </Field>
              <Field id="role-pocket" label="Argent de poche / jour (€)">
                <input id="role-pocket" type="number" min="0" inputMode="decimal" value={editingRole.pocket_money} onChange={e => setEditingRole({ ...editingRole, pocket_money: Number(e.target.value) })} className="lv-input tabular-nums" />
              </Field>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
