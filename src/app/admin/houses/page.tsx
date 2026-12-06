'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyBlock } from '@/components/ui/EmptyBlock'
import { supabase } from '@/lib/supabase'

export default function AdminHousesPage() {
  const [houses, setHouses] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchHouses()
  }, [])

  const fetchHouses = async () => {
    try {
      const res = await fetch('/api/admin/houses')
      const data = await res.json()
      if (res.ok) setHouses(data.items || data || [])
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const deleteHouse = async (houseId: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cette maison (Force Delete) ?')) return
    try {
      const { error } = await supabase.from('houses').delete().eq('id', houseId)
      if (error) throw error
      fetchHouses()
    } catch (e: any) {
      alert(e.message)
    }
  }

  const owner = (h: any) => h.profiles || h.owner || {}
  return (
    <div>
      <PageHeader title="Maisons" subtitle={loading ? 'Chargement…' : `${houses.length} propriété${houses.length > 1 ? 's' : ''} achetée${houses.length > 1 ? 's' : ''} sur l’ENT`} />
      {loading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[170px] rounded-[var(--lv-r-card)]" />)}</div>
      ) : houses.length === 0 ? (
        <EmptyBlock icon="home" title="Aucune maison" text="Personne n’a encore acheté de logement." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {houses.map((house, i) => {
            const o = owner(house)
            return (
              <li key={house.id} className="lv-rise rounded-[var(--lv-r-card)] bg-lv-card p-5" style={{ '--i': Math.min(i, 10) } as React.CSSProperties}>
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[12px] bg-[var(--lv-active)] text-lv-accent"><Papicon name="home" size={20} /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[16px] font-bold text-lv-text">{house.house_type || house.type}</h2>
                    <p className="font-mono text-[12px] text-lv-muted">{house.id.substring(0, 8)}</p>
                  </div>
                  <button onClick={() => deleteHouse(house.id)} aria-label="Supprimer cette maison" className="flex h-10 w-10 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-negative">
                    <Papicon name="trash" size={18} />
                  </button>
                </div>
                <div className="mt-4 flex items-center gap-3 rounded-[14px] bg-[var(--lv-active)] px-3 py-2.5">
                  {o.avatar_url
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={o.avatar_url} alt="" className="h-8 w-8 rounded-full object-cover" />
                    : <span className="h-8 w-8 rounded-full bg-lv-card" />}
                  <div className="min-w-0">
                    <p className="text-[12px] text-lv-muted">Propriétaire</p>
                    <p className="truncate text-[14px] font-semibold text-lv-text">{o.nickname_rp || o.username || 'Inconnu'}</p>
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
                  <div><dt className="text-lv-muted">Surface</dt><dd className="font-semibold text-lv-text">{house.sq_meters || house.square_meters} m²</dd></div>
                  <div className="min-w-0"><dt className="text-lv-muted">Catégorie Discord</dt><dd className="truncate font-mono text-lv-text-2">{house.discord_category_id || house.category_id || '—'}</dd></div>
                </dl>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
