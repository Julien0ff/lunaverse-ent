import { createSupabaseServer } from '@/lib/supabase-server'
import { NextResponse } from 'next/server'
import { debit, moneyErrorResponse } from '@/lib/money'

export async function POST(req: Request) {
  try {
    const supabase = createSupabaseServer()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const { type } = await req.json()
    
    if (type !== 'weekly' && type !== 'monthly') {
      return NextResponse.json({ error: 'Type d\'abonnement invalide' }, { status: 400 })
    }

    const price = type === 'weekly' ? 45 : 140
    const durationDays = type === 'weekly' ? 7 : 30

    // Current pass, to give it back if the payment is refused.
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('balance, canteen_subscription, canteen_subscription_end')
      .eq('id', user.id)
      .single()

    if (profileError || !profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    const now = new Date()
    const endDate = new Date(now)
    endDate.setDate(endDate.getDate() + durationDays)

    // Activate only if no pass is running (conditional update): a double click,
    // or buying again while active, cannot charge twice.
    const { data: activated, error: activateError } = await supabase
      .from('profiles')
      .update({ canteen_subscription: type, canteen_subscription_end: endDate.toISOString() })
      .eq('id', user.id)
      .or(`canteen_subscription_end.is.null,canteen_subscription_end.lt.${now.toISOString()}`)
      .select('id')

    if (activateError) throw activateError
    if (!activated || activated.length === 0) {
      const until = profile.canteen_subscription_end
        ? new Date(profile.canteen_subscription_end).toLocaleDateString('fr-FR')
        : null
      return NextResponse.json({ error: until ? `Tu as déjà un pass cantine actif jusqu'au ${until}.` : 'Tu as déjà un pass cantine actif.' }, { status: 400 })
    }

    try {
      await debit(user.id, price, 'canteen', `Achat Pass Cantine (${type === 'weekly' ? 'Hebdomadaire' : 'Mensuel'})`)
    } catch (e) {
      // Payment refused: put the previous pass back.
      await supabase
        .from('profiles')
        .update({
          canteen_subscription: profile.canteen_subscription ?? null,
          canteen_subscription_end: profile.canteen_subscription_end ?? null,
        })
        .eq('id', user.id)
      throw e
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    const moneyRes = moneyErrorResponse(error)
    if (moneyRes) return moneyRes
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
