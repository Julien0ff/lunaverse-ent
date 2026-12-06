import { Papicon, type PapiconName } from '@/components/icons/Papicon'

export function EmptyState({ icon, text }: { icon: PapiconName; text: string }) {
  return (
    <div className="flex items-center gap-3 py-3 text-[14px] text-lv-muted">
      <Papicon name={icon} size={20} />
      <span>{text}</span>
    </div>
  )
}
