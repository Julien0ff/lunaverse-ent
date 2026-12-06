'use client'

import { useState, useEffect } from 'react'
import { Papicon } from '@/components/icons/Papicon'
import { Spinner } from '@/components/ui/Spinner'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Field } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
import clsx from 'clsx'

interface PronoteStatus {
  isConnected: boolean
  tokenExpired?: boolean
  lastError?: string | null
  lastErrorAt?: string | null
  lastSyncLogs?: string[]
  lastSyncErrors?: string[]
  url?: string
  username?: string
  accountName?: string
  kind?: number
  connectedAt?: string
  lastSyncedAt?: string | null
}

export default function AdminPronotePage() {
  const [loading, setLoading] = useState(true)

  // État Pronote Direct
  const [status, setStatus] = useState<PronoteStatus | null>(null)
  const [qrInput, setQrInput] = useState('')
  const [pinInput, setPinInput] = useState('')
  const [pinUnlockInput, setPinUnlockInput] = useState('')
  const [verifyPinLoading, setVerifyPinLoading] = useState(false)
  const [pairingLoading, setPairingLoading] = useState(false)
  const [syncLoading, setSyncLoading] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [showHelp, setShowHelp] = useState(false)

  useEffect(() => {
    loadPronoteStatus()
  }, [])

  const loadPronoteStatus = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/pronote/connect')
      if (res.ok) {
        const data = await res.json()
        setStatus(data)
      }
    } catch (e) {
      console.error('Erreur chargement statut Pronote:', e)
    } finally {
      setLoading(false)
    }
  }

  const handlePairing = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!qrInput.trim() || !pinInput.trim()) {
      setFeedbackMsg({ type: 'error', text: 'Veuillez saisir les données du QR Code et votre code PIN à 4 chiffres.' })
      return
    }

    setPairingLoading(true)
    setFeedbackMsg(null)
    try {
      const res = await fetch('/api/admin/pronote/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pair', qr: qrInput, pin: pinInput }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Échec de l'association Pronote.")
      }
      setFeedbackMsg({
        type: 'success',
        text: `Compte Pronote (${data.accountName || data.username}) associé avec succès !${typeof data.coursesCount === 'number' && data.coursesCount > 0 ? ` (${data.coursesCount} cours, ${data.homeworksCount} devoirs synchronisés)` : ''}`,
      })
      setQrInput('')
      setPinInput('')
      await loadPronoteStatus()
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err.message || "Erreur lors de l'appairage." })
    } finally {
      setPairingLoading(false)
    }
  }

  const handleSyncNow = async () => {
    setSyncLoading(true)
    setFeedbackMsg(null)
    try {
      const res = await fetch('/api/admin/pronote/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync' }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erreur lors de la synchronisation.')
      const errorDetails = Array.isArray(data.syncErrors) && data.syncErrors.length > 0
        ? ` — Erreurs détectées : ${data.syncErrors.slice(0, 2).join(' ; ')}`
        : ''
      setFeedbackMsg({
        type: data.syncErrors?.length && data.coursesCount === 0 ? 'error' : 'success',
        text: `Synchronisation terminée ! (${data.coursesCount} cours traités, ${data.homeworksCount} devoirs${data.newsSent ? `, ${data.newsSent} annonce(s)/sondage(s)` : ''}${typeof data.alertsSent === 'number' ? `, ${data.alertsSent} alerte(s) Discord` : ''})${errorDetails}`,
      })
      await loadPronoteStatus()
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err.message || 'Erreur lors de la synchronisation.' })
    } finally {
      setSyncLoading(false)
    }
  }

  const handleVerifyPin = async () => {
    if (!pinUnlockInput.trim()) {
      setFeedbackMsg({ type: 'error', text: 'Veuillez saisir votre code PIN à 4 chiffres.' })
      return
    }
    setVerifyPinLoading(true)
    setFeedbackMsg(null)
    try {
      const res = await fetch('/api/admin/pronote/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify_pin', pin: pinUnlockInput.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erreur lors de la validation du code PIN.')
      setFeedbackMsg({
        type: data.warning || (data.sync?.syncErrors?.length && (data.sync?.coursesCount ?? 0) === 0) ? 'error' : 'success',
        text: data.message || `Code PIN validé avec succès ! Synchronisation terminée (${data.sync?.coursesCount ?? 0} cours, ${data.sync?.homeworksCount ?? 0} devoirs${data.sync?.newsSent ? `, ${data.sync.newsSent} actualité(s)` : ''}).`,
      })
      setPinUnlockInput('')
      await loadPronoteStatus()
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err.message || 'Erreur lors de la validation du code PIN.' })
    } finally {
      setVerifyPinLoading(false)
    }
  }

  const handleDisconnect = async () => {
    if (!confirm('Êtes-vous sûr de vouloir déconnecter le compte Pronote de l\'ENT ?')) return
    try {
      await fetch('/api/admin/pronote/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'disconnect' }),
      })
      await loadPronoteStatus()
      setQrInput('')
      setPinInput('')
      setFeedbackMsg({ type: 'success', text: 'Compte Pronote déconnecté. Veuillez générer un nouveau QR Code sur Pronote.' })
    } catch (e) {
      console.error(e)
    }
  }

  if (loading) {
    return (
      <div className="max-w-4xl">
        <Skeleton className="mb-6 h-10 w-64 rounded-xl" />
        <Skeleton className="h-[320px] rounded-[var(--lv-r-card)]" />
      </div>
    )
  }

  const expired = !!status?.tokenExpired
  const connected = !!status?.isConnected
  const statusBadge = expired
    ? <Badge tone="negative">Session expirée</Badge>
    : connected ? <Badge tone="positive">Connecté</Badge> : <Badge>Non associé</Badge>
  const needsRepair = feedbackMsg?.type === 'error' && ['expiré', 'révoqué', 'challenge', 'credentials'].some(k => feedbackMsg.text.includes(k))
  const STEPS = [
    ['Afficher le QR code', <>Sur Pronote, avec un compte qui voit les cours (vie scolaire, direction ou professeur), ouvrez <strong className="text-lv-text">« Code à flasher »</strong> en haut à droite.</>],
    ['Choisir un code PIN', <>Pronote demande un code à 4 chiffres. Gardez-le : il sert juste après.</>],
    ['Associer l’ENT', <>Collez le texte du QR code et le PIN ci-dessous. L’ENT garde ensuite la synchronisation active en continu.</>],
  ] as const

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Pronote"
        subtitle="Synchronisation de l’emploi du temps du week-end (12 h – 19 h 30) et des devoirs."
        actions={<button onClick={() => setShowHelp(!showHelp)} aria-expanded={showHelp} className="btn btn-ghost"><Papicon name="info" size={18} /> {showHelp ? 'Masquer le guide' : 'Comment associer'}</button>}
      />

      {showHelp && (
        <Card index={0} className="mb-4">
          <ol className="grid gap-4 md:grid-cols-3">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="flex gap-3">
                <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[var(--lv-accent)] text-[14px] font-bold text-white">{i + 1}</span>
                <div className="text-[14px] text-lv-text-2"><p className="mb-0.5 font-semibold text-lv-text">{title}</p>{text}</div>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <Card index={1}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span className={clsx('flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[14px]', expired ? 'bg-[rgba(255,138,138,.12)] text-lv-negative' : connected ? 'bg-[rgba(126,224,168,.12)] text-lv-positive' : 'bg-[var(--lv-active)] text-lv-muted')}>
            <Papicon name="phone" size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[17px] font-bold text-lv-text">Liaison Pronote</h2>
              {statusBadge}
              {connected && !expired && <Badge tone="accent">Synchro auto · 10 min</Badge>}
            </div>
            <p className="mt-1 text-[14px] text-lv-text-2 [overflow-wrap:anywhere]">
              {expired
                ? 'Le jeton a expiré. Associez à nouveau le compte pour relancer la synchronisation.'
                : connected
                ? <>Compte <strong className="text-lv-text">{status!.accountName || status!.username}</strong> · {status!.url}</>
                : 'Associez un compte Pronote pour synchroniser automatiquement l’emploi du temps et les devoirs.'}
            </p>
          </div>
          {(connected || expired) && (
            <div className="flex flex-wrap gap-2">
              {!expired && (
                <button onClick={handleSyncNow} disabled={syncLoading} className="btn btn-primary disabled:opacity-50">{syncLoading ? <Spinner /> : 'Synchroniser'}</button>
              )}
              <button onClick={handleDisconnect} className="btn btn-ghost">{expired ? 'Associer à nouveau' : 'Déconnecter'}</button>
            </div>
          )}
        </div>

        {expired && (
          <Notice tone="negative" className="mt-4">
            Pronote a invalidé la session mobile. Cliquez sur « Associer à nouveau », générez un nouveau QR code sur Pronote, puis validez.
          </Notice>
        )}

        {feedbackMsg && (
          <div className="mt-4 space-y-2">
            <Notice tone={feedbackMsg.type === 'success' ? 'positive' : 'negative'}>{feedbackMsg.text}</Notice>
            {needsRepair && (
              <button onClick={async () => {
                await handleDisconnect()
                setFeedbackMsg({ type: 'error', text: 'Compte déconnecté. Générez un nouveau QR code sur Pronote et collez-le ci-dessous avec votre code PIN.' })
              }} className="btn btn-ghost">Associer avec un nouveau QR code</button>
            )}
          </div>
        )}

        {connected ? (
          <div className="mt-5 space-y-4 border-t border-lv-line pt-5">
            <dl className="grid gap-3 sm:grid-cols-3">
              {[
                ['Dernière synchro', status!.lastSyncedAt ? new Date(status!.lastSyncedAt).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Jamais'],
                ['Créneaux', 'Samedi et dimanche, 12 h – 19 h 30'],
                ['Classes', '3GA (2GT1, 3PM, 2PRO1 masquées)'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-[14px] bg-[var(--lv-active)] px-4 py-3">
                  <dt className="text-[12px] text-lv-muted">{k}</dt>
                  <dd className="text-[14px] font-semibold text-lv-text">{v}</dd>
                </div>
              ))}
            </dl>

            <div className="rounded-[16px] bg-[var(--lv-active)] p-4">
              <p className="flex items-center gap-2 text-[14px] font-semibold text-lv-text"><Papicon name="lock" size={16} /> Code PIN de confirmation</p>
              <p className="mt-1 text-[13px] text-lv-muted">Si Pronote bloque les droits ou que la synchro remonte 0 cours ou 0 devoir, entrez ici votre PIN pour valider l’appareil.</p>
              <div className="mt-3 flex gap-2">
                <input type="password" inputMode="numeric" maxLength={6} placeholder="PIN" aria-label="Code PIN" value={pinUnlockInput} onChange={e => setPinUnlockInput(e.target.value)} className="lv-input max-w-[160px] tracking-[.3em]" />
                <button onClick={handleVerifyPin} disabled={verifyPinLoading} className="btn btn-ghost disabled:opacity-50">{verifyPinLoading ? <Spinner /> : 'Valider le PIN'}</button>
              </div>
            </div>

            {((status!.lastSyncLogs && status!.lastSyncLogs.length > 0) || (status!.lastSyncErrors && status!.lastSyncErrors.length > 0) || status!.lastError) && (
              <details className="lv-collapse group rounded-[16px] bg-[var(--lv-active)]">
                <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-2 px-4 text-[14px] font-semibold text-lv-text [&::-webkit-details-marker]:hidden">
                  Journal de la dernière synchro
                  {(status!.lastError || (status!.lastSyncErrors?.length ?? 0) > 0) && <Badge tone="negative">Erreurs</Badge>}
                  <Papicon name="chevron-down" size={16} className="ml-auto text-lv-muted transition-transform group-open:rotate-180" />
                </summary>
                <div className="space-y-2 px-4 pb-4">
                  {status!.lastError && <p className="text-[13px] font-semibold text-lv-negative">Dernière erreur : {status!.lastError}</p>}
                  {status!.lastSyncErrors && status!.lastSyncErrors.length > 0 && (
                    <div className="space-y-0.5 text-[13px] text-lv-negative">{status!.lastSyncErrors.map((err, i) => <p key={i}>{err}</p>)}</div>
                  )}
                  {status!.lastSyncLogs && status!.lastSyncLogs.length > 0 && (
                    <pre className="max-h-64 overflow-auto rounded-[12px] bg-lv-bg/70 p-3 font-mono text-[12px] leading-relaxed text-lv-text-2 whitespace-pre-wrap">{status!.lastSyncLogs.join('\n')}</pre>
                  )}
                </div>
              </details>
            )}
          </div>
        ) : (
          <form onSubmit={handlePairing} className="mt-5 space-y-4 border-t border-lv-line pt-5">
            <Field id="pn-qr" label="Texte du QR code Pronote">
              <textarea id="pn-qr" rows={3} value={qrInput} onChange={e => setQrInput(e.target.value)} className="lv-input font-mono text-[13px]"
                placeholder='{"login":"…","jeton":"…","url":"https://pronote.lunaverse.fr/mobile.viescolaire.html"}' />
            </Field>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <Field id="pn-pin" label="Code PIN">
                <input id="pn-pin" type="password" inputMode="numeric" maxLength={8} placeholder="1234" value={pinInput} onChange={e => setPinInput(e.target.value)} className="lv-input tracking-[.3em] sm:w-40" />
              </Field>
              <button type="submit" disabled={pairingLoading} className="btn btn-primary sm:ml-auto disabled:opacity-50">
                {pairingLoading ? <><Spinner /> Association…</> : 'Associer l’ENT à Pronote'}
              </button>
            </div>
            <Notice tone="warning">Un QR code Pronote ne sert qu’une fois et expire au bout de 10 minutes. En cas de doute, fermez la fenêtre du QR code sur Pronote et rouvrez-la.</Notice>
          </form>
        )}
      </Card>
    </div>
  )
}
