import { createSupabaseServer } from '@/lib/supabase-server'
import { credit, debit, moneyErrorResponse } from '@/lib/money'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    const supabase = createSupabaseServer()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const { data: taxes, error } = await supabase
      .from('taxes')
      .select('*')
      .eq('user_id', user.id)
      .eq('is_paid', false)
      .order('created_at', { ascending: false })

    if (error) throw error

    return NextResponse.json({ items: taxes || [] })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const supabase = createSupabaseServer()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const { debtIds } = await req.json()
    
    if (!debtIds || !Array.isArray(debtIds) || debtIds.length === 0) {
      return NextResponse.json({ error: 'No debts selected' }, { status: 400 })
    }

    // Claim the unpaid debts first (conditional update), so two parallel
    // payments cannot both pay the same debt.
    const { data: claimed, error: claimError } = await supabase
      .from('taxes')
      .update({ is_paid: true, paid_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .eq('is_paid', false)
      .in('id', debtIds)
      .select('id, amount')

    if (claimError) throw claimError
    if (!claimed || claimed.length === 0) {
      return NextResponse.json({ success: true, message: 'Already paid' })
    }

    // Positive rows are debts to pay; negative rows are admin bonuses to collect.
    const round = (n: number) => Math.round(n * 100) / 100
    const totalToPay = round(claimed.filter(d => Number(d.amount) > 0).reduce((sum, d) => sum + Number(d.amount), 0))
    const totalBonus = round(claimed.filter(d => Number(d.amount) < 0).reduce((sum, d) => sum - Number(d.amount), 0))

    try {
      if (totalToPay > 0) {
        await debit(user.id, totalToPay, 'tax', `Règlement d'impôts / amendes (${claimed.length} doc(s))`)
      }
    } catch (e) {
      // Payment refused: give the debts back.
      await supabase.from('taxes').update({ is_paid: false, paid_at: null }).in('id', claimed.map(d => d.id))
      const moneyRes = moneyErrorResponse(e)
      if (moneyRes) return moneyRes
      throw e
    }

    if (totalBonus > 0) {
      await credit(user.id, totalBonus, 'admin', `Prime perçue (${claimed.filter(d => Number(d.amount) < 0).length} prime(s))`)
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
