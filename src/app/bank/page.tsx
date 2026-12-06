'use client'

import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { Papicon, type PapiconName } from '@/components/icons/Papicon'
import { Card } from '@/components/ui/Card'
import { MoneyCard } from '@/components/ui/MoneyCard'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Amount } from '@/components/ui/Amount'
import { formatEuros } from '@/lib/format'
import clsx from 'clsx'

interface Transaction {
  id: string
  from_user_id: string | null
  to_user_id: string | null
  amount: number
  type: string
  description: string
  created: string
  created_at: string
}

export default function Bank() {
  const { profile, roles, user, refreshProfile } = useAuth()
  const { t } = useLanguage()
  const [activeTab, setActiveTab] = useState<'send' | 'history' | 'daily' | 'declarations'>('send')
  const [recipient, setRecipient] = useState('')
  const [recipientSearch, setRecipientSearch] = useState('')
  const [recipientPickerOpen, setRecipientPickerOpen] = useState(false)
  const [recipientSuggestions, setRecipientSuggestions] = useState<any[]>([])
  const [amount, setAmount] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [pendingBonuses, setPendingBonuses] = useState<any[]>([])
  const [declarations, setDeclarations] = useState<any[]>([])
  const [dirtySources, setDirtySources] = useState<any[]>([])
  const [selectedSourceId, setSelectedSourceId] = useState<string>('')
  
  const [decReason, setDecReason] = useState('')

  const loadTransactions = useCallback(async () => {
    if (!profile?.id) return
    try {
      const response = await fetch('/api/bank/transactions')
      const data = await response.json()
      if (data.items) {
        setTransactions(data.items as Transaction[])
      }
    } catch (error) {
      console.error('Error loading transactions:', error)
    }
  }, [profile?.id])

  const loadPendingBonuses = useCallback(async () => {
    if (!profile?.id) return
    try {
      const res = await fetch('/api/taxes')
      const data = await res.json()
      if (data.items) {
        setPendingBonuses(data.items.filter((i: any) => Number(i.amount) < 0))
      }
    } catch (err) {
      console.error('Error loading rewards:', err)
    }
  }, [profile?.id])

  const loadDeclarations = useCallback(async () => {
    if (!profile?.id) return
    try {
      const res = await fetch('/api/bank/declare')
      if (res.ok) {
        const contentType = res.headers.get('content-type')
        if (contentType && contentType.includes('application/json')) {
          const data = await res.json()
          if (data.declarations) {
            setDeclarations(data.declarations)
          }
        }
      }
    } catch (err) {
      console.error('Error loading declarations:', err)
    }
  }, [profile?.id])

  const loadDirtySources = useCallback(async () => {
    if (!profile?.id) return
    try {
      const res = await fetch('/api/bank/dirty-sources')
      const data = await res.json()
      if (data.sources) {
        setDirtySources(data.sources)
      }
    } catch (err) {
      console.error('Error loading sources:', err)
    }
  }, [profile?.id])

  useEffect(() => {
    if (profile?.id) {
      loadTransactions()
      loadPendingBonuses()
      loadDeclarations()
      loadDirtySources()
    }
  }, [profile?.id, loadTransactions, loadPendingBonuses, loadDeclarations, loadDirtySources])

  useEffect(() => {
    const searchUsers = async () => {
      if (!recipientSearch || recipientSearch.length < 2) {
        setRecipientSuggestions([])
        return
      }
      try {
        const res = await fetch(`/api/bank/search-users?q=${encodeURIComponent(recipientSearch)}`)
        const data = await res.json()
        setRecipientSuggestions(data.users || [])
      } catch (err) {
        console.error('Search error:', err)
      }
    }
    const timer = setTimeout(searchUsers, 300)
    return () => clearTimeout(timer)
  }, [recipientSearch])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest('[data-recipient-picker]')) setRecipientPickerOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const canClaimDaily = () => {
    if (!profile?.last_daily) return true
    const lastClaim = new Date(profile.last_daily)
    const now = new Date()
    const diff = now.getTime() - lastClaim.getTime()
    const hours = diff / (1000 * 60 * 60)
    return hours >= 24
  }

  const getTimeUntilDaily = () => {
    if (!profile?.last_daily) return t('bank_page.available')
    const lastClaim = new Date(profile.last_daily)
    const nextClaim = new Date(lastClaim.getTime() + 24 * 60 * 60 * 1000)
    const now = new Date()
    const diff = nextClaim.getTime() - now.getTime()
    if (diff <= 0) return t('bank_page.available')
    const hours = Math.floor(diff / (1000 * 60 * 60))
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
    return `${hours}h ${minutes}min`
  }

  const handleTransfer = async () => {
    if (!recipient || !amount || parseFloat(amount) <= 0) {
      setMessage({ type: 'error', text: t('bank_page.invalid_amount') })
      return
    }

    setLoading(true)
    setMessage(null)

    try {
      const response = await fetch('/api/bank/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'transfer',
          amount: parseFloat(amount),
          recipient
        })
      })

      const data = await response.json()

      if (response.ok) {
        setMessage({ type: 'success', text: t('bank_page.transfer_success').replace('{amount}', amount) })
        setRecipient('')
        setRecipientSearch('')
        setAmount('')
        await refreshProfile()
        await loadTransactions()
      } else {
        setMessage({ type: 'error', text: data.error || t('bank_page.error_occurred') })
      }
    } catch (error) {
      setMessage({ type: 'error', text: t('bank_page.connection_error') })
    } finally {
      setLoading(false)
    }
  }

  const handleClaimDaily = async () => {
    setLoading(true)
    setMessage(null)
    try {
      const response = await fetch('/api/bank/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'daily' })
      })
      const data = await response.json()
      if (response.ok) {
        setMessage({ type: 'success', text: t('bank_page.daily_success') })
        await refreshProfile()
        await loadTransactions()
      } else {
        setMessage({ type: 'error', text: data.error || t('bank_page.error_occurred') })
      }
    } catch (error) {
      setMessage({ type: 'error', text: t('bank_page.connection_error') })
    } finally {
      setLoading(false)
    }
  }

  const handleDeclare = async () => {
    if (!selectedSourceId || !decReason) {
      setMessage({ type: 'error', text: t('bank_page.select_source_reason') })
      return
    }
    const source = dirtySources.find(s => s.id === selectedSourceId)
    if (!source) return
    setLoading(true)
    setMessage(null)
    try {
      const res = await fetch('/api/bank/declare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceId: selectedSourceId,
          amount: source.amount,
          reason: decReason
        })
      })
      const data = await res.json()
      if (res.ok) {
        setMessage({ type: 'success', text: t('bank_page.declaration_sent') })
        setSelectedSourceId('')
        setDecReason('')
        await refreshProfile()
        await loadDeclarations()
        await loadDirtySources()
      } else {
        setMessage({ type: 'error', text: data.error || 'Erreur' })
      }
    } catch (e) {
      setMessage({ type: 'error', text: 'Erreur de connexion' })
    } finally {
      setLoading(false)
    }
  }

  const handleClaimBonus = async (bonusId: string) => {
    setLoading(true)
    setMessage(null)
    try {
      const res = await fetch('/api/taxes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ debtIds: [bonusId] })
      })
      const data = await res.json()
      if (res.ok) {
        setMessage({ type: 'success', text: t('bank_page.bonus_success') })
        await refreshProfile()
        await loadTransactions()
        await loadPendingBonuses()
      } else {
        setMessage({ type: 'error', text: data.error || 'Erreur lors de la récupération' })
      }
    } catch (e) {
      setMessage({ type: 'error', text: 'Erreur de connexion' })
    } finally {
      setLoading(false)
    }
  }

  const dirtyBalance = Number((profile as any)?.dirty_balance ?? 0)
  const dailyReady = canClaimDaily()
  const openTab = (tab: typeof activeTab) => {
    setActiveTab(tab)
    requestAnimationFrame(() => document.getElementById('bank-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const TABS: { id: typeof activeTab; label: string; icon: PapiconName }[] = [
    { id: 'send', label: t('bank_page.tab_send'), icon: 'card' },
    { id: 'daily', label: t('bank_page.tab_rewards'), icon: 'sparkles' },
    { id: 'history', label: t('bank_page.tab_history'), icon: 'clock' },
    { id: 'declarations', label: t('bank_page.tab_declarations'), icon: 'newspaper' },
  ]

  const statusTone = (status: string) =>
    status === 'accepted' ? 'bg-[rgba(126,224,168,.14)] text-lv-positive'
      : status === 'refused' ? 'bg-[rgba(255,138,138,.14)] text-lv-negative'
      : 'bg-[rgba(254,231,92,.12)] text-[#FEE75C]'

  return (
    <div>
      <PageHeader title="Banque" subtitle="Ton argent, tes virements et ton historique" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MoneyCard
          className="lg:col-span-2"
          index={0}
          label="Compte courant"
          amount={profile?.balance ?? 0}
          chips={dailyReady ? ['Daily disponible'] : []}
          actions={
            <>
              <button
                onClick={() => openTab('send')}
                className="lv-press min-h-[44px] rounded-[14px] bg-white px-5 text-[14px] font-bold text-[#000044]"
              >
                Envoyer de l&apos;argent
              </button>
              {dailyReady && (
                <button
                  onClick={handleClaimDaily}
                  disabled={loading}
                  className="lv-press min-h-[44px] rounded-[14px] bg-white/15 px-5 text-[14px] font-bold text-white hover:bg-white/20 disabled:opacity-60"
                >
                  Récupérer le daily · {formatEuros(50)}
                </button>
              )}
            </>
          }
        />

        <Card as="div" index={1} className="flex flex-col">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-lv-text-2">
            <Papicon name="sparkles" size={18} className="text-lv-accent" /> {t('bank_page.dirty_money')}
          </p>
          <p className="mt-2 text-[32px] font-extrabold tracking-[-.04em] text-lv-text [overflow-wrap:anywhere]">
            <Amount value={dirtyBalance} />
          </p>
          <p className="mt-1 text-[13px] text-lv-muted">
            {dirtySources.length > 0 ? `${dirtySources.length} source${dirtySources.length > 1 ? 's' : ''} à déclarer` : 'Rien à déclarer'}
          </p>
          <button
            onClick={() => openTab('declarations')}
            className="lv-press mt-auto pt-4 inline-flex min-h-[44px] items-center gap-1 self-start text-[14px] font-semibold text-lv-accent"
          >
            Déclarer <Papicon name="chevron-right" size={16} />
          </button>
        </Card>
      </div>

      {message && (
        <p
          role="status"
          className={clsx(
            'mt-4 rounded-[14px] px-4 py-3 text-[14px] font-semibold',
            message.type === 'success' ? 'bg-[rgba(126,224,168,.12)] text-lv-positive' : 'bg-[rgba(255,138,138,.12)] text-lv-negative'
          )}
        >
          {message.text}
        </p>
      )}

      <div id="bank-section" className="mt-6 scroll-mt-6">
        <div role="tablist" aria-label="Sections de la banque" className="mb-4 flex gap-2 overflow-x-auto no-scrollbar">
          {TABS.map(tab => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={clsx(
                'lv-press flex min-h-[44px] flex-shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-semibold',
                activeTab === tab.id ? 'bg-lv-text text-lv-bg' : 'bg-lv-card text-lv-text-2 hover:bg-lv-card-hover'
              )}
            >
              <Papicon name={tab.icon} size={18} /> {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'send' && (
          <Card index={2}>
            <h2 className="text-[18px] font-bold text-lv-text">{t('bank_page.new_transfer')}</h2>
            <p className="mt-1 text-[14px] text-lv-muted">{t('bank_page.transfer_desc')}</p>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="relative" data-recipient-picker>
                <label className="mb-2 block text-[13px] font-semibold text-lv-text-2">{t('bank_page.recipient')}</label>
                <button
                  className="glass-input flex min-h-[44px] w-full items-center justify-between text-left"
                  onClick={() => setRecipientPickerOpen(!recipientPickerOpen)}
                  aria-expanded={recipientPickerOpen}
                >
                  <span className={clsx('truncate', !recipient && 'text-lv-muted')}>
                    {recipient ? recipient : t('bank_page.select_recipient')}
                  </span>
                  <Papicon name="chevron-right" size={16} className={clsx('transition-transform', recipientPickerOpen ? '-rotate-90' : 'rotate-90')} />
                </button>
                {recipientPickerOpen && (
                  <div className="absolute left-0 top-full z-50 mt-2 flex max-h-64 w-full flex-col overflow-y-auto rounded-[14px] border border-lv-line bg-lv-card shadow-2xl custom-scrollbar">
                    <div className="sticky top-0 z-10 border-b border-lv-line bg-lv-card p-2">
                      <input
                        type="text"
                        placeholder={t('bank_page.search_by_name')}
                        className="glass-input w-full !py-1.5 !text-sm"
                        value={recipientSearch}
                        onChange={e => setRecipientSearch(e.target.value)}
                        onClick={e => e.stopPropagation()}
                        autoFocus
                      />
                    </div>
                    {recipientSuggestions.length === 0 ? (
                      <div className="p-4 text-center text-[13px] text-lv-muted">
                        {recipientSearch.length < 2 ? t('bank_page.type_2_chars') : t('bank_page.no_user_found')}
                      </div>
                    ) : (
                      recipientSuggestions.map(u => (
                        <button
                          key={u.id}
                          onClick={() => {
                            setRecipient(u.username)
                            setRecipientPickerOpen(false)
                          }}
                          className={clsx('flex min-h-[44px] w-full items-center gap-3 px-3 py-2 text-left text-[14px] hover:bg-lv-card-hover', recipient === u.username && 'text-lv-accent')}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={u.avatar_url || 'https://cdn.discordapp.com/embed/avatars/0.png'} alt="" className="h-8 w-8 rounded-full object-cover" />
                          <span className="truncate font-semibold text-lv-text">{u.username}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
              <div>
                <label htmlFor="bank-amount" className="mb-2 block text-[13px] font-semibold text-lv-text-2">{t('bank_page.amount')}</label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lv-muted">€</span>
                  <input
                    id="bank-amount"
                    type="number"
                    inputMode="decimal"
                    placeholder="0,00"
                    className="glass-input !pl-10 min-h-[44px]"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <button onClick={handleTransfer} disabled={loading} className="btn btn-primary mt-5 w-full text-[15px]">
              {loading ? t('bank_page.processing') : t('bank_page.confirm_transfer')}
            </button>
          </Card>
        )}

        {activeTab === 'history' && (
          <Card index={2}>
            <h2 className="mb-4 text-[18px] font-bold text-lv-text">{t('bank_page.tx_history')}</h2>
            {transactions.length > 0 ? (
              <ul className="divide-y divide-[var(--lv-line)]">
                {transactions.map((tx) => {
                  const isPending = tx.description?.startsWith('PENDING:')
                  const displayDesc = (isPending ? tx.description.replace('PENDING: ', '') : tx.description)?.replace(/\*\*/g, '')
                  const isOutgoing = tx.from_user_id === profile?.id || tx.amount < 0
                  const label = displayDesc || tx.type
                  return (
                    <li key={tx.id} className="flex items-center gap-3 py-3">
                      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-lv-card-hover text-[15px] font-bold text-lv-text-2">
                        {(label || '?').trim().charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-[14px] font-semibold text-lv-text">{label}</p>
                          {isPending && (
                            <span className="flex-shrink-0 rounded-md bg-[rgba(254,231,92,.12)] px-1.5 py-0.5 text-[11px] font-semibold text-[#FEE75C]">
                              {t('bank_page.pending')}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[12px] text-lv-muted">
                          {new Date(tx.created_at || tx.created).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {tx.type}
                        </p>
                      </div>
                      <Amount
                        value={isOutgoing ? -Math.abs(tx.amount) : Math.abs(tx.amount)}
                        sign
                        className={clsx('flex-shrink-0 text-[15px] font-bold', isOutgoing ? 'text-lv-text' : 'text-lv-positive')}
                      />
                    </li>
                  )
                })}
              </ul>
            ) : (
              <EmptyState icon="clock" text={t('bank_page.no_tx')} />
            )}
          </Card>
        )}

        {activeTab === 'daily' && (
          <Card index={2}>
            <h2 className="mb-4 text-[18px] font-bold text-lv-text">{t('bank_page.rewards_title')}</h2>
            <ul className="space-y-3">
              {pendingBonuses.map((bonus) => (
                <li key={bonus.id} className="flex flex-wrap items-center gap-4 rounded-[18px] bg-lv-card-hover p-4">
                  <Papicon name="crown" size={22} className="text-lv-accent" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-lv-text [overflow-wrap:anywhere]">{bonus.reason}</p>
                    <p className="text-[12px] text-lv-muted">{t('bank_page.exceptional_reward')}</p>
                  </div>
                  <p className="text-[18px] font-extrabold text-lv-positive">{formatEuros(Math.abs(bonus.amount), { sign: true })}</p>
                  <button onClick={() => handleClaimBonus(bonus.id)} disabled={loading} className="btn btn-primary">
                    {loading ? '…' : t('bank_page.claim')}
                  </button>
                </li>
              ))}
              <li className="flex flex-wrap items-center gap-4 rounded-[18px] bg-lv-card-hover p-4">
                <Papicon name="sparkles" size={22} className="text-lv-accent" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-lv-text">{t('bank_page.daily_reward')}</p>
                  <p className="text-[12px] text-lv-muted">
                    {dailyReady ? t('bank_page.ready_to_claim') : t('bank_page.next_in').replace('{time}', getTimeUntilDaily())}
                  </p>
                </div>
                <p className="text-[18px] font-extrabold text-lv-text">{formatEuros(50, { sign: true })}</p>
                <button
                  onClick={handleClaimDaily}
                  disabled={!dailyReady || loading}
                  className={clsx('btn', dailyReady ? 'btn-primary' : 'btn-ghost opacity-50')}
                >
                  {dailyReady ? t('bank_page.claim') : t('bank_page.wait')}
                </button>
              </li>
            </ul>
            {pendingBonuses.length === 0 && !dailyReady && (
              <p className="mt-4 text-[14px] text-lv-muted">{t('bank_page.no_more_rewards')} {t('bank_page.come_back')}</p>
            )}
          </Card>
        )}

        {activeTab === 'declarations' && (
          <div className="space-y-4">
            <Card index={2}>
              <h2 className="text-[18px] font-bold text-lv-text">{t('bank_page.laundering_title')}</h2>
              <p className="mt-1 text-[14px] text-lv-muted">{t('bank_page.laundering_desc')}</p>

              <p className="mb-3 mt-5 text-[11px] font-semibold uppercase tracking-[.08em] text-lv-muted">{t('bank_page.dirty_sources')}</p>
              {dirtySources.length === 0 ? (
                <EmptyState icon="check" text={`${t('bank_page.no_dirty')} Vos finances sont en règle.`} />
              ) : (
                <div className="grid max-h-[300px] gap-2 overflow-y-auto pr-1 custom-scrollbar">
                  {dirtySources.map((source: any) => {
                    const selected = selectedSourceId === source.id
                    return (
                      <button
                        key={source.id}
                        onClick={() => {
                          setSelectedSourceId(source.id)
                          if (!decReason) setDecReason(`Blanchiment : ${source.source} (${source.amount}€)`)
                        }}
                        aria-pressed={selected}
                        className={clsx(
                          'lv-press flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[16px] p-4 text-left',
                          selected ? 'bg-[var(--lv-active)] ring-1 ring-[var(--lv-accent)]' : 'bg-lv-card-hover hover:bg-[var(--lv-active)]'
                        )}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-lv-text">{source.source}</p>
                          <p className="truncate text-[12px] text-lv-muted">{source.details} · {new Date(source.created_at).toLocaleDateString('fr-FR')}</p>
                        </div>
                        <p className="flex-shrink-0 font-bold text-lv-text">{formatEuros(Number(source.amount))}</p>
                      </button>
                    )
                  })}
                </div>
              )}

              {selectedSourceId && (
                <div className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="bank-justif" className="mb-2 block text-[13px] font-semibold text-lv-text-2">{t('bank_page.justification')}</label>
                    <textarea
                      id="bank-justif"
                      placeholder={t('bank_page.justification_placeholder')}
                      className="glass-input min-h-[120px] resize-none"
                      value={decReason}
                      onChange={(e) => setDecReason(e.target.value)}
                    />
                  </div>
                  <button onClick={handleDeclare} disabled={loading} className="btn btn-primary w-full text-[15px]">
                    {loading ? t('bank_page.processing') : t('bank_page.submit_case')}
                  </button>
                </div>
              )}
            </Card>

            <Card index={3}>
              <h2 className="mb-4 text-[18px] font-bold text-lv-text">{t('bank_page.recent_requests')}</h2>
              {declarations.length > 0 ? (
                <ul className="divide-y divide-[var(--lv-line)]">
                  {declarations.map((dec) => (
                    <li key={dec.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-lv-text [overflow-wrap:anywhere]">{dec.reason}</p>
                        <p className="text-[12px] text-lv-muted">
                          {dec.source} · {new Date(dec.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <p className="font-bold text-lv-text">{formatEuros(Number(dec.amount))}</p>
                        <span className={clsx('rounded-lg px-2.5 py-1 text-[12px] font-semibold', statusTone(dec.status))}>
                          {dec.status === 'accepted' ? t('bank_page.validated') :
                           dec.status === 'refused' ? (dec.has_penalty ? 'Refusé (Amende)' : t('bank_page.refused')) :
                           t('bank_page.pending_status')}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState icon="newspaper" text={t('bank_page.no_declarations')} />
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  )
}
