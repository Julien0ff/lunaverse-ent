import { Papicon } from '@/components/icons/Papicon'

/** Staff-only banner when the Pronote mirror is not healthy. Renders nothing when all is fine. */
export function PronoteAlert({ status }: { status: any }) {
  if (!status || !(status.tokenExpired || status.lastError || !status.isConnected)) return null
  return (
    <div className="mb-5 flex flex-col gap-3 rounded-[18px] bg-[rgba(255,138,138,.1)] p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <Papicon name="alert-triangle" size={20} className="mt-0.5 flex-shrink-0 text-lv-negative" />
        <div className="min-w-0 text-[14px]">
          <p className="font-semibold text-lv-text">
            {status.tokenExpired
              ? 'La session Pronote a expiré ou doit être réappairée par QR code.'
              : !status.isConnected
              ? 'Aucun compte Pronote n’est associé à l’ENT.'
              : `Synchronisation Pronote : ${status.lastError}`}
          </p>
          {Array.isArray(status.lastSyncErrors) && status.lastSyncErrors.length > 0 && (
            <p className="mt-1 break-all font-mono text-[12px] text-lv-muted">{status.lastSyncErrors.slice(0, 2).join(' | ')}</p>
          )}
        </div>
      </div>
      <a href="/admin/pronote" className="btn btn-ghost flex-shrink-0">Gérer Pronote</a>
    </div>
  )
}
