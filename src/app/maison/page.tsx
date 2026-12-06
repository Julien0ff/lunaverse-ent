'use client'

import { useState, useEffect, useRef } from 'react'
import { Papicon, type PapiconName } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Field } from '@/components/ui/Field'
import { Skeleton } from '@/components/ui/Skeleton'
import { Spinner } from '@/components/ui/Spinner'
import { formatEuros } from '@/lib/format'
import { useAuth } from '@/context/AuthContext'
import clsx from 'clsx'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'

const HOUSE_TYPES: { type: string; price: number; maxRooms: number; icon: PapiconName; blurb: string }[] = [
  { type: 'Appartement', price: 5000, maxRooms: 10, icon: 'grid', blurb: 'Pour commencer, jusqu’à 10 pièces.' },
  { type: 'Maison', price: 20000, maxRooms: 20, icon: 'home', blurb: 'De la place pour la famille, jusqu’à 20 pièces.' },
  { type: 'Villa', price: 50000, maxRooms: 40, icon: 'crown', blurb: 'Le grand luxe, jusqu’à 40 pièces.' },
]

const FURNITURE = [
  { id: 'canape', label: 'Canapé', icon: '🛋️' },
  { id: 'lit', label: 'Lit double', icon: '🛏️' },
  { id: 'tv', label: 'Télévision', icon: '📺' },
  { id: 'bureau', label: 'Bureau', icon: '🖥️' },
  { id: 'frigo', label: 'Frigo', icon: '❄️' },
  { id: 'four', label: 'Four', icon: '🍳' },
]

/** Avatar with an initial fallback when the image is missing or fails. */
function Avatar({ url, name, size = 40 }: { url?: string | null; name?: string | null; size?: number }) {
  const [failed, setFailed] = useState(false)
  const style = { width: size, height: size }
  if (url && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" style={style} className="flex-shrink-0 rounded-full object-cover" onError={() => setFailed(true)} />
  }
  return (
    <span style={style} className="flex flex-shrink-0 items-center justify-center rounded-full bg-[var(--lv-active)] text-[14px] font-bold text-lv-text-2">
      {(name || '?').charAt(0).toUpperCase()}
    </span>
  )
}

export default function MaisonPage() {
  const { user, profile } = useAuth()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<any>(null)
  const [buying, setBuying] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [buyConfirm, setBuyConfirm] = useState<{type: string, price: number} | null>(null)
  const [sellConfirm, setSellConfirm] = useState(false)

  const [inviteDiscordId, setInviteDiscordId] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[]>([])

  // Room & Item Modals
  const [roomModal, setRoomModal] = useState(false)
  const [newRoomName, setNewRoomName] = useState('')
  const [newRoomType, setNewRoomType] = useState<'text' | 'voice'>('text')
  const [itemModal, setItemModal] = useState(false)
  const [buyingAction, setBuyingAction] = useState(false)

  useEffect(() => {
    if (user) fetchHouseData()
  }, [user])

  const fetchHouseData = async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/maison')
      const json = await res.json()
      setData(json)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const executeBuy = async () => {
    if (!buyConfirm) return
    const { type } = buyConfirm
    setBuyConfirm(null)
    
    setBuying(true)
    setError('')
    setSuccess('')
    try {
      const res = await fetch('/api/maison/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type })
      })
      const result = await res.json()
      
      if (!res.ok) {
        setError(result.error || 'Erreur lors de l\'achat')
      } else {
        setSuccess(`Félicitations ! Vous êtes l'heureux propriétaire d'un ${type}.`)
        await fetchHouseData()
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBuying(false)
    }
  }

  const executeSell = async () => {
    if (!sellConfirm) return
    setSellConfirm(false)
    setError('')
    setSuccess('')
    try {
      const res = await fetch('/api/maison/sell', { method: 'DELETE' })
      if (!res.ok) throw new Error('Erreur lors de la revente')
      setSuccess('Maison revendue avec succès.')
      await fetchHouseData()
    } catch (e: any) {
      setError(e.message)
    }
  }

  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  const handleSearch = (q: string) => {
    setSearchQuery(q)
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current)
    
    if (q.length < 3) {
      setSearchResults([])
      return
    }

    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/discord/members?q=${encodeURIComponent(q)}`)
        const data = await res.json()
        if (!res.ok) {
          console.error("Discord search failed:", data)
        }
        setSearchResults(data.members || [])
      } catch (e) {
        console.error(e)
      }
    }, 1200)
  }

  const inviteMember = async () => {
    if (!inviteDiscordId) {
      setError('Veuillez sélectionner un membre Discord.')
      return
    }
    setError('')
    setSuccess('')
    try {
      const res = await fetch('/api/maison/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetDiscordId: inviteDiscordId })
      })
      const result = await res.json()
      if (!res.ok) {
        setError(result.error)
      } else {
        setSuccess('Invitation envoyée !')
        setInviteDiscordId('')
        setSearchQuery('')
        fetchHouseData()
      }
    } catch (e: any) {
      setError(e.message)
    }
  }

  const respondToInvite = async (houseId: string, accept: boolean) => {
    setError('')
    setSuccess('')
    try {
      const res = await fetch('/api/maison/invite/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ houseId, accept })
      })
      if (!res.ok) throw new Error('Erreur lors de la réponse à l\'invitation')
      setSuccess(accept ? 'Invitation acceptée !' : 'Invitation refusée.')
      fetchHouseData()
    } catch (e: any) {
      setError(e.message)
    }
  }

  const updateMemberRole = async (memberId: string, role: string) => {
    setError('')
    setSuccess('')
    try {
      const res = await fetch(`/api/maison/members/${memberId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role })
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || 'Erreur lors de la mise à jour.')
      setSuccess('Rôle mis à jour avec succès.')
      fetchHouseData()
    } catch (e: any) {
      setError(e.message)
    }
  }

  const kickMember = async (memberId: string) => {
    if (!confirm('Voulez-vous vraiment expulser ce membre ?')) return
    setError('')
    setSuccess('')
    try {
      const res = await fetch(`/api/maison/members/${memberId}`, {
        method: 'DELETE'
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || 'Erreur lors de l\'expulsion.')
      setSuccess('Membre expulsé de la maison.')
      fetchHouseData()
    } catch (e: any) {
      setError(e.message)
    }
  }

  const createRoom = async () => {
    if (!newRoomName) return
    setBuyingAction(true)
    setError('')
    try {
      const res = await fetch('/api/maison/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newRoomName.trim().toLowerCase().replace(/\s+/g, '-'), type: newRoomType })
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error)
      setSuccess('Pièce construite avec succès !')
      setRoomModal(false)
      fetchHouseData()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setBuyingAction(false)
    }
  }

  const buyItem = async (itemId: string) => {
    setBuyingAction(true)
    setError('')
    try {
      const res = await fetch('/api/maison/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: itemId })
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error)
      setSuccess('Objet acheté avec succès !')
      setItemModal(false)
      fetchHouseData()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setBuyingAction(false)
    }
  }

  if (!user) return null

  const notices = (
    <>
      {error && <p role="alert" className="mb-4 rounded-[14px] bg-[rgba(255,138,138,.12)] px-4 py-3 text-[14px] font-semibold text-lv-negative">{error}</p>}
      {success && <p role="status" className="mb-4 rounded-[14px] bg-[rgba(126,224,168,.12)] px-4 py-3 text-[14px] font-semibold text-lv-positive">{success}</p>}
    </>
  )

  if (loading) {
    return (
      <div>
        <Skeleton className="mb-6 h-10 w-64 rounded-xl" />
        <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[220px] rounded-[var(--lv-r-card)]" />)}</div>
      </div>
    )
  }

  if (data?.status === 'pending_invite') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Card className="max-w-md text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--lv-active)] text-lv-accent"><Papicon name="mail" size={28} /></span>
          <h1 className="mt-4 text-[22px] font-extrabold tracking-[-.02em] text-lv-text">Invitation en attente</h1>
          <p className="mt-2 text-[14px] text-lv-text-2">On t’invite à rejoindre une maison. En acceptant, tu auras accès à ses salons Discord privés.</p>
          {notices}
          <div className="mt-5 flex justify-center gap-2">
            <button onClick={() => respondToInvite(data.house_id, false)} className="btn btn-ghost">Refuser</button>
            <button onClick={() => respondToInvite(data.house_id, true)} className="btn btn-primary"><Papicon name="check" size={18} /> Accepter</button>
          </div>
        </Card>
      </div>
    )
  }

  if (data?.status === 'no_house') {
    return (
      <div>
        <PageHeader title="Agence immobilière" subtitle="Achète ton logement avec tes euros : l’achat crée tout de suite tes salons privés sur Discord." />
        {notices}
        <ul className="grid gap-4 md:grid-cols-3">
          {HOUSE_TYPES.map((h, i) => (
            <li key={h.type} className="lv-rise flex flex-col rounded-[var(--lv-r-card)] bg-lv-card p-5" style={{ '--i': i } as React.CSSProperties}>
              <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[var(--lv-active)] text-lv-accent"><Papicon name={h.icon} size={24} /></span>
              <h2 className="mt-4 text-[20px] font-extrabold tracking-[-.02em] text-lv-text">{h.type}</h2>
              <p className="mt-1 text-[14px] text-lv-muted">{h.blurb}</p>
              <p className="mt-5 text-[28px] font-extrabold tabular-nums tracking-[-.03em] text-lv-text">{formatEuros(h.price)}</p>
              <button onClick={() => setBuyConfirm({ type: h.type, price: h.price })} disabled={buying} className="btn btn-primary mt-4 w-full disabled:opacity-50">
                {buying ? <Spinner /> : 'Acheter'}
              </button>
            </li>
          ))}
        </ul>

        <Modal
          open={!!buyConfirm}
          onClose={() => setBuyConfirm(null)}
          title="Confirmer l’achat"
          size="sm"
          footer={<>
            <button onClick={() => setBuyConfirm(null)} className="btn btn-ghost">Annuler</button>
            <button onClick={executeBuy} className="btn btn-primary">Acheter · {buyConfirm ? formatEuros(buyConfirm.price) : ''}</button>
          </>}
        >
          <p className="text-[15px] text-lv-text-2">
            Acheter <strong className="text-lv-text">{buyConfirm?.type}</strong> pour <strong className="text-lv-text">{buyConfirm ? formatEuros(buyConfirm.price) : ''}</strong> ? Le montant sera débité de ton compte.
          </p>
        </Modal>
      </div>
    )
  }

  if (data?.status === 'has_house') {
    const { house, rooms, members, items } = data
    const isOwner = user.id === house.owner_id
    return (
      <div>
        <PageHeader
          title={`${house.house_type ?? house.type} de ${data.owner?.nickname_rp || data.owner?.username || 'Propriétaire'}`}
          subtitle={`${house.sq_meters} m² · ${rooms.length} pièce${rooms.length > 1 ? 's' : ''} · salons Discord privés`}
          actions={isOwner ? (
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setItemModal(true)} className="btn btn-ghost"><Papicon name="chair" size={18} /> Meubles</button>
              <button onClick={() => setRoomModal(true)} className="btn btn-primary"><Papicon name="plus" size={18} /> Nouvelle pièce</button>
            </div>
          ) : undefined}
        />
        {notices}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <div className="space-y-4">
            <Card index={0}>
              <h2 className="mb-3 text-[16px] font-bold text-lv-text">Pièces et salons · {rooms.length}</h2>
              {rooms.length === 0 ? (
                <p className="py-6 text-center text-[14px] text-lv-muted">Aucune pièce construite pour l’instant.</p>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {rooms.map((r: any) => (
                    <li key={r.id} className="flex min-h-[60px] items-center gap-3 rounded-[14px] bg-[var(--lv-active)] px-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-lv-card text-lv-text-2">
                        <Papicon name={r.type === 'voice' ? 'phone' : 'text-bubble'} size={18} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold capitalize text-lv-text">{r.name}</p>
                        <p className="text-[12px] text-lv-muted">{r.type === 'voice' ? 'Salon vocal' : 'Salon écrit'}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card index={1}>
              <h2 className="mb-3 text-[16px] font-bold text-lv-text">Meubles · {items.length}</h2>
              {items.length === 0 ? (
                <p className="py-6 text-center text-[14px] text-lv-muted">Aucun meuble pour le moment.</p>
              ) : (
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-6">
                  {items.map((it: any) => {
                    const f = FURNITURE.find(x => x.id === it.item_id)
                    return (
                      <li key={it.id} className="flex flex-col items-center gap-1 rounded-[14px] bg-[var(--lv-active)] p-3 text-center">
                        <span aria-hidden="true" className="text-[28px]">{f?.icon ?? '📦'}</span>
                        <span className="w-full truncate text-[13px] font-semibold capitalize text-lv-text">{f?.label ?? it.item_id}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>
          </div>

          <div className="space-y-4">
            <Card index={2}>
              <h2 className="mb-3 text-[16px] font-bold text-lv-text">Membres · {members.length + 1}</h2>

              {isOwner && (
                <div className="relative mb-4">
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Papicon name="search" size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lv-muted" />
                      <input type="text" placeholder="Pseudo Discord…" aria-label="Rechercher un membre à inviter" value={searchQuery} onChange={e => handleSearch(e.target.value)} className="lv-input !pl-10" />
                    </div>
                    <button onClick={inviteMember} disabled={!inviteDiscordId} className="btn btn-primary disabled:opacity-50">Inviter</button>
                  </div>
                  {searchResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-full z-10 mt-2 max-h-56 overflow-y-auto rounded-[14px] border border-lv-line bg-lv-card shadow-2xl">
                      {searchResults.map((m: any) => (
                        <button key={m.user.id}
                          onClick={() => { setInviteDiscordId(m.user.id); setSearchQuery(m.user.global_name || m.user.username); setSearchResults([]) }}
                          className="flex min-h-[48px] w-full items-center px-3 text-left text-[14px] font-semibold text-lv-text hover:bg-lv-card-hover">
                          <span className="truncate">{m.user.global_name || m.user.username}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <ul className="space-y-1">
                <li className="flex min-h-[56px] items-center gap-3 rounded-[14px] bg-[var(--lv-active)] px-3">
                  <Avatar url={data.owner?.avatar_url} name={data.owner?.username} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-lv-text">{data.owner?.nickname_rp || data.owner?.username}{isOwner && <span className="font-normal text-lv-muted"> (toi)</span>}</p>
                    <p className="text-[12px] text-lv-accent">Propriétaire</p>
                  </div>
                  <Papicon name="crown" size={18} className="text-lv-accent" />
                </li>
                {members.map((m: any) => (
                  <li key={m.id} className="flex min-h-[56px] items-center gap-3 rounded-[14px] px-3">
                    <Avatar url={m.user?.avatar_url} name={m.user?.username} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-lv-text">{m.user?.nickname_rp || m.user?.username}</p>
                      <p className="flex items-center gap-2 text-[12px] capitalize text-lv-muted">
                        {m.role}{m.status === 'pending' && <Badge tone="warning">En attente</Badge>}
                      </p>
                    </div>
                    {isOwner && (
                      <>
                        <select value={m.role} onChange={e => updateMemberRole(m.id, e.target.value)} aria-label={`Rôle de ${m.user?.username}`}
                          className="h-10 rounded-[10px] border border-lv-line bg-[var(--lv-active)] px-2 text-[13px] text-lv-text">
                          <option value="enfant">Enfant</option>
                          <option value="parent">Parent</option>
                        </select>
                        <button onClick={() => kickMember(m.id)} aria-label={`Expulser ${m.user?.username}`}
                          className="flex h-10 w-10 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-negative">
                          <Papicon name="user-cross" size={18} />
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </Card>

            {isOwner && (
              <button onClick={() => setSellConfirm(true)} className="btn btn-error w-full">Revendre la propriété</button>
            )}
          </div>
        </div>

        <Modal
          open={roomModal}
          onClose={() => setRoomModal(false)}
          title="Nouvelle pièce · 500 €"
          size="sm"
          footer={<>
            <button onClick={() => setRoomModal(false)} className="btn btn-ghost">Annuler</button>
            <button onClick={createRoom} disabled={buyingAction || !newRoomName} className="btn btn-primary disabled:opacity-50">{buyingAction ? <Spinner /> : 'Construire'}</button>
          </>}
        >
          <p className="mb-4 text-[14px] text-lv-muted">Crée un nouveau salon Discord dans ta maison.</p>
          <div className="space-y-4">
            <Field id="room-name" label="Nom de la pièce">
              <input id="room-name" type="text" value={newRoomName} onChange={e => setNewRoomName(e.target.value)} className="lv-input" placeholder="ex. salle-de-bain" />
            </Field>
            <Field id="room-type" label="Type de salon">
              <select id="room-type" value={newRoomType} onChange={e => setNewRoomType(e.target.value as 'text' | 'voice')} className="lv-input">
                <option value="text">Salon écrit</option>
                <option value="voice">Salon vocal</option>
              </select>
            </Field>
          </div>
        </Modal>

        <Modal open={itemModal} onClose={() => setItemModal(false)} title="Meubles · 100 € l’unité">
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {FURNITURE.map(item => (
              <li key={item.id}>
                <button onClick={() => buyItem(item.id)} disabled={buyingAction}
                  className="lv-press flex w-full flex-col items-center gap-1 rounded-[16px] bg-[var(--lv-active)] p-4 hover:bg-lv-card-hover disabled:opacity-50">
                  <span aria-hidden="true" className="text-[32px]">{item.icon}</span>
                  <span className="text-[14px] font-semibold text-lv-text">{item.label}</span>
                  <span className="text-[13px] tabular-nums text-lv-muted">{formatEuros(100)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>

        <Modal
          open={sellConfirm}
          onClose={() => setSellConfirm(false)}
          title="Revendre la propriété ?"
          size="sm"
          footer={<>
            <button onClick={() => setSellConfirm(false)} className="btn btn-ghost">Annuler</button>
            <button onClick={executeSell} className="btn btn-error">Revendre</button>
          </>}
        >
          <p className="text-[15px] text-lv-text-2">Tu récupères la moitié du prix d’achat. Les pièces, les meubles et les salons Discord de la maison sont supprimés, et les membres perdent l’accès.</p>
        </Modal>
      </div>
    )
  }

  return null
}
