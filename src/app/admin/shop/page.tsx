'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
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

  return (
    <>
    <div className="space-y-8 lv-rise max-w-6xl">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-[28px] md:text-[34px] font-extrabold leading-tight tracking-[-.03em] text-lv-text">
Gestion de la Boutique
          </h1>
          <p className="text-lv-muted mt-2">Créez ou modifiez les objets en vente sur le serveur.</p>
        </div>
        <button 
          onClick={() => setEditingItem({ type: 'item', price: 0, name: '', description: '' })}
          className="btn btn-primary"
        >
          <Papicon name="plus" size={20} /> Ajouter un objet
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Spinner className="text-lv-accent" /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map(item => (
            <div key={item.id} className="glass-card relative group hover:border-lv-line transition-colors">
              <div className="flex justify-between items-start mb-4">
                <div className="w-16 h-16 rounded-xl bg-lv-bg/60 overflow-hidden border border-lv-line flex items-center justify-center">
                  {item.image_url ? (
                    <Image src={item.image_url} alt={item.name} width={64} height={64} className="object-cover" />
                  ) : (
                    <Papicon name="card" size={32} className="text-lv-muted" />
                  )}
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setEditingItem(item)} className="p-2 bg-[var(--lv-active)] hover:bg-[var(--lv-active)] rounded-lg transition-colors text-lv-text">
                    <Papicon name="pen" size={16} />
                  </button>
                  <button onClick={() => handleDelete(item.id)} className="p-2 bg-[rgba(255,138,138,.12)] hover:bg-[rgba(255,138,138,.12)] rounded-lg transition-colors text-lv-negative">
                    <Papicon name="trash" size={16} />
                  </button>
                </div>
              </div>
              <h3 className="font-bold text-lv-text text-lg">{item.name}</h3>
              <p className="text-lv-muted text-xs line-clamp-2 mt-1">{item.description}</p>
              
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-lv-line">
                <span className="text-lv-accent font-bold">{item.price.toLocaleString()} €</span>
                <span className="text-xs uppercase tracking-[.06em] font-bold text-lv-muted">{item.type}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>

      {/* Modal Edition */}
      {editingItem && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm lv-rise">
          <div className="glass-card max-w-lg w-full relative lv-rise">
            <button 
              onClick={() => setEditingItem(null)}
              className="absolute top-4 right-4 p-2 bg-[var(--lv-active)] hover:bg-[var(--lv-active)] rounded-lg text-lv-muted hover:text-lv-text transition-colors"
            >
              <Papicon name="cross" size={20} />
            </button>
            <h3 className="text-2xl font-bold text-lv-text mb-6">
              {editingItem.id ? 'Modifier un objet' : 'Créer un objet'}
            </h3>

            {!editingItem.id && (
              <div className="mb-6 p-4 bg-[var(--lv-active)] border border-lv-line rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-lv-accent flex items-center gap-2">
                    ✨ Génération IA
                  </h4>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    id="ai-role-input"
                    placeholder="Pour quel rôle ? (ex: Proviseur, Élève...)"
                    className="lv-input flex-1 bg-lv-bg/60 text-sm"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const roleInput = (document.getElementById('ai-role-input') as HTMLInputElement)?.value || 'Élève';
                      const btn = document.getElementById('ai-gen-btn');
                      if (btn) btn.innerHTML = '<span class="animate-spin text-xl inline-block">↻</span>';
                      try {
                        const res = await fetch('/api/admin/shop/ai', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ targetRole: roleInput })
                        });
                        const data = await res.json();
                        if (data.name) {
                          setEditingItem({
                            ...editingItem,
                            name: data.name,
                            description: data.description || '',
                            price: data.price || 0,
                            type: data.type || 'item'
                          });
                        } else {
                          alert(data.error || 'Erreur lors de la génération');
                        }
                      } catch (e) {
                        alert('Erreur réseau');
                      } finally {
                        if (btn) btn.innerHTML = 'Générer';
                      }
                    }}
                    id="ai-gen-btn"
                    className="px-4 py-2 bg-[var(--lv-accent)] hover:bg-[var(--lv-active)] text-lv-text font-bold rounded-lg transition-colors whitespace-nowrap"
                  >
                    Générer
                  </button>
                </div>
                <p className="text-xs text-lv-muted">L'IA proposera un objet adapté au rôle renseigné.</p>
              </div>
            )}
            
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em]">Nom de l'objet</label>
                <input 
                  type="text" value={editingItem.name || ''} 
                  onChange={e => setEditingItem({...editingItem, name: e.target.value})} 
                  className="lv-input w-full mt-1" required 
                />
              </div>
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em]">Description</label>
                <textarea 
                  value={editingItem.description || ''} 
                  onChange={e => setEditingItem({...editingItem, description: e.target.value})} 
                  className="lv-input w-full mt-1 resize-none h-20" required 
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em]">Prix (€)</label>
                  <input 
                    type="number" value={editingItem.price || 0} 
                    onChange={e => setEditingItem({...editingItem, price: Number(e.target.value)})} 
                    className="lv-input w-full mt-1" required min="0" 
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em]">Type</label>
                  <select 
                    value={editingItem.type || 'item'} 
                    onChange={e => setEditingItem({...editingItem, type: e.target.value})} 
                    className="lv-input w-full mt-1"
                  >
                    <option value="item">Objet normal</option>
                    <option value="food">Nourriture / Boisson</option>
                    <option value="role">Grade / Rôle</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-lv-muted uppercase tracking-[.06em]">URL de l'image (Optionnel)</label>
                <input 
                  type="url" value={editingItem.image_url || ''} 
                  onChange={e => setEditingItem({...editingItem, image_url: e.target.value})} 
                  className="lv-input w-full mt-1" placeholder="https://..." 
                />
              </div>
              
              <div className="pt-4 flex gap-4">
                <button type="submit" disabled={saving} className="btn btn-primary flex-1">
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
