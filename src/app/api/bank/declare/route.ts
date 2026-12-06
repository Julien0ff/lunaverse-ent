import { createSupabaseServer } from '@/lib/supabase-server'
import { NextRequest, NextResponse } from 'next/server'
import { credit, debit, moneyErrorResponse, parseAmount } from '@/lib/money'

export async function POST(request: NextRequest) {
  try {
    const supabase = createSupabaseServer()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const { sourceId, reason, amount: manualAmount, source: manualSource } = await request.json()

    let finalAmount = manualAmount
    let finalSource = manualSource || 'Casino'

    if (sourceId) {
      const { data: sData, error: sError } = await supabase
        .from('dirty_money_sources')
        .select('*')
        .eq('id', sourceId)
        .eq('user_id', user.id)
        .single()
      
      if (sError || !sData) return NextResponse.json({ error: 'Source introuvable' }, { status: 404 })
      if (sData.declared) return NextResponse.json({ error: 'Déjà déclaré' }, { status: 400 })
      
      finalAmount = sData.amount
      finalSource = sData.source

      // Mark as declared
      await supabase.from('dirty_money_sources').update({ declared: true }).eq('id', sourceId)
    }

    if (!finalAmount || finalAmount <= 0 || !finalSource || !reason) {
      return NextResponse.json({ error: 'Paramètres manquants ou invalides' }, { status: 400 })
    }

    const amount = parseAmount(finalAmount)

    // Take the money out of the dirty balance first (atomic, refuses if short).
    await debit(user.id, amount, 'declaration', `Déclaration : ${finalSource}`, { wallet: 'dirty' })

    // Create declaration entry; on failure give the dirty money back.
    const { error: decError } = await supabase.from('declarations').insert([{
      user_id: user.id,
      amount,
      source: finalSource,
      reason,
      status: 'pending'
    }])

    if (decError) {
      await credit(user.id, amount, 'declaration', 'Annulation de déclaration', { wallet: 'dirty' })
      throw decError
    }

    return NextResponse.json({ success: true, message: 'Déclaration envoyée aux administrateurs' })
  } catch (error: any) {
    const moneyRes = moneyErrorResponse(error)
    if (moneyRes) return moneyRes
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const supabase = createSupabaseServer()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const { data: declarations, error } = await supabase
      .from('declarations')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (error) throw error

    return NextResponse.json({ declarations: declarations || [] })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
