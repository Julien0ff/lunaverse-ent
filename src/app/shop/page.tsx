'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { Modal } from '@/components/ui/Modal'
import { Field } from '@/components/ui/Field'
import { Skeleton } from '@/components/ui/Skeleton'
import { Spinner } from '@/components/ui/Spinner'
import { formatEuros } from '@/lib/format'
import clsx from 'clsx'

interface ShopItem {
  id: string; name: string; description: string
  price: number; category: string; is_available: boolean
}
interface CartItem extends ShopItem { quantity: number }

const CATEGORY_ICONS: Record<string, string> = {
  food: '🍔', drink: '🥤', snack: '🍿', clothing: '👕',
  luxury: '💎', special: '⭐', other: '📦',
}
const CATEGORY_LABELS: Record<string, string> = {
  food: 'Nourriture', drink: 'Boissons', snack: 'Snacks',
  clothing: 'Vêtements & Lifestyle', luxury: 'Luxe', special: 'Spéciaux', other: 'Divers',
}

function getEmoji(item: ShopItem) {
  const n = item.name.toLowerCase()
  if (n.includes('burger') || n.includes('sandwich')) return '🍔'
  if (n.includes('pizza')) return '🍕'
  if (n.includes('frites')) return '🍟'
  if (n.includes('wrap')) return '🌯'
  if (n.includes('salade')) return '🥗'
  if (n.includes('croque')) return '🥪'
  if (n.includes('cola') || n.includes('coca')) return '🥤'
  if (n.includes('eau')) return '💧'
  if (n.includes('café')) return '☕'
  if (n.includes('bière') || n.includes('pression')) return '🍺'
  if (n.includes('bull') || n.includes('energy')) return '⚡'
  if (n.includes('smoothie')) return '🍹'
  if (n.includes('jus')) return '🍊'
  if (n.includes('chips')) return '🍿'
  if (n.includes('chocolat') || n.includes('barre')) return '🍫'
  if (n.includes('bonbon')) return '🍬'
  if (n.includes('madeleine') || n.includes('croissant')) return '🥐'
  if (n.includes('clope') || n.includes('cigarette')) return '🚬'
  if (n.includes('briquet')) return '🔥'
  if (n.includes('hoodie') || n.includes('vêtement')) return '👕'
  if (n.includes('casquette')) return '🧢'
  if (n.includes('sac')) return '🎒'
  if (n.includes('lottery') || n.includes('billet')) return '🎟️'
  if (n.includes('vip')) return '👑'
  if (n.includes('voiture')) return '🏎️'
  if (n.includes('montre')) return '⌚'
  if (n.includes('dom pérignon') || n.includes('champagne')) return '🍾'
  return CATEGORY_ICONS[item.category] || '📦'
}

export default function ShopPage() {
  const { profile, refreshProfile } = useAuth()
  const { t } = useLanguage()
  const [items, setItems] = useState<ShopItem[]>([])
  const [loading, setLoading] = useState(true)
  const [cart, setCart] = useState<CartItem[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState('all')
  const [purchasing, setPurchasing] = useState(false)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [activeTab, setActiveTab] = useState<'shop' | 'inventory'>('shop')
  const [inventory, setInventory] = useState<any[]>([])
  // Suggestion modal
  const [suggestOpen, setSuggestOpen] = useState(false)
  const [suggestion, setSuggestion] = useState({ name: '', description: '', category: '', price: '' })
  const [suggesting, setSuggesting] = useState(false)

  useEffect(() => {
    fetch('/api/shop/items')
      .then(r => r.json())
      .then(d => setItems(d.items || []))
      .catch(console.error)
      .finally(() => setLoading(false))

    // Fetch inventory
    fetch('/api/shop/inventory')
      .then(r => r.json())
      .then(d => setInventory(d.items || []))
      .catch(console.error)
  }, [profile?.id])

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text })
    setTimeout(() => setToast(null), 4000)
  }, [])

  // Cart logic
  const addToCart = (item: ShopItem) => {
    setCart(prev => {
      const existing = prev.find(c => c.id === item.id)
      if (existing) return prev.map(c => c.id === item.id ? { ...c, quantity: c.quantity + 1 } : c)
      return [...prev, { ...item, quantity: 1 }]
    })
  }

  const removeFromCart = (id: string) => setCart(prev => prev.filter(c => c.id !== id))

  const updateQty = (id: string, delta: number) => {
    setCart(prev => prev
      .map(c => c.id === id ? { ...c, quantity: Math.max(0, c.quantity + delta) } : c)
      .filter(c => c.quantity > 0)
    )
  }

  const cartTotal = cart.reduce((s, c) => s + c.price * c.quantity, 0)
  const cartCount = cart.reduce((s, c) => s + c.quantity, 0)
  const canAfford = (profile?.balance ?? 0) >= cartTotal
  const cartEmpty = cart.length === 0

  const checkout = async () => {
    if (!canAfford || cartEmpty || purchasing) return
    setPurchasing(true)
    setCartOpen(false)

    try {
      const results = await Promise.all(
        cart.map(c =>
          fetch('/api/shop/purchase', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ item_id: c.id, quantity: c.quantity }),
          }).then(r => r.json())
        )
      )

      const errors = results.filter(r => r.error)
      if (errors.length === 0) {
        showToast('success', t('shop_page.purchased').replace('{count}', cartCount.toString()).replace('{total}', cartTotal.toFixed(0)))
        setCart([])
        await refreshProfile()
        // Refresh inventory
        fetch('/api/shop/inventory').then(r => r.json()).then(d => setInventory(d.items || []))
      } else {
        showToast('error', errors[0].error || t('shop_page.purchase_error'))
      }
    } catch {
      showToast('error', 'Erreur de connexion.')
    } finally {
      setPurchasing(false)
    }
  }

  // Discard item from inventory
  const discardItem = async (itemId: string, itemName: string) => {
    if (!confirm(`Jeter 1x ${itemName} ?`)) return
    try {
      const res = await fetch('/api/shop/inventory/discard', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: itemId, quantity: 1 }),
      })
      const d = await res.json()
      if (res.ok) {
        showToast('success', d.message || 'Article jeté')
        fetch('/api/shop/inventory').then(r => r.json()).then(d => setInventory(d.items || []))
      } else {
        showToast('error', d.error || 'Erreur')
      }
    } catch {
      showToast('error', 'Erreur de connexion.')
    }
  }

  // Submit suggestion
  const submitSuggestion = async () => {
    if (!suggestion.name.trim()) return
    setSuggesting(true)
    try {
      const res = await fetch('/api/admin/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: suggestion.name,
          description: suggestion.description,
          category: suggestion.category,
          estimated_price: suggestion.price ? Number(suggestion.price) : undefined,
        }),
      })
      const d = await res.json()
      if (res.ok) {
        showToast('success', d.message || 'Suggestion envoyée !')
        setSuggestOpen(false)
        setSuggestion({ name: '', description: '', category: '', price: '' })
      } else {
        showToast('error', d.error || 'Erreur')
      }
    } catch {
      showToast('error', 'Erreur de connexion.')
    } finally {
      setSuggesting(false)
    }
  }

  // Filters
  const categories = ['all', ...Array.from(new Set(items.map(i => i.category).filter(Boolean)))]
  const filtered = items
    .filter(i => i.is_available)
    .filter(i => activeCategory === 'all' || i.category === activeCategory)
    .filter(i => !search || i.name.toLowerCase().includes(search.toLowerCase()) || i.description?.toLowerCase().includes(search.toLowerCase()))

  const balance = profile?.balance ?? 0
  const categoryLabel = (cat: string) => t('shop_page.categories.' + cat) || CATEGORY_LABELS[cat] || cat
  const inCart = (id: string) => cart.find(c => c.id === id)?.quantity ?? 0

  const cartBody = (
    <div className="flex min-h-0 flex-1 flex-col">
      {cartEmpty ? (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <Papicon name="card" size={32} className="text-lv-muted" />
          <p className="mt-3 text-[15px] font-semibold text-lv-text">{t('shop_page.cart_empty')}</p>
          <p className="mt-1 text-[13px] text-lv-muted">{t('shop_page.cart_empty_sub')}</p>
        </div>
      ) : (
        <ul className="flex-1 space-y-1 overflow-y-auto">
          {cart.map(c => (
            <li key={c.id} className="flex min-h-[60px] items-center gap-3 rounded-[14px] px-2">
              <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[12px] bg-[var(--lv-active)] text-[20px]">{getEmoji(c)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold text-lv-text">{c.name}</p>
                <p className="text-[13px] tabular-nums text-lv-muted">{formatEuros(c.price * c.quantity)}</p>
              </div>
              <div className="flex items-center rounded-[12px] bg-[var(--lv-active)]">
                <button onClick={() => updateQty(c.id, -1)} aria-label={`Retirer un ${c.name}`} className="flex h-10 w-9 items-center justify-center text-lv-text-2 hover:text-lv-text"><Papicon name="minus" size={16} /></button>
                <span className="w-6 text-center text-[14px] font-bold tabular-nums text-lv-text">{c.quantity}</span>
                <button onClick={() => updateQty(c.id, 1)} aria-label={`Ajouter un ${c.name}`} className="flex h-10 w-9 items-center justify-center text-lv-text-2 hover:text-lv-text"><Papicon name="plus" size={16} /></button>
              </div>
              <button onClick={() => removeFromCart(c.id)} aria-label={`${t('shop_page.delete_label')} ${c.name}`} className="flex h-10 w-9 items-center justify-center text-lv-muted hover:text-lv-negative"><Papicon name="trash" size={16} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 space-y-3 border-t border-lv-line pt-4">
        <div className="flex items-baseline justify-between text-[14px]">
          <span className="text-lv-muted">{t('shop_page.your_balance')}</span>
          <span className="tabular-nums text-lv-text-2">{formatEuros(balance)}</span>
        </div>
        <div className="flex items-baseline justify-between">
          <span className="text-[15px] font-semibold text-lv-text">{t('shop_page.total')}</span>
          <span className="text-[22px] font-extrabold tabular-nums tracking-[-.02em] text-lv-text">{formatEuros(cartTotal)}</span>
        </div>
        {!cartEmpty && !canAfford && (
          <p className="rounded-[12px] bg-[rgba(255,138,138,.12)] px-3 py-2 text-[13px] font-semibold text-lv-negative">
            {t('shop_page.insufficient').replace('{amount}', (cartTotal - balance).toFixed(0))}
          </p>
        )}
        <div className="flex gap-2">
          {!cartEmpty && <button onClick={() => { setCart([]); setCartOpen(false) }} className="btn btn-ghost">{t('shop_page.clear')}</button>}
          <button onClick={checkout} disabled={cartEmpty || !canAfford || purchasing} className="btn btn-primary flex-1 disabled:opacity-50">
            {purchasing ? <Spinner /> : t('shop_page.pay_now')}
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className={clsx(activeTab === 'shop' && !cartEmpty && 'pb-20 lg:pb-0')}>
      {toast && (
        <div role="status" className={clsx(
          'lv-sheet fixed left-1/2 top-[calc(16px+var(--lv-safe-top))] z-[3000] flex -translate-x-1/2 items-center gap-2 rounded-[14px] bg-lv-card px-4 py-3 text-[14px] font-semibold shadow-2xl',
          toast.type === 'success' ? 'text-lv-positive' : 'text-lv-negative'
        )}>
          <Papicon name={toast.type === 'success' ? 'check' : 'alert-triangle'} size={18} /> {toast.text}
          <button onClick={() => setToast(null)} aria-label="Fermer" className="ml-1 text-lv-muted hover:text-lv-text"><Papicon name="cross" size={14} /></button>
        </div>
      )}

      <PageHeader
        title={t('shop_page.title')}
        subtitle={t('shop_page.subtitle')}
        actions={<button onClick={() => setSuggestOpen(true)} className="btn btn-ghost"><Papicon name="plus" size={18} /> {t('shop_page.suggest_item')}</button>}
      />

      <Tabs
        label="Boutique"
        className="mb-5"
        value={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'shop', label: t('shop_page.tab_shop'), icon: 'card' },
          { id: 'inventory', label: t('shop_page.tab_inventory'), icon: 'archive', count: inventory.length },
        ]}
      />

      {activeTab === 'shop' ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start 2xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0">
            <div className="mb-4 space-y-3">
              <div className="relative">
                <Papicon name="search" size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lv-muted" />
                <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t('shop_page.search_item')} aria-label={t('shop_page.search_item')} className="lv-input !pl-11" />
              </div>
              {categories.length > 2 && (
                <Tabs
                  label="Catégorie"
                  value={activeCategory}
                  onChange={setActiveCategory}
                  tabs={categories.map(cat => ({ id: cat, label: cat === 'all' ? t('shop_page.all') : categoryLabel(cat) }))}
                />
              )}
            </div>

            {loading ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,170px),1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
                {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[200px] rounded-[var(--lv-r-card)]" />)}
              </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-[var(--lv-r-card)] bg-lv-card px-6 py-12 text-center">
                <Papicon name="search" size={32} className="mx-auto text-lv-muted" />
                <p className="mt-3 text-[16px] font-bold text-lv-text">{items.length === 0 ? t('shop_page.shop_empty') : t('shop_page.no_item_found')}</p>
                {items.length > 0 && <p className="mt-1 text-[14px] text-lv-muted">{t('shop_page.no_match')}</p>}
              </div>
            ) : (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,170px),1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
                {filtered.map((item, i) => {
                  const qty = inCart(item.id)
                  const tooExpensive = item.price > balance
                  return (
                    <li key={item.id} className="lv-rise flex flex-col rounded-[var(--lv-r-card)] bg-lv-card p-3" style={{ '--i': Math.min(i, 10) } as React.CSSProperties}>
                      <div className="relative flex aspect-[4/3] items-center justify-center rounded-[16px] bg-[var(--lv-active)] text-[44px]">
                        <span aria-hidden="true">{getEmoji(item)}</span>
                        {qty > 0 && <span className="absolute right-2 top-2 rounded-full bg-[var(--lv-accent)] px-2 py-0.5 text-[12px] font-bold text-white">×{qty}</span>}
                      </div>
                      <div className="mt-3 min-w-0 flex-1 px-1">
                        <p className="text-[12px] text-lv-muted">{CATEGORY_LABELS[item.category?.toLowerCase()] || item.category || 'Divers'}</p>
                        <h3 className="truncate text-[15px] font-bold text-lv-text" title={item.name}>{item.name}</h3>
                        {item.description && <p className="mt-0.5 line-clamp-2 text-[13px] text-lv-muted">{item.description}</p>}
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2 px-1">
                        <span className={clsx('text-[16px] font-extrabold tabular-nums', tooExpensive ? 'text-lv-muted' : 'text-lv-text')}>{formatEuros(item.price)}</span>
                        <button onClick={() => addToCart(item)} aria-label={`${t('shop_page.buy')} ${item.name}`} title={tooExpensive ? t('shop_page.too_expensive') : undefined}
                          className="lv-press flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--lv-accent)] text-white hover:brightness-110">
                          <Papicon name="plus" size={20} />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <aside className="hidden flex-col rounded-[var(--lv-r-card)] bg-lv-card p-4 lg:sticky lg:top-6 lg:flex lg:max-h-[calc(100dvh-48px)]">
            <h2 className="mb-3 flex items-center gap-2 px-1 text-[16px] font-bold text-lv-text">
              {t('shop_page.your_cart')} {cartCount > 0 && <span className="text-lv-muted">· {cartCount}</span>}
            </h2>
            {cartBody}
          </aside>
        </div>
      ) : inventory.length === 0 ? (
        <div className="rounded-[var(--lv-r-card)] bg-lv-card px-6 py-12 text-center">
          <Papicon name="archive" size={32} className="mx-auto text-lv-muted" />
          <p className="mt-3 text-[16px] font-bold text-lv-text">{t('shop_page.inventory_empty')}</p>
          <p className="mt-1 text-[14px] text-lv-muted">{t('shop_page.inventory_empty_sub')}</p>
          <button onClick={() => setActiveTab('shop')} className="btn btn-primary mt-5">{t('shop_page.go_to_shop')}</button>
        </div>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,170px),1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
          {inventory.map((item, i) => {
            const isDrink = ['drink', 'drinks', 'beer', 'alcohol'].includes(item.category?.toLowerCase())
            const liters = isDrink ? (item.count * 0.33).toFixed(2) + ' L' : null
            return (
              <li key={item.id} className="lv-rise relative flex flex-col items-center rounded-[var(--lv-r-card)] bg-lv-card p-4 text-center" style={{ '--i': Math.min(i, 10) } as React.CSSProperties}>
                <span className="absolute left-3 top-3 rounded-full bg-[var(--lv-active)] px-2 py-0.5 text-[12px] font-bold tabular-nums text-lv-text">×{item.count}</span>
                <button onClick={() => discardItem(item.item_id || item.id, item.name)} aria-label={`Jeter 1 ${item.name}`}
                  className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-xl text-lv-muted hover:bg-lv-card-hover hover:text-lv-negative">
                  <Papicon name="trash" size={16} />
                </button>
                <span aria-hidden="true" className="mb-3 mt-4 text-[44px]">{getEmoji(item)}</span>
                <p className="w-full truncate text-[14px] font-bold text-lv-text">{item.name}</p>
                <p className="text-[12px] text-lv-muted">{CATEGORY_LABELS[item.category?.toLowerCase()] || item.category || 'Objet'}</p>
                {liters && <p className="mt-1 text-[12px] font-semibold text-lv-accent">{liters}</p>}
              </li>
            )
          })}
        </ul>
      )}

      {/* Phone cart bar */}
      {activeTab === 'shop' && !cartEmpty && (
        <button onClick={() => setCartOpen(true)}
          className="lv-sheet fixed inset-x-3 bottom-[calc(var(--lv-tabbar)+8px)] z-[900] flex min-h-[56px] items-center gap-3 rounded-[18px] px-4 text-white shadow-2xl lg:hidden"
          style={{ background: 'var(--lv-gradient)' }}>
          <Papicon name="card" size={20} />
          <span className="text-[15px] font-semibold">{t('shop_page.your_cart')} · {cartCount}</span>
          <span className="ml-auto text-[16px] font-extrabold tabular-nums">{formatEuros(cartTotal)}</span>
        </button>
      )}

      <Modal open={cartOpen} onClose={() => setCartOpen(false)} title={t('shop_page.your_cart')}>
        {cartBody}
      </Modal>

      <Modal
        open={suggestOpen}
        onClose={() => setSuggestOpen(false)}
        title={t('shop_page.suggest_title')}
        footer={
          <>
            <button onClick={() => setSuggestOpen(false)} className="btn btn-ghost">Annuler</button>
            <button onClick={submitSuggestion} disabled={!suggestion.name.trim() || suggesting} className="btn btn-primary disabled:opacity-50">
              {suggesting ? <Spinner /> : t('shop_page.send')}
            </button>
          </>
        }
      >
        <p className="mb-4 text-[14px] text-lv-muted">{t('shop_page.suggest_desc')}</p>
        <div className="space-y-4">
          <Field id="sg-name" label={t('shop_page.item_name')}>
            <input id="sg-name" className="lv-input" value={suggestion.name} onChange={e => setSuggestion(s => ({ ...s, name: e.target.value }))} />
          </Field>
          <Field id="sg-desc" label={t('shop_page.description')}>
            <textarea id="sg-desc" className="lv-input min-h-[90px]" value={suggestion.description} onChange={e => setSuggestion(s => ({ ...s, description: e.target.value }))} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="sg-cat" label={t('shop_page.category')}>
              <select id="sg-cat" className="lv-input" value={suggestion.category} onChange={e => setSuggestion(s => ({ ...s, category: e.target.value }))}>
                <option value="">—</option>
                {['food', 'drink', 'snack', 'clothing', 'luxury', 'special', 'other'].map(c => <option key={c} value={c}>{t('shop_page.categories.' + c)}</option>)}
              </select>
            </Field>
            <Field id="sg-price" label={t('shop_page.estimated_price')}>
              <input id="sg-price" type="number" min="0" inputMode="decimal" className="lv-input" value={suggestion.price} onChange={e => setSuggestion(s => ({ ...s, price: e.target.value }))} />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  )
}
