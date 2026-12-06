'use client'

import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { MoneyCard } from '@/components/ui/MoneyCard'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatEuros } from '@/lib/format'
import { useState, useEffect } from 'react'
import clsx from 'clsx'

interface TaxDebt {
  id: string
  amount: number
  reason: string
  created_at: string
}

export default function Impots() {
  const { profile, refreshProfile } = useAuth()
  const { t } = useLanguage()
  const [loading, setLoading] = useState(true)
  const [paying, setPaying] = useState(false)
  const [debts, setDebts] = useState<TaxDebt[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!profile?.id) return
    
    fetch('/api/taxes')
      .then(res => res.json())
      .then(data => {
        if (data.items) {
          // Only show real debts (positive amount)
          setDebts(data.items.filter((d: any) => Number(d.amount) > 0))
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [profile?.id])

  const totalDebt = debts.reduce((sum, d) => sum + Number(d.amount), 0)

  const handlePay = async () => {
    if (!profile?.id || debts.length === 0 || paying) return
    setPaying(true)
    setErrorMsg(null)

    try {
      const debtIds = debts.map(d => d.id)
      const res = await fetch('/api/taxes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ debtIds })
      })
      const data = await res.json()

      if (res.ok) {
        setDebts([]) // clear debts
        await refreshProfile()
      } else {
        setErrorMsg(data.error || t('impots_page.payment_error'))
      }
    } catch (e) {
      setErrorMsg(t('bank_page.connection_error'))
    } finally {
      setPaying(false)
    }
  }

  return (
    <div>
      <PageHeader
        title={t('impots_page.title')}
        subtitle={<>{t('impots_page.tax_id')} · <span className="font-mono tracking-[.12em] text-lv-text-2">{profile?.discord_id || '—'}</span></>}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_1fr] lg:items-start">
        <div className="space-y-3">
          <MoneyCard
            label={t('impots_page.amount_due')}
            amount={totalDebt}
            chips={[totalDebt > 0 ? `${debts.length} avis à régler` : t('impots_page.up_to_date')]}
            actions={totalDebt > 0 ? (
              <button onClick={handlePay} disabled={paying} className="btn w-full !bg-white !text-[#000044] hover:!bg-white/90">
                {paying ? t('impots_page.paying') : `Tout régler · ${formatEuros(totalDebt)}`}
              </button>
            ) : undefined}
          />
          {totalDebt > 0 && (
            <p className="flex items-start gap-2 px-1 text-[13px] text-lv-muted">
              <Papicon name="alert-triangle" size={16} className="mt-0.5 flex-shrink-0 text-[#FEE75C]" /> {t('impots_page.unpaid_warning')}
            </p>
          )}
          {errorMsg && (
            <p role="alert" className="rounded-[14px] bg-[rgba(255,138,138,.12)] px-4 py-3 text-[14px] font-semibold text-lv-negative">{errorMsg}</p>
          )}
        </div>

        <section>
          <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[.08em] text-lv-muted">{t('impots_page.detailed_notices')}</h2>
          {loading ? (
            <div className="space-y-2">{[0, 1].map(i => <Skeleton key={i} className="h-[72px] rounded-[18px]" />)}</div>
          ) : debts.length > 0 ? (
            <ul className="space-y-2">
              {debts.map((debt, i) => (
                <li key={debt.id} className="lv-rise flex min-h-[72px] items-center gap-4 rounded-[18px] bg-lv-card px-4 py-3" style={{ '--i': i } as React.CSSProperties}>
                  <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[var(--lv-active)] text-lv-text-2">
                    <Papicon name="paper" size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-lv-text">{debt.reason}</p>
                    <p className="text-[13px] text-lv-muted">{t('impots_page.issued_on').replace('{date}', new Date(debt.created_at).toLocaleDateString('fr-FR'))}</p>
                  </div>
                  <p className="flex-shrink-0 text-[16px] font-bold tabular-nums text-lv-negative">{formatEuros(-Number(debt.amount), { sign: true })}</p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-[var(--lv-r-card)] bg-lv-card px-6 py-12 text-center">
              <Papicon name="check" size={32} className="mx-auto text-lv-positive" />
              <p className="mt-3 text-[16px] font-bold text-lv-text">{t('impots_page.no_tax')}</p>
              <p className="mt-1 text-[14px] text-lv-muted">{t('impots_page.all_paid')}</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
