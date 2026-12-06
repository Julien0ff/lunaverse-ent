import { createSupabaseServer } from '@/lib/supabase-server'
import { NextResponse } from 'next/server'
import { credit, moneyErrorResponse } from '@/lib/money'
import { deleteDiscordChannel } from '@/lib/discord-api'

const PRICES = {
  'Appartement': 5000,
  'Maison': 20000,
  'Villa': 50000
}

export async function DELETE(req: Request) {
  try {
    const supabase = createSupabaseServer()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    // Check if user owns the house
    const { data: house, error: houseErr } = await supabase.from('houses').select('*').eq('owner_id', user.id).limit(1).maybeSingle()
    if (houseErr) console.error('House query error:', houseErr)
    if (!house) {
      return NextResponse.json({ error: 'Vous ne possédez aucune maison.' }, { status: 400 })
    }

    // Column is house_type (see maison/buy); `type` kept as a fallback for old rows.
    const houseType = house.house_type ?? house.type
    const price = PRICES[houseType as keyof typeof PRICES] || 0
    const refund = Math.floor(price * 0.5) // 50% refund

    // Rooms are needed for Discord cleanup after the house row is gone.
    const { data: rooms } = await supabase.from('house_rooms').select('discord_channel_id').eq('house_id', house.id)

    // Delete the house first: only the request that actually deletes it gets the refund.
    const { data: deleted, error: houseError } = await supabase.from('houses').delete().eq('id', house.id).select('id')
    if (houseError) throw houseError
    if (!deleted || deleted.length === 0) {
      return NextResponse.json({ error: 'Vous ne possédez aucune maison.' }, { status: 400 })
    }

    if (refund > 0) await credit(user.id, refund, 'house', `Vente logement : ${houseType}`)

    // Delete Discord channels, then the category
    if (house.discord_category_id) {
      for (const r of rooms || []) {
        if (r.discord_channel_id) await deleteDiscordChannel(r.discord_channel_id)
      }
      await deleteDiscordChannel(house.discord_category_id)
    }

    return NextResponse.json({ success: true, refund })
  } catch (err: any) {
    const moneyRes = moneyErrorResponse(err)
    if (moneyRes) return moneyRes
    console.error('Error selling house:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
