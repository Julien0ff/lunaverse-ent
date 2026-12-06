import { createSupabaseServer } from '@/lib/supabase-server'
import { credit, debit, moneyErrorResponse } from '@/lib/money'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { requireAdmin } from '@/lib/auth-server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    const supabase = createSupabaseServer()
    const admin = createSupabaseAdmin()
    const user = await requireAdmin(supabase, admin)
    if (!user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { data: declarations, error } = await admin
      .from('declarations')
      .select(`
        *,
        profiles:user_id (username, discord_id, avatar_url, balance)
      `)
      .order('created_at', { ascending: false })

    if (error) throw error

    return NextResponse.json({ declarations })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createSupabaseServer()
    const admin = createSupabaseAdmin()
    const user = await requireAdmin(supabase, admin)
    if (!user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { declarationId, action, hasPenalty } = await request.json()

    if (!declarationId || !['accept', 'refuse'].includes(action)) {
      return NextResponse.json({ error: 'Action invalide' }, { status: 400 })
    }

    const { data: declaration } = await admin
      .from('declarations')
      .select('*')
      .eq('id', declarationId)
      .single()

    if (!declaration) return NextResponse.json({ error: 'Déclaration introuvable' }, { status: 404 })
    if (declaration.status !== 'pending') return NextResponse.json({ error: 'Déclaration déjà traitée' }, { status: 400 })

    // Claim the declaration atomically so it can only be processed once.
    const { data: claimed } = await admin
      .from('declarations')
      .update({
        status: action === 'accept' ? 'accepted' : 'refused',
        has_penalty: action === 'refuse' && !!hasPenalty,
        processed_at: new Date().toISOString()
      })
      .eq('id', declarationId)
      .eq('status', 'pending')
      .select('id')
    if (!claimed || claimed.length === 0) return NextResponse.json({ error: 'Déclaration déjà traitée' }, { status: 400 })

    try {
      if (action === 'accept') {
        await credit(declaration.user_id, Number(declaration.amount), 'declaration',
          `Blanchiment d'argent accepté : ${declaration.reason}`)
      } else if (hasPenalty) {
        // Refuse: money was already taken from the dirty balance; the fine may go negative.
        const fineAmount = Math.max(50, Math.floor(declaration.amount * 0.2)) // 20% fine, min 50
        await debit(declaration.user_id, fineAmount, 'tax',
          `Pénalité fiscale suite à déclaration refusée (${declaration.reason})`, { allowNegative: true })
      }
    } catch (e) {
      // The money did not move: put the declaration back so it can be processed again.
      await admin.from('declarations')
        .update({ status: 'pending', has_penalty: false, processed_at: null })
        .eq('id', declarationId)
      throw e
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    const moneyRes = moneyErrorResponse(error)
    if (moneyRes) return moneyRes
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
