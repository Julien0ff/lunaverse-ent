'use client'

import { useState, useEffect, useRef, useCallback, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import Image from 'next/image'
import { Papicon } from '@/components/icons/Papicon'
import { Tabs } from '@/components/ui/Tabs'
import { Spinner } from '@/components/ui/Spinner'
import NotificationCenter from '@/components/NotificationCenter'
import { statusColor } from '@/components/navParts'
import clsx from 'clsx'

// ── Types ───────────────────────────────────────────────────
interface Friend {
  id: string
  status: 'pending' | 'accepted'
  friend_id: string
  username: string
  avatar_url: string | null
  discord_status?: string
  is_initiator: boolean
  created_at: string
}

interface Message {
  id: string
  sender_id: string
  receiver_id: string
  content: string
  read: boolean
  created_at: string
  sender?: { username: string; avatar_url: string | null }
  receiver?: { username: string; avatar_url: string | null }
}

export default function MessagesPage() {
  return (
    <Suspense fallback={null}>
      <MessagesPageContent />
    </Suspense>
  )
}

function MessagesPageContent() {
  const { profile, supabase, refreshProfile } = useAuth()
  const { t } = useLanguage()
  const searchParams = useSearchParams()
  const chatWith = searchParams.get('chat')
  
  const [activeTab, setActiveTab] = useState<'chat' | 'friends'>('chat')
  const [friends, setFriends] = useState<Friend[]>([])
  
  // Chats states
  const [selectedFriend, setSelectedFriend] = useState<Friend | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [msgInput, setMsgInput] = useState('')
  const [loadingMsgs, setLoadingMsgs] = useState(false)
  const [uploading, setUploading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Friends states
  const [addFriendInput, setAddFriendInput] = useState('')
  const [userSuggestions, setUserSuggestions] = useState<any[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // ── Friends API ────────────────────────────────────────────
  const loadFriends = useCallback(async () => {
    const res = await fetch('/api/friends')
    if (res.ok) {
      const data = await res.json()
      setFriends(data.friends || [])
      
      // Handle auto-select from query param
      if (chatWith) {
        const friend = data.friends.find((f: any) => f.username === chatWith)
        if (friend) {
          setSelectedFriend(friend)
          setActiveTab('chat')
        }
      }
    }
  }, [chatWith])

  // ── Initialization ─────────────────────────────────────────
  useEffect(() => {
    if (profile) loadFriends()
  }, [profile, loadFriends])

  useEffect(() => {
    if (selectedFriend) {
      loadMessages(selectedFriend.friend_id)
      const interval = setInterval(() => loadMessages(selectedFriend.friend_id, true), 3000)
      return () => clearInterval(interval)
    }
  }, [selectedFriend])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text })
    setTimeout(() => setToast(null), 4000)
  }

  // ── Autocomplete Search ─────────────────────────────────────
  useEffect(() => {
    if (!addFriendInput.trim() || addFriendInput.length < 2) {
      setUserSuggestions([])
      return
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/bank/search-users?q=${encodeURIComponent(addFriendInput)}`)
        if (res.ok) {
          const data = await res.json()
          setUserSuggestions(data.users || [])
        }
      } catch (e) {}
    }, 300)
    return () => clearTimeout(timer)
  }, [addFriendInput])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest('[data-friend-search]')) {
        setShowSuggestions(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])


  const handleFriendAction = async (action: 'add' | 'accept' | 'reject' | 'remove', targetId?: string) => {
    const payload: any = { action }
    if (action === 'add') {
      if (targetId) {
        payload.target_id = targetId
      } else {
        if (!addFriendInput.trim()) return
        payload.target_username = addFriendInput.trim()
      }
      setAddFriendInput('')
      setShowSuggestions(false)
    } else {
      payload.target_id = targetId
    }

    const res = await fetch('/api/friends', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    const data = await res.json()
    if (res.ok) {
      showToast('success', action === 'add' ? 'Demande envoyée' : 'Action effectuée')
      setAddFriendInput('')
      loadFriends()
    } else {
      showToast('error', data.error || 'Erreur')
    }
  }

  // ── Messages API ───────────────────────────────────────────
  const loadMessages = async (friendId: string, silent = false) => {
    if (!silent) setLoadingMsgs(true)
    const res = await fetch(`/api/messages?friend_id=${friendId}`)
    if (res.ok) {
      const data = await res.json()
      setMessages(prev => {
        if (prev.length !== data.messages.length) return data.messages;
        if (prev.length > 0 && data.messages.length > 0 && prev[prev.length - 1].id !== data.messages[data.messages.length - 1].id) {
          return data.messages
        }
        return prev;
      })
    }
    if (!silent) setLoadingMsgs(false)
  }

  const sendMessage = async (e?: React.FormEvent, directContent?: string) => {
    if (e) e.preventDefault()
    const content = directContent || msgInput.trim()
    if (!content || !selectedFriend) return
    if (!directContent) setMsgInput('')

    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ receiver_id: selectedFriend.friend_id, content })
    })
    
    if (res.ok) {
      loadMessages(selectedFriend.friend_id, true)
    } else {
      const data = await res.json()
      showToast('error', data.error || 'Erreur d\'envoi')
    }
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !selectedFriend || !profile) return
    
    setUploading(true)
    try {
      const fileExt = file.name.split('.').pop()
      const fileName = `${Math.random()}.${fileExt}`
      const filePath = `${profile.id}/${fileName}`

      const { data, error } = await (supabase as any).storage
        .from('chat-images')
        .upload(filePath, file)

      if (error) throw error

      const { data: { publicUrl } } = (supabase as any).storage
        .from('chat-images')
        .getPublicUrl(filePath)

      await sendMessage(undefined, publicUrl)
      showToast('success', 'Image envoyée')
    } catch (err: any) {
      showToast('error', 'Erreur d\'upload : ' + err.message)
    } finally {
      setUploading(false)
    }
  }

  // ── Computed ───────────────────────────────────────────────
  const acceptedFriends = friends.filter(f => f.status === 'accepted')
  const pendingRequests = friends.filter(f => f.status === 'pending' && !f.is_initiator)
  const sentRequests = friends.filter(f => f.status === 'pending' && f.is_initiator)

  const avatar = (url: string | null | undefined) => url || 'https://cdn.discordapp.com/embed/avatars/0.png'
  const STATUS_LABEL: Record<string, string> = { online: 'En ligne', idle: 'Absent', dnd: 'Ne pas déranger' }

  return (
    <div className="relative flex h-full w-full overflow-hidden">
      {toast && (
        <div role="status" className={clsx(
          'lv-sheet fixed left-1/2 top-[calc(16px+var(--lv-safe-top))] z-[3000] flex -translate-x-1/2 items-center gap-2 rounded-[14px] bg-lv-card px-4 py-3 text-[14px] font-semibold shadow-2xl',
          toast.type === 'success' ? 'text-lv-positive' : 'text-lv-negative'
        )}>
          <Papicon name={toast.type === 'success' ? 'check' : 'alert-triangle'} size={18} /> {toast.text}
        </div>
      )}

      {/* Contacts */}
      <aside className={clsx('w-full flex-shrink-0 flex-col border-r border-lv-line md:flex md:w-80', selectedFriend ? 'hidden' : 'flex')}>
        <div className="space-y-4 p-4">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-[24px] font-extrabold tracking-[-.03em] text-lv-text">{t('messages_page.title')}</h1>
            <div className="md:hidden"><NotificationCenter /></div>
          </div>
          <Tabs
            label="Messagerie"
            value={activeTab}
            onChange={setActiveTab}
            tabs={[
              { id: 'chat', label: t('messages_page.tab_chat'), icon: 'text-bubble' },
              { id: 'friends', label: t('messages_page.tab_friends'), icon: 'user', count: pendingRequests.length },
            ]}
          />
        </div>

        {activeTab === 'chat' && (
          <div className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
            {acceptedFriends.length === 0 && (
              <div className="px-4 py-10 text-center">
                <Papicon name="text-bubble" size={28} className="mx-auto text-lv-muted" />
                <p className="mt-2 text-[14px] text-lv-muted">{t('messages_page.no_friends_desc')}</p>
                <button onClick={() => setActiveTab('friends')} className="btn btn-ghost mt-4">Ajouter un ami</button>
              </div>
            )}
            {acceptedFriends.map(f => (
              <button
                key={f.id}
                onClick={() => setSelectedFriend(f)}
                aria-current={selectedFriend?.id === f.id ? 'true' : undefined}
                className={clsx('lv-press flex min-h-[60px] w-full items-center gap-3 rounded-[14px] px-3 py-2 text-left',
                  selectedFriend?.id === f.id ? 'bg-[var(--lv-active)]' : 'hover:bg-[var(--lv-active)]')}
              >
                <span className="relative flex-shrink-0">
                  <Image src={avatar(f.avatar_url)} alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover" />
                  <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[var(--lv-panel)]" style={{ background: statusColor(f.discord_status) }} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-lv-text">{f.username}</span>
                  <span className="block truncate text-[12px] text-lv-muted">{STATUS_LABEL[f.discord_status ?? ''] ?? 'Hors ligne'}</span>
                </span>
                <Papicon name="chevron-right" size={16} className="text-lv-muted" />
              </button>
            ))}
          </div>
        )}

        {activeTab === 'friends' && (
          <div className="flex-1 space-y-6 overflow-y-auto px-4 pb-4">
            <div className="relative" data-friend-search>
              <label htmlFor="add-friend" className="mb-2 block text-[13px] font-semibold text-lv-text-2">{t('messages_page.add_friend')}</label>
              <div className="flex gap-2">
                <input
                  id="add-friend"
                  type="text"
                  placeholder="Pseudo ou identité RP…"
                  className="lv-input"
                  value={addFriendInput}
                  onChange={e => { setAddFriendInput(e.target.value); setShowSuggestions(true) }}
                  onFocus={() => setShowSuggestions(true)}
                />
                <button onClick={() => handleFriendAction('add')} aria-label="Envoyer la demande" className="btn btn-primary !px-3">
                  <Papicon name="plus" size={20} />
                </button>
              </div>
              {showSuggestions && userSuggestions.length > 0 && (
                <div className="absolute left-0 top-full z-50 mt-2 max-h-56 w-full overflow-y-auto rounded-[14px] border border-lv-line bg-lv-card shadow-2xl">
                  {userSuggestions.map(u => (
                    <button key={u.id} onClick={() => handleFriendAction('add', u.id)}
                      className="flex min-h-[48px] w-full items-center gap-3 px-3 text-left text-[14px] hover:bg-lv-card-hover">
                      <Image src={avatar(u.avatar_url)} width={28} height={28} alt="" className="rounded-full" />
                      <span className="truncate font-semibold text-lv-text">{u.nickname_rp || u.username}</span>
                      <span className="ml-auto truncate text-[12px] text-lv-muted">{u.username}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {pendingRequests.length > 0 && (
              <section>
                <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-[.08em] text-lv-muted">{t('messages_page.pending_requests')} · {pendingRequests.length}</h2>
                <ul className="space-y-1">
                  {pendingRequests.map(r => (
                    <li key={r.id} className="flex min-h-[56px] items-center gap-3 rounded-[14px] bg-lv-card px-3">
                      <Image src={avatar(r.avatar_url)} width={32} height={32} alt="" className="rounded-full" />
                      <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-lv-text">{r.username}</span>
                      <button onClick={() => handleFriendAction('accept', r.friend_id)} aria-label={`Accepter ${r.username}`} className="lv-press flex h-11 w-11 items-center justify-center rounded-xl text-lv-positive hover:bg-lv-card-hover"><Papicon name="check" size={18} /></button>
                      <button onClick={() => handleFriendAction('reject', r.friend_id)} aria-label={`Refuser ${r.username}`} className="lv-press flex h-11 w-11 items-center justify-center rounded-xl text-lv-negative hover:bg-lv-card-hover"><Papicon name="cross" size={18} /></button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {sentRequests.length > 0 && (
              <section>
                <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-[.08em] text-lv-muted">Demandes envoyées · {sentRequests.length}</h2>
                <ul className="space-y-1">
                  {sentRequests.map(r => (
                    <li key={r.id} className="flex min-h-[48px] items-center gap-3 px-3">
                      <Image src={avatar(r.avatar_url)} width={28} height={28} alt="" className="rounded-full" />
                      <span className="min-w-0 flex-1 truncate text-[14px] text-lv-text-2">{r.username}</span>
                      <span className="text-[12px] text-lv-muted">En attente</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-[.08em] text-lv-muted">{t('messages_page.accepted')} · {acceptedFriends.length}</h2>
              <ul className="space-y-0.5">
                {acceptedFriends.map(f => (
                  <li key={f.id} className="flex min-h-[52px] items-center gap-3 rounded-[14px] px-3 hover:bg-[var(--lv-active)]">
                    <Image src={avatar(f.avatar_url)} width={32} height={32} alt="" className="rounded-full" />
                    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-lv-text">{f.username}</span>
                    <button onClick={() => handleFriendAction('remove', f.friend_id)} aria-label={`Retirer ${f.username}`} className="lv-press flex h-11 w-11 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-negative">
                      <Papicon name="trash" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </aside>

      {/* Conversation */}
      <section className={clsx('min-w-0 flex-1 flex-col md:flex', selectedFriend ? 'flex' : 'hidden')}>
        {activeTab !== 'chat' || !selectedFriend ? (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <Papicon name="text-bubble" size={40} className="text-lv-muted" />
            <p className="mt-3 text-[17px] font-bold text-lv-text">{t('messages_page.select_conversation')}</p>
            <p className="mt-1 text-[14px] text-lv-muted">{t('messages_page.select_desc')}</p>
          </div>
        ) : (
          <>
            <header className="flex h-16 flex-shrink-0 items-center gap-3 border-b border-lv-line px-3 md:px-6">
              <button onClick={() => setSelectedFriend(null)} aria-label="Retour aux conversations" className="lv-press flex h-11 w-11 items-center justify-center rounded-xl text-lv-text hover:bg-lv-card md:hidden">
                <Papicon name="chevron-left" size={22} />
              </button>
              <Image src={avatar(selectedFriend.avatar_url)} alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover" />
              <div className="min-w-0">
                <h2 className="truncate text-[16px] font-bold text-lv-text">{selectedFriend.username}</h2>
                <p className="flex items-center gap-1.5 text-[12px] text-lv-muted">
                  <span className="h-2 w-2 rounded-full" style={{ background: statusColor(selectedFriend.discord_status) }} />
                  {STATUS_LABEL[selectedFriend.discord_status ?? ''] ?? 'Hors ligne'}
                </p>
              </div>
            </header>

            <div className="flex-1 space-y-1 overflow-y-auto px-3 py-5 md:px-6">
              {loadingMsgs && messages.length === 0 ? (
                <div className="flex justify-center py-10 text-lv-muted"><Spinner className="h-6 w-6" /></div>
              ) : messages.length === 0 ? (
                <p className="py-16 text-center text-[15px] text-lv-muted">Dis bonjour à {selectedFriend.username} !</p>
              ) : (
                messages.map((m, i) => {
                  const isMe = m.sender_id === profile?.id
                  const grouped = i > 0 && messages[i - 1].sender_id === m.sender_id
                  const isImage = m.content.startsWith('http') && /\.(jpeg|jpg|gif|png|webp|svg)/i.test(m.content)
                  return (
                    <div key={m.id} className={clsx('flex flex-col', isMe ? 'items-end' : 'items-start', !grouped && 'pt-3')}>
                      {!grouped && (
                        <span className="mb-1 px-1 text-[11px] text-lv-muted">
                          {isMe ? 'Toi' : selectedFriend.username} · {new Date(m.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                      <div
                        className={clsx('max-w-[85%] overflow-hidden rounded-[18px] text-[14px] leading-relaxed md:max-w-[70%]',
                          isImage ? 'p-1' : 'px-4 py-2.5',
                          isMe ? 'rounded-br-[6px] text-white' : 'rounded-bl-[6px] bg-lv-card text-lv-text')}
                        style={{ wordBreak: 'break-word', whiteSpace: 'pre-wrap', ...(isMe ? { background: 'var(--lv-gradient)' } : {}) }}
                      >
                        {isImage ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.content} alt="Image envoyée" className="max-h-80 max-w-full cursor-zoom-in rounded-[14px] object-contain md:max-w-xs" onClick={() => window.open(m.content, '_blank')} />
                        ) : m.content}
                      </div>
                    </div>
                  )
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={sendMessage} className="flex flex-shrink-0 items-center gap-2 border-t border-lv-line p-3 md:px-6">
              <button type="button" disabled={uploading} onClick={() => fileInputRef.current?.click()} aria-label="Envoyer une image"
                className="lv-press flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card hover:text-lv-text">
                {uploading ? <Spinner /> : <Papicon name="gallery" size={20} />}
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
              <input
                type="text"
                value={msgInput}
                onChange={e => setMsgInput(e.target.value)}
                placeholder={t('messages_page.write_message')}
                aria-label={t('messages_page.write_message')}
                className="lv-input"
              />
              <button type="submit" disabled={!msgInput.trim() || uploading} aria-label="Envoyer" className="btn btn-primary !px-3 disabled:opacity-50">
                <Papicon name="arrow-right-up" size={20} />
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  )
}
