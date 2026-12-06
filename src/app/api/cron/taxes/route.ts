import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { adminGuard } from '@/lib/auth-server'
import { MoneyError, debit } from '@/lib/money'
import { NextRequest, NextResponse } from 'next/server'

// CRON API to deduct taxes and bills
export async function GET(request: NextRequest) {
  try {
    // Only the scheduler (with a real CRON_SECRET) or an admin may run this:
    // it debits every citizen with the service role.
    const secret = process.env.CRON_SECRET
    const authHeader = request.headers.get('authorization')
    if (!secret || authHeader !== `Bearer ${secret}`) {
      const denied = await adminGuard()
      if (denied) return denied
    }

    const supabase = createSupabaseAdmin()
    const DESCRIPTION = 'Prélèvement Hebdomadaire (Loyer, Factures, Impôts)'
    const sixDaysAgo = new Date(Date.now() - 6 * 24 * 3600 * 1000).toISOString()

    // Once per week: whoever was already charged in the last 6 days is skipped.
    const { data: alreadyCharged } = await supabase
      .from('transactions')
      .select('from_user_id')
      .eq('type', 'tax')
      .eq('description', DESCRIPTION)
      .gte('created_at', sixDaysAgo)
    const charged = new Set((alreadyCharged || []).map((t: any) => t.from_user_id))

    // Configuration des prélèvements
    const BILLS = 150 // Loyer + Eau + Electricité
    const TAX_RATE = 0.10 // 10% d'impôt sur la fortune/salaire restant
    
    const { data: profiles, error: fetchError } = await supabase
      .from('profiles')
      .select('id, balance, username')

    if (fetchError || !profiles) throw fetchError

    let totalCollected = 0
    let processedUsers = 0

    for (const profile of profiles) {
      if (profile.balance <= 0 || charged.has(profile.id)) continue

      let toPay = 0
      
      // Bills
      const actualBills = Math.min(profile.balance, BILLS)
      toPay += actualBills
      
      // Taxes on remaining balance
      const remainingBalance = profile.balance - actualBills
      const taxes = Math.floor(remainingBalance * TAX_RATE)
      toPay += taxes

      if (toPay > 0) {
        try {
          await debit(profile.id, toPay, 'tax', DESCRIPTION)
          totalCollected += toPay
          processedUsers++
        } catch (e) {
          // Balance changed since it was read: skip this citizen this week.
          if (e instanceof MoneyError && e.code === 'INSUFFICIENT_FUNDS') continue
          throw e
        }
      }
    }

    return NextResponse.json({ 
      success: true, 
      message: `Prélèvements effectués sur ${processedUsers} citoyens. Total collecté : ${totalCollected} €.` 
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
