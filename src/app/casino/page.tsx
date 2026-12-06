'use client'

import { useState, useEffect, useRef } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatEuros } from '@/lib/format'
import clsx from 'clsx'

interface CasinoGame {
  id: string
  name: string
  description: string
  min_bet: number
  max_bet: number
}

const SLOT_SYMBOLS = ['🍒', '🍋', '🍇', '💎', '⭐', '🎰']
const COIN_OPTIONS = [
  { value: 'heads', label: 'Pile 🪙', icon: '🪙' },
  { value: 'tails', label: 'Face 🦅', icon: '🦅' },
]
const DICE_OPTIONS = [
  { value: 'high', label: 'Haut (>50)', desc: '× 1.8' },
  { value: 'low', label: 'Bas (≤50)', desc: '× 1.8' },
]

function ResultOverlay({ result, onClose }: { result: 'win' | 'lose' | null; onClose: () => void }) {
  useEffect(() => {
    if (!result) return
    const t = setTimeout(onClose, 3200)
    return () => clearTimeout(t)
  }, [result, onClose])

  if (!result) return null

  const isWin = result === 'win'
  return (
    <div role="status" className="lv-backdrop fixed inset-0 z-[9000] flex cursor-pointer items-center justify-center bg-black/70 p-6 backdrop-blur-sm" onClick={onClose}>
      <div className="lv-sheet flex w-full max-w-xs flex-col items-center gap-3 rounded-[28px] bg-lv-card p-8 text-center shadow-2xl"
        style={isWin ? { background: 'var(--lv-gradient)' } : undefined}>
        <span className={clsx('flex h-16 w-16 items-center justify-center rounded-full', isWin ? 'bg-white text-[#000044]' : 'bg-[rgba(255,138,138,.15)] text-lv-negative')}>
          <Papicon name={isWin ? 'crown' : 'cross'} size={32} />
        </span>
        <p className="text-[32px] font-extrabold tracking-[-.03em] text-white">{isWin ? 'Gagné !' : 'Perdu'}</p>
        <p className={clsx('text-[13px]', isWin ? 'text-white/75' : 'text-lv-muted')}>Touche pour continuer</p>
      </div>
    </div>
  )
}

function PlayingCard({ card, hidden }: { card?: { rank: string; suit: string }; hidden?: boolean }) {
  if (hidden || !card) {
    return <div className="h-24 w-16 rounded-[10px] border-2 border-white/15 md:h-28 md:w-20" style={{ background: 'var(--lv-gradient)' }} />
  }
  const red = ['♥', '♦'].includes(card.suit)
  return (
    <div className={clsx('flex h-24 w-16 select-none flex-col justify-between rounded-[10px] bg-white p-2 shadow-xl md:h-28 md:w-20', red ? 'text-[#d92d3a]' : 'text-black')}>
      <span className="text-[17px] font-bold leading-none">{card.rank}</span>
      <span className="self-center text-[28px] leading-none">{card.suit}</span>
      <span className="rotate-180 text-[17px] font-bold leading-none">{card.rank}</span>
    </div>
  )
}

/** Two-choice picker shared by coin, dice and the roulette outside bets. */
function Choice({ active, onClick, title, hint }: { active: boolean; onClick: () => void; title: string; hint?: string }) {
  return (
    <button onClick={onClick} aria-pressed={active}
      className={clsx('lv-press min-h-[64px] rounded-[16px] px-3 py-3 text-center transition-colors',
        active ? 'bg-[var(--lv-accent)] text-white' : 'bg-[var(--lv-active)] text-lv-text-2 hover:bg-lv-card-hover hover:text-lv-text')}>
      <span className="block text-[15px] font-bold">{title}</span>
      {hint && <span className={clsx('mt-0.5 block text-[12px]', active ? 'text-white/75' : 'text-lv-muted')}>{hint}</span>}
    </button>
  )
}

export default function CasinoPage() {
  const { profile, refreshProfile } = useAuth()
  const { t } = useLanguage()
  const [games, setGames] = useState<CasinoGame[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedGame, setSelectedGame] = useState<CasinoGame | null>(null)
  const [bet, setBet] = useState('')
  const [guess, setGuess] = useState('')
  const [message, setMessage] = useState<{ type: 'win' | 'lose' | 'error'; text: string } | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [slotResult, setSlotResult] = useState<string[]>(['🎰', '🎰', '🎰'])
  const [rawResult, setRawResult] = useState<any>(null)
  const [stats, setStats] = useState({ wins: 0, losses: 0, totalWon: 0 })
  const [statsLoaded, setStatsLoaded] = useState(false)
  const [overlayResult, setOverlayResult] = useState<'win' | 'lose' | null>(null)

  const messageTimerRef = useRef<ReturnType<typeof setTimeout>>()
  const spinIntervalRef = useRef<ReturnType<typeof setInterval>>()
  const spinTimeoutRef = useRef<ReturnType<typeof setTimeout>>()
  const unmountedRef = useRef(false)
  const winAudioRef = useRef<HTMLAudioElement | null>(null)
  const loseAudioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    unmountedRef.current = false
    winAudioRef.current = new Audio('https://cdn.freesound.org/previews/270/270545_5123851-lq.mp3')
    loseAudioRef.current = new Audio('https://cdn.freesound.org/previews/331/331912_3248244-lq.mp3')
    winAudioRef.current.volume = 0.2
    loseAudioRef.current.volume = 0.2
    const t1 = messageTimerRef.current
    const t2 = spinIntervalRef.current
    const t3 = spinTimeoutRef.current
    return () => {
      unmountedRef.current = true
      clearTimeout(t1)
      clearInterval(t2)
      clearTimeout(t3)
    }
  }, [])

  useEffect(() => {
    fetch('/api/casino/games')
      .then(r => r.json())
      .then(d => {
        if (unmountedRef.current) return
        const g = d.games || []
        setGames(g)
        if (g.length > 0) setSelectedGame(g[0])
      })
      .catch(console.error)
      .finally(() => { if (!unmountedRef.current) setLoading(false) })
  }, [])

  useEffect(() => {
    if (statsLoaded) return
    fetch('/api/profile/stats')
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d && !unmountedRef.current) {
          setStats({
            wins: d.casinoWins ?? 0,
            losses: d.casinoLosses ?? 0,
            totalWon: (d.totalWon ?? 0) - (d.totalLost ?? 0),
          })
          setStatsLoaded(true)
        }
      })
      .catch(console.error)
  }, [statsLoaded])

  const handlePlay = async (gameType: string) => {
    if (!profile || !bet || !selectedGame) return
    const betAmount = parseFloat(bet)

    if (isNaN(betAmount) || betAmount <= 0) { showMessage('error', t('casino_page.invalid_amount')); return }
    if (betAmount < selectedGame.min_bet || betAmount > selectedGame.max_bet) {
      showMessage('error', t('casino_page.bet_range').replace('{min}', selectedGame.min_bet.toString()).replace('{max}', selectedGame.max_bet.toString())); return
    }
    if (profile.balance < betAmount) { showMessage('error', t('casino_page.insufficient')); return }
    if ((gameType === 'coin' || gameType === 'dice') && !guess) {
      showMessage('error', t('casino_page.choose_bet')); return
    }

    setSpinning(true)
    setMessage(null)
    setRawResult(null)

    if (gameType === 'slots') {
      spinIntervalRef.current = setInterval(() => {
        if (unmountedRef.current) return
        setSlotResult([
          SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)],
          SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)],
          SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)],
        ])
      }, 100)
      setTimeout(() => clearInterval(spinIntervalRef.current), 900)
    }

    try {
      const res = await fetch('/api/casino/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game_id: selectedGame.id, bet: betAmount, game_type: gameType, guess }),
      })
      const data = await res.json()

      if (res.ok) {
        const isWin = data.isWin
        const animDuration = gameType === 'slots' ? 1000 : 600
        
        setTimeout(() => {
          if (unmountedRef.current) return
          setRawResult(data.rawResult || null)
          
          if (gameType === 'slots' && data.result) {
            const parts = data.result.split(' ')
            setSlotResult(parts.length === 3 ? parts : [parts[0] || '?', parts[1] || '?', parts[2] || '?'])
          }
          if (gameType === 'coin' && data.result) {
            setSlotResult([data.result === 'heads' ? '🪙' : '🦅'])
          }
          if (gameType === 'dice' && data.result) {
            const diceIcons = ['⚀','⚁','⚂','⚃','⚄','⚅']
            const diceVal = parseInt(data.result)
            setSlotResult([diceIcons[(diceVal % 6)] || '🎲'])
          }

          showMessage(isWin ? 'win' : 'lose', data.message || (isWin ? `Gagné ${data.winAmount}€ !` : `Perdu ${betAmount}€.`))

          if (isWin) {
            setStats(s => ({ ...s, wins: s.wins + 1, totalWon: s.totalWon + (data.winAmount - betAmount) }))
          } else {
            setStats(s => ({ ...s, losses: s.losses + 1, totalWon: s.totalWon - betAmount }))
          }

          setOverlayResult(isWin ? 'win' : 'lose')
          try {
            if (isWin) winAudioRef.current?.play().catch(() => {})
            else loseAudioRef.current?.play().catch(() => {})
          } catch { }
          
          setSpinning(false)
          refreshProfile()
        }, animDuration)
        
      } else {
        showMessage('error', data.error || 'Erreur.')
        setSpinning(false)
      }
    } catch {
      showMessage('error', 'Erreur de connexion.')
      setSpinning(false)
    }
  }

  const showMessage = (type: 'win' | 'lose' | 'error', text: string) => {
    if (unmountedRef.current) return
    clearTimeout(messageTimerRef.current)
    setMessage({ type, text })
    messageTimerRef.current = setTimeout(() => {
      if (!unmountedRef.current) setMessage(null)
    }, 5000)
  }

  const currentGameType = selectedGame?.name?.toLowerCase().includes('coin') || selectedGame?.name?.toLowerCase().includes('pile') ? 'coin'
    : selectedGame?.name?.toLowerCase().includes('dice') || selectedGame?.name?.toLowerCase().includes('dé') ? 'dice'
      : selectedGame?.name?.toLowerCase().includes('roulette') ? 'roulette'
        : selectedGame?.name?.toLowerCase().includes('blackjack') ? 'blackjack'
          : 'slots'

  const p = profile as any
  const balance = profile?.balance ?? 0

  if (loading) {
    return (
      <div>
        <Skeleton className="mb-6 h-10 w-48 rounded-xl" />
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <Skeleton className="h-64 rounded-[var(--lv-r-card)]" />
          <Skeleton className="h-[480px] rounded-[var(--lv-r-card)]" />
        </div>
      </div>
    )
  }

  const stage = selectedGame && (
    <section className="lv-rise min-w-0 rounded-[var(--lv-r-card)] bg-lv-card p-4 md:p-7" style={{ '--i': 1 } as React.CSSProperties}>
      <div className="mb-6 text-center">
        <h2 className="text-[22px] font-extrabold tracking-[-.02em] text-lv-text">{selectedGame.name}</h2>
        {selectedGame.description && <p className="mt-1 text-[14px] text-lv-muted">{selectedGame.description}</p>}
      </div>

      {/* Game visual */}
      <div className="mx-auto mb-6 max-w-2xl rounded-[20px] bg-lv-bg p-4 md:p-8">
        {currentGameType === 'slots' && (
          <div className="relative flex items-center justify-center gap-3 md:gap-5">
            {(rawResult?.reels || slotResult).map((sym: string, i: number) => (
              <div key={i} className={clsx('flex h-28 w-20 items-center justify-center overflow-hidden rounded-[18px] bg-lv-card text-[48px] md:h-36 md:w-28 md:text-[64px]',
                spinning && 'ring-2 ring-[var(--lv-accent)]')}>
                <span className={clsx(spinning && 'animate-pulse blur-[1px]')}>{sym}</span>
              </div>
            ))}
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-[var(--lv-accent)]/60" />
          </div>
        )}

        {currentGameType === 'coin' && (
          <div className="flex flex-col items-center gap-6">
            <div className={clsx('flex h-32 w-32 items-center justify-center rounded-full border-[6px] border-[#f5c84b] bg-gradient-to-br from-[#ffe08a] to-[#c9921a] text-[56px] shadow-xl transition-transform duration-700',
              spinning ? '[transform:rotateY(1440deg)]' : '[transform:rotateY(0deg)]')}>
              {spinning ? '🪙' : ((rawResult?.side || guess) === 'tails' ? '🦅' : '🪙')}
            </div>
            <div className="grid w-full max-w-sm grid-cols-2 gap-2">
              {COIN_OPTIONS.map(opt => <Choice key={opt.value} active={guess === opt.value} onClick={() => setGuess(opt.value)} title={opt.label} hint="Gains × 1,9" />)}
            </div>
          </div>
        )}

        {currentGameType === 'dice' && (
          <div className="flex flex-col items-center gap-6">
            <div className={clsx('flex h-28 w-28 items-center justify-center rounded-[24px] text-[44px] font-extrabold tabular-nums text-white shadow-xl transition-transform duration-500',
              spinning ? '[transform:rotate(720deg)]' : '[transform:rotate(0deg)]')} style={{ background: 'var(--lv-gradient)' }}>
              {spinning ? '?' : (rawResult?.roll || slotResult[0] || '🎲')}
            </div>
            <div className="grid w-full max-w-sm grid-cols-2 gap-2">
              {DICE_OPTIONS.map(opt => <Choice key={opt.value} active={guess === opt.value} onClick={() => setGuess(opt.value)} title={opt.label} hint={`Gains ${opt.desc.replace('.', ',')}`} />)}
            </div>
          </div>
        )}

        {currentGameType === 'roulette' && (
          <div className="flex flex-col items-center gap-6">
            <div className="relative flex h-40 w-40 items-center justify-center rounded-full border-[10px] border-[#14532d] bg-[#166534]">
              <span aria-hidden="true" className={clsx('absolute inset-0 rounded-full border-[6px] border-dashed border-white/20 transition-transform duration-[2000ms] ease-out', spinning ? 'rotate-[1440deg]' : 'rotate-0')} />
              {rawResult?.number !== undefined && !spinning ? (
                <span className={clsx('flex h-16 w-16 items-center justify-center rounded-full text-[28px] font-extrabold text-white',
                  rawResult.color === 'red' ? 'bg-[#d92d3a]' : rawResult.color === 'black' ? 'bg-black' : 'bg-[#22c55e]')}>{rawResult.number}</span>
              ) : <span className="text-[40px]">🎡</span>}
            </div>
            <div className="w-full max-w-md space-y-2">
              <div className="grid grid-cols-4 gap-2">
                <Choice active={guess === 'even'} onClick={() => setGuess('even')} title="Pair" />
                <Choice active={guess === 'red'} onClick={() => setGuess('red')} title="Rouge" />
                <Choice active={guess === 'black'} onClick={() => setGuess('black')} title="Noir" />
                <Choice active={guess === 'odd'} onClick={() => setGuess('odd')} title="Impair" />
              </div>
              <input type="number" min="0" max="36" inputMode="numeric" placeholder="Ou un numéro précis (0 – 36)" aria-label="Numéro précis"
                value={!['red', 'black', 'even', 'odd'].includes(guess) ? guess : ''} onChange={e => setGuess(e.target.value)} className="lv-input text-center" />
            </div>
          </div>
        )}

        {currentGameType === 'blackjack' && (
          <div className="flex flex-col gap-8 rounded-[16px] bg-[#14532d] p-5 md:p-8">
            {(['dealer', 'player'] as const).map(side => (
              <div key={side} className={clsx('flex flex-col items-center gap-3', side === 'player' && 'flex-col-reverse')}>
                <p className="text-[13px] font-semibold text-white/70">
                  {side === 'dealer' ? 'Croupier' : 'Toi'}
                  {!spinning && rawResult?.[side === 'dealer' ? 'dealerScore' : 'playerScore'] ? ` · ${rawResult[side === 'dealer' ? 'dealerScore' : 'playerScore']}` : ''}
                </p>
                <div className="flex flex-wrap justify-center gap-2 md:gap-3">
                  {spinning ? (<><PlayingCard hidden /><PlayingCard hidden /></>)
                    : rawResult?.[side] ? rawResult[side].map((c: any, i: number) => <PlayingCard key={i} card={c} />)
                    : <p className="py-8 text-[13px] text-white/40">En attente des cartes</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bet */}
      <div className="mx-auto max-w-md">
        <div className="mb-2 flex items-baseline justify-between">
          <label htmlFor="casino-bet" className="text-[14px] font-semibold text-lv-text-2">{t('casino_page.bet_amount')}</label>
          <span className="text-[12px] tabular-nums text-lv-muted">{formatEuros(selectedGame.min_bet)} – {formatEuros(selectedGame.max_bet)}</span>
        </div>
        <input id="casino-bet" type="number" inputMode="decimal" placeholder="0" value={bet}
          min={selectedGame.min_bet} max={Math.min(selectedGame.max_bet, balance)}
          onChange={e => setBet(e.target.value)} disabled={spinning}
          className="lv-input !h-16 text-center text-[28px] font-extrabold tabular-nums" />
        <div className="mt-2 grid grid-cols-3 gap-2">
          {[selectedGame.min_bet, Math.floor(selectedGame.max_bet / 2), selectedGame.max_bet].map(v => (
            <button key={v} onClick={() => setBet(Math.min(v, balance).toString())} className="lv-press min-h-[44px] rounded-[12px] bg-[var(--lv-active)] text-[14px] font-semibold tabular-nums text-lv-text-2 hover:bg-lv-card-hover hover:text-lv-text">
              {formatEuros(v)}
            </button>
          ))}
        </div>

        {message && (
          <p role="status" className={clsx('mt-4 rounded-[14px] px-4 py-3 text-center text-[14px] font-semibold',
            message.type === 'win' ? 'bg-[rgba(126,224,168,.12)] text-lv-positive'
              : message.type === 'lose' ? 'bg-[rgba(255,138,138,.12)] text-lv-negative'
              : 'bg-[rgba(254,231,92,.1)] text-[#FEE75C]')}>
            {message.text}
          </p>
        )}

        <button onClick={() => handlePlay(currentGameType)} disabled={spinning || !bet} id="casino-play-btn"
          className="btn mt-4 w-full !min-h-[56px] !rounded-[18px] text-[17px] text-white disabled:opacity-50" style={{ background: 'var(--lv-gradient)' }}>
          {spinning ? t('casino_page.spinning') : (currentGameType === 'slots' ? t('casino_page.spin_slots') : t('casino_page.play'))}
        </button>
      </div>

      {currentGameType === 'slots' && (
        <div className="mx-auto mt-8 max-w-md border-t border-lv-line pt-5">
          <p className="mb-3 text-center text-[13px] font-semibold text-lv-muted">{t('casino_page.potential_wins')}</p>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[['🍒🍒🍒', '× 10'], ['💎💎💎', '× 25'], ['🎰🎰🎰', '× 50']].map(([sym, mult]) => (
              <div key={sym} className="rounded-[14px] bg-[var(--lv-active)] py-3">
                <p className="text-[18px] tracking-[.1em]">{sym}</p>
                <p className="mt-1 text-[13px] font-bold text-lv-accent">{mult}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )

  const pickGame = (game: CasinoGame) => { setSelectedGame(game); setMessage(null); setGuess('') }

  return (
    <div>
      <ResultOverlay result={overlayResult} onClose={() => setOverlayResult(null)} />

      <PageHeader title="Casino" subtitle={t('casino_page.subtitle')} />

      {/* Status strip */}
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: 'Solde', value: formatEuros(balance), tone: 'text-lv-text' },
          { label: t('casino_page.wins'), value: String(stats.wins), tone: 'text-lv-text' },
          { label: t('casino_page.losses'), value: String(stats.losses), tone: 'text-lv-text' },
          { label: t('casino_page.net_gains'), value: formatEuros(stats.totalWon, { sign: true }), tone: stats.totalWon >= 0 ? 'text-lv-positive' : 'text-lv-negative' },
        ].map(x => (
          <div key={x.label} className="rounded-[16px] bg-lv-card px-4 py-3">
            <p className="text-[12px] text-lv-muted">{x.label}</p>
            <p className={clsx('text-[18px] font-bold tabular-nums', x.tone)}>{x.value}</p>
          </div>
        ))}
      </div>

      {(p?.dirty_balance > 0 || p?.casino_streak > 0) && (
        <div className="mb-5 flex flex-wrap gap-2">
          {p?.dirty_balance > 0 && <Badge tone="negative">{t('casino_page.dirty_money').replace('{amount}', p.dirty_balance.toFixed(0))}</Badge>}
          {p?.casino_streak > 0 && <Badge tone={p.casino_streak >= 3 ? 'warning' : 'neutral'}><Papicon name="sparkles" size={14} /> {t('casino_page.streak').replace('{count}', p.casino_streak.toString())}</Badge>}
          {p?.casino_streak >= 3 && <Badge tone="negative"><Papicon name="alert-triangle" size={14} /> {t('casino_page.risk').replace('{amount}', (p.streak_accumulated_winnings?.toFixed(0) || '0'))}</Badge>}
        </div>
      )}

      {games.length === 0 ? (
        <div className="rounded-[var(--lv-r-card)] bg-lv-card px-6 py-12 text-center">
          <Papicon name="sparkles" size={32} className="mx-auto text-lv-muted" />
          <p className="mt-3 text-[16px] font-bold text-lv-text">{t('casino_page.no_games')}</p>
          <p className="mt-1 text-[14px] text-lv-muted">{t('casino_page.games_soon')}</p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start">
          <Tabs className="lg:hidden" label="Jeu" value={selectedGame?.id ?? ''} onChange={id => { const g = games.find(x => x.id === id); if (g) pickGame(g) }}
            tabs={games.map(g => ({ id: g.id, label: g.name }))} />
          <nav aria-label="Jeux" className="lv-rise hidden space-y-1 rounded-[var(--lv-r-card)] bg-lv-card p-2 lg:block" style={{ '--i': 0 } as React.CSSProperties}>
            {games.map(game => (
              <button key={game.id} onClick={() => pickGame(game)} aria-current={selectedGame?.id === game.id ? 'true' : undefined}
                className={clsx('flex min-h-[56px] w-full flex-col justify-center rounded-[14px] px-3 text-left',
                  selectedGame?.id === game.id ? 'bg-[var(--lv-active)] text-lv-text' : 'text-lv-text-2 hover:bg-[var(--lv-active)]')}>
                <span className="text-[15px] font-semibold">{game.name}</span>
                <span className="text-[12px] tabular-nums text-lv-muted">{formatEuros(game.min_bet)} – {formatEuros(game.max_bet)}</span>
              </button>
            ))}
          </nav>
          {stage}
        </div>
      )}
    </div>
  )
}
