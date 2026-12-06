'use client'

import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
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

      {isOpen && mounted && createPortal(
        <>
          <div className="fixed inset-0 z-[999] flex items-center justify-center p-4 md:p-8 animate-fadeIn">
            <div 
              className="absolute inset-0 bg-black/60 backdrop-blur-md" 
              onClick={() => setIsOpen(false)} 
            />
            <div className="relative w-full max-w-2xl h-[90vh] md:h-[80vh] overflow-hidden glass-card rounded-[2.5rem] !p-0 shadow-[0_0_100px_rgba(0,0,0,0.5)] z-[1000] flex flex-col border border-white/10">
              <div className="p-8 border-b border-white/10 flex items-center justify-between bg-white/5">
                <h3 className="text-2xl font-black text-white flex items-center gap-4">
                  <Papicon name="bell" size={32} className="text-lv-accent" /> {t('nav.notifications_center') || 'Centre de Notifications'}
                </h3>
                <button onClick={() => setIsOpen(false)} className="w-12 h-12 flex items-center justify-center rounded-2xl bg-white/5 hover:bg-white/10 text-discord-muted hover:text-white transition-all">
                  <Papicon name="cross" size={24} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar">
                {notifications.length === 0 ? (
                  <div className="p-12 text-center flex flex-col items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center text-discord-muted">
                      <Papicon name="bell" size={24} />
                    </div>
                    <p className="text-sm font-bold text-discord-muted">Aucune notification</p>
                  </div>
                ) : (
                  <div className="divide-y divide-white/5">
                    {notifications.map((notif) => (
                      <div 
                        key={notif.id}
                        className={clsx(
                          "p-4 transition-colors relative group",
                          notif.read ? "opacity-60" : "bg-discord-blurple/5"
                        )}
                      >
                        <div className="flex gap-3">
                          <div className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${
                            notif.type === 'success' ? 'bg-discord-success' :
                            notif.type === 'error' ? 'bg-discord-error' :
                            notif.type === 'money' ? 'bg-amber-400' : 'bg-discord-blurple'
                          }`} />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-white mb-0.5">{notif.title}</p>
                            <p className="text-xs text-discord-muted leading-relaxed line-clamp-3">{notif.message}</p>
                            <p className="text-[10px] text-discord-muted/50 mt-2">
                              {new Date(notif.created_at).toLocaleString()}
                            </p>
                            
                            {notif.link && (
                              <button 
                                onClick={() => window.location.href = notif.link!}
                                className="mt-2 flex items-center gap-1.5 text-[10px] font-bold text-discord-blurple hover:underline"
                              >
                                <Papicon name="external-link" size={12} /> Voir les détails
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="absolute top-4 right-4 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {!notif.read && (
                            <button 
                              onClick={(e) => { e.stopPropagation(); markAsRead(notif.id) }}
                              className="p-1.5 rounded-lg bg-white/5 text-discord-success hover:bg-discord-success/20 transition-all"
                              title="Marquer comme lu"
                            >
                              <Papicon name="check" size={12} />
                            </button>
                          )}
                          <button 
                            onClick={(e) => { e.stopPropagation(); deleteNotification(notif.id) }}
                            className="p-1.5 rounded-lg bg-white/5 text-discord-error hover:bg-discord-error/20 transition-all"
                            title="Supprimer"
                          >
                            <Papicon name="cross" size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-white/10 bg-white/5 text-center">
                <button 
                  onClick={() => setIsOpen(false)}
                  className="text-[10px] font-black text-discord-muted hover:text-white uppercase tracking-widest"
                >
                  Fermer le centre
                </button>
              </div>
            </div>
          </div>
        </>,
        document.body
      )}
    </div>
  )
}
