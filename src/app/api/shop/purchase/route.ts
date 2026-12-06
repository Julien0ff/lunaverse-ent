import { createSupabaseServer } from '@/lib/supabase-server'
import { NextRequest, NextResponse } from 'next/server'
import { debit, moneyErrorResponse } from '@/lib/money'

export async function POST(request: NextRequest) {
  try {
    const supabase = createSupabaseServer()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const { item_id, quantity = 1 } = await request.json()
    if (!item_id) return NextResponse.json({ error: 'item_id requis' }, { status: 400 })

    const { data: item } = await supabase.from('shop_items').select('*').eq('id', item_id).single()
    if (!item || !item.is_available) return NextResponse.json({ error: 'Article introuvable' }, { status: 404 })

    const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
    if (!profile) return NextResponse.json({ error: 'Profil introuvable' }, { status: 404 })

    const qty = Number(quantity)
    if (!Number.isInteger(qty) || qty < 1 || qty > 99)
      return NextResponse.json({ error: 'Quantité invalide' }, { status: 400 })

    const totalCost = Number(item.price) * qty
    // Atomic: refused if the balance is too low.
    await debit(profile.id, totalCost, 'shop', `Achat: ${item.name} x${qty}`, { meta: { item_id: item.id, quantity: qty } })

    try {
      await supabase.from('purchases').insert([{
        user_id: profile.id, item_id: item.id, quantity: qty, total_price: totalCost
      }])
    } catch { }

    return NextResponse.json({
      success: true,
      message: `Achat de ${item.name} réussi !`
    })
  } catch (error: any) {
    const moneyRes = moneyErrorResponse(error)
    if (moneyRes) return moneyRes
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
