import { Papicon } from '@/components/icons/Papicon'
import type { SyncHealth } from '@/lib/pronote/school-data'

/** Staff-only banner when the Pronote sync is not healthy. Renders nothing when all is fine. */
export function PronoteAlert({ status }: { status: SyncHealth | null }) {
  if (!status || (status.connected && !status.problem)) return null
  return (
    <div className="mb-5 flex flex-col gap-3 rounded-[18px] bg-[rgba(255,138,138,.1)] p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <Papicon name="alert-triangle" size={20} className="mt-0.5 flex-shrink-0 text-lv-negative" />
        <p className="min-w-0 text-[14px] font-semibold text-lv-text [overflow-wrap:anywhere]">
          {status.problem || 'Aucun compte Pronote n’est enregistré dans l’ENT.'}
        </p>
      </div>
      <a href="/admin/pronote" className="btn btn-ghost flex-shrink-0">Gérer Pronote</a>
    </div>
  )
}
