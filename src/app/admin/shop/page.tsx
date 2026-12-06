'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Field } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyBlock } from '@/components/ui/EmptyBlock'
import { Tabs } from '@/components/ui/Tabs'
import { formatEuros } from '@/lib/format'
import { Spinner } from '@/components/ui/Spinner'
import clsx from 'clsx'
import Image from 'next/image'

interface ShopItem {
  id: string
  name: string
  description: string
  price: number
  type: string
  image_url: string
  stock: number | null
}

export default function AdminShopPage() {
  const [items, setItems] = useState<ShopItem[]>([])
  const [loading, setLoading] = useState(true)
  const [editingItem, setEditingItem] = useState<Partial<ShopItem> | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchItems()
  }, [])

  const fetchItems = async () => {
    try {
      const res = await fetch('/api/shop/items')
      if (res.ok) {
        const data = await res.json()
        setItems(data.items)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingItem) return
    setSaving(true)

    const isNew = !editingItem.id
    const method = isNew ? 'POST' : 'PATCH'
    
    try {
      const res = await fetch('/api/admin/shop', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingItem)
      })

      if (res.ok) {
        setEditingItem(null)
        fetchItems()
      } else {
        const err = await res.json()
        alert(err.error || 'Erreur de sauvegarde')
      }
    } catch (e) {
      alert('Erreur réseau')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cet objet ?')) return
    try {
      const res = await fetch(`/api/admin/shop?id=${id}`, { method: 'DELETE' })
      if (res.ok) {
        setItems(items.filter(i => i.id !== id))
      }
    } catch (e) {
      console.error(e)
    }
  }

  const [aiRole, setAiRole] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const TYPE_LABEL: Record<string, string> = { item: 'Objet', food: 'Nourriture', role: 'Grade' }

  const generateWithAi = async () => {
    if (!editingItem) return
    setAiLoading(true)
    try {
      const res = await fetch('/api/admin/shop/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetRole: aiRole || 'Élève' }),
      })
      const data = await res.json()
      if (data.name) {
        setEditingItem({ ...editingItem, name: data.name, description: data.description || '', price: data.price || 0, type: data.type || 'item' })
      } else {
        alert(data.error || 'Erreur lors de la génération')
      }
    } catch {
      alert('Erreur réseau')
    } finally {
      setAiLoading(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Boutique"
        subtitle="Objets en vente sur le serveur."
        actions={<button onClick={() => setEditingItem({ type: 'item', price: 0, name: '', description: '' })} className="btn btn-primary"><Papicon name="plus" size={18} /> Ajouter un objet</button>}
      />
      {loading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[200px] rounded-[var(--lv-r-card)]" />)}</div>
      ) : items.length === 0 ? (
        <EmptyBlock icon="card" title="Aucun objet en vente" />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
          {items.map((item, i) => (
            <li key={item.id} className="lv-rise flex flex-col rounded-[var(--lv-r-card)] bg-lv-card p-4" style={{ '--i': Math.min(i, 10) } as React.CSSProperties}>
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-[14px] bg-[var(--lv-active)] text-lv-muted">
                  {item.image_url ? <Image src={item.image_url} alt="" width={56} height={56} className="h-full w-full object-cover" /> : <Papicon name="card" size={24} />}
                </span>
                <div className="flex">
                  <button onClick={() => setEditingItem(item)} aria-label={`Modifier ${item.name}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-text"><Papicon name="pen" size={16} /></button>
                  <button onClick={() => handleDelete(item.id)} aria-label={`Supprimer ${item.name}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-negative"><Papicon name="trash" size={16} /></button>
                </div>
              </div>
              <h2 className="mt-3 truncate text-[15px] font-bold text-lv-text">{item.name}</h2>
              <p className="mt-0.5 line-clamp-2 flex-1 text-[13px] text-lv-muted">{item.description}</p>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[16px] font-extrabold tabular-nums text-lv-text">{formatEuros(item.price)}</span>
                <Badge>{TYPE_LABEL[item.type] ?? item.type}</Badge>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={!!editingItem}
        onClose={() => setEditingItem(null)}
        title={editingItem?.id ? 'Modifier l’objet' : 'Nouvel objet'}
        footer={<>
          <button type="button" onClick={() => setEditingItem(null)} className="btn btn-ghost">Annuler</button>
          <button type="submit" form="shop-item-form" disabled={saving} className="btn btn-primary disabled:opacity-50">{saving ? <Spinner /> : 'Enregistrer'}</button>
        </>}
      >
        {editingItem && (
          <div className="space-y-4">
            {!editingItem.id && (
              <div className="rounded-[16px] bg-[var(--lv-active)] p-4">
                <p className="mb-2 flex items-center gap-2 text-[14px] font-semibold text-lv-text"><Papicon name="sparkles" size={16} className="text-lv-accent" /> Proposer un objet avec l’IA</p>
                <div className="flex gap-2">
                  <input type="text" value={aiRole} onChange={e => setAiRole(e.target.value)} placeholder="Pour quel rôle ? ex. Proviseur" aria-label="Rôle visé" className="lv-input" />
                  <button type="button" onClick={generateWithAi} disabled={aiLoading} className="btn btn-ghost">{aiLoading ? <Spinner /> : 'Générer'}</button>
                </div>
              </div>
            )}
            <form id="shop-item-form" onSubmit={handleSave} className="space-y-4">
              <Field id="si-name" label="Nom">
                <input id="si-name" type="text" value={editingItem.name || ''} onChange={e => setEditingItem({ ...editingItem, name: e.target.value })} required className="lv-input" />
              </Field>
              <Field id="si-desc" label="Description">
                <textarea id="si-desc" value={editingItem.description || ''} onChange={e => setEditingItem({ ...editingItem, description: e.target.value })} required className="lv-input min-h-[90px]" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="si-price" label="Prix (€)">
                  <input id="si-price" type="number" min="0" inputMode="decimal" value={editingItem.price || 0} onChange={e => setEditingItem({ ...editingItem, price: Number(e.target.value) })} required className="lv-input tabular-nums" />
                </Field>
                <Field id="si-type" label="Type">
                  <select id="si-type" value={editingItem.type || 'item'} onChange={e => setEditingItem({ ...editingItem, type: e.target.value })} className="lv-input">
                    <option value="item">Objet normal</option>
                    <option value="food">Nourriture / boisson</option>
                    <option value="role">Grade / rôle</option>
                  </select>
                </Field>
              </div>
              <Field id="si-img" label="URL de l’image (facultatif)">
                <input id="si-img" type="url" value={editingItem.image_url || ''} onChange={e => setEditingItem({ ...editingItem, image_url: e.target.value })} placeholder="https://…" className="lv-input" />
              </Field>
            </form>
          </div>
        )}
      </Modal>
    </div>
  )
}
