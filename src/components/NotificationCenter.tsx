'use client'

import React, { useState, useEffect } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Badge } from '@/components/ui/Badge'
import { Papicon } from '@/components/icons/Papicon'
import { useNotifications } from '@/context/NotificationContext'
import { useLanguage } from '@/context/LanguageContext'
import clsx from 'clsx'

export default function NotificationCenter() {
  const { notifications, unreadCount, markAsRead, deleteNotification } = useNotifications()
  const { t } = useLanguage()
  const [isOpen, setIsOpen] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  return (
    <div className="relative">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Notifications"
        className="lv-press relative w-11 h-11 flex items-center justify-center rounded-[14px] bg-lv-card text-lv-text-2 hover:text-lv-text hover:bg-lv-card-hover"
      >
        <Papicon name="bell" size={20} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 w-4 h-4 bg-discord-error text-white text-[10px] font-black flex items-center justify-center rounded-full ring-2 ring-[var(--lv-bg)]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <Modal
        open={isOpen}
        onClose={() => setIsOpen(false)}
        size="md"
        title={
          <span className="flex items-center gap-2">
            {t('nav.notifications_center') || 'Notifications'}
            {unreadCount > 0 && <Badge tone="accent">{unreadCount} non lue{unreadCount > 1 ? 's' : ''}</Badge>}
          </span>
        }
      >
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-lv-card text-lv-muted">
              <Papicon name="bell" size={26} />
            </span>
            <p className="text-[15px] font-semibold text-lv-text">Tout est calme</p>
            <p className="text-[13px] text-lv-muted">Tes notifications apparaîtront ici.</p>
          </div>
        ) : (
          <ul className="-mx-2 space-y-1">
            {notifications.map(notif => (
              <li
                key={notif.id}
                className={clsx('flex gap-3 rounded-[16px] p-3', notif.read ? 'opacity-70' : 'bg-lv-card')}
              >
                <span
                  aria-hidden="true"
                  className={clsx(
                    'mt-2 h-2 w-2 flex-shrink-0 rounded-full',
                    notif.read ? 'bg-transparent' :
                    notif.type === 'success' ? 'bg-[var(--lv-positive)]' :
                    notif.type === 'error' ? 'bg-[var(--lv-negative)]' :
                    notif.type === 'money' ? 'bg-[#FEE75C]' : 'bg-[var(--lv-accent)]'
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold text-lv-text [overflow-wrap:anywhere]">{notif.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-lv-text-2 line-clamp-3 [overflow-wrap:anywhere]">{notif.message}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-lv-muted">
                    <time dateTime={notif.created_at}>
                      {new Date(notif.created_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </time>
                    {notif.link && (
                      <button onClick={() => (window.location.href = notif.link!)} className="inline-flex items-center gap-1 font-semibold text-lv-accent hover:underline">
                        Voir <Papicon name="chevron-right" size={14} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-shrink-0 items-start gap-1">
                  {!notif.read && (
                    <button
                      onClick={() => markAsRead(notif.id)}
                      aria-label="Marquer comme lu"
                      className="lv-press flex h-11 w-11 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-positive"
                    >
                      <Papicon name="check" size={18} />
                    </button>
                  )}
                  <button
                    onClick={() => deleteNotification(notif.id)}
                    aria-label="Supprimer"
                    className="lv-press flex h-11 w-11 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-negative"
                  >
                    <Papicon name="trash" size={18} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  )
}
