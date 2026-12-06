import { createSupabaseServer } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { NextResponse } from 'next/server'
import { credit, debit, moneyErrorResponse } from '@/lib/money'
import { createHouseDiscordRoom, deleteDiscordChannel } from '@/lib/discord-api'

const ROOM_PRICE = 500

export async function POST(req: Request) {
  try {
    const supabase = createSupabaseServer()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { name, type } = await req.json()
    if (!name || !['text', 'voice'].includes(type)) {
      return NextResponse.json({ error: 'Invalid room data' }, { status: 400 })
    }

    // Get House
    const { data: house } = await supabase.from('houses').select('id, house_type, discord_category_id').eq('owner_id', user.id).single()
    if (!house) return NextResponse.json({ error: 'House not found' }, { status: 404 })

    // Check Max Rooms
    const { count } = await supabase.from('house_rooms').select('id', { count: 'exact' }).eq('house_id', house.id)
    const maxRooms = house.house_type === 'Villa' ? 40 : house.house_type === 'Maison' ? 20 : 10
    if ((count || 0) >= maxRooms) {
      return NextResponse.json({ error: 'Limite de pièces atteinte' }, { status: 400 })
    }

    const admin = createSupabaseAdmin()
    
    // Check balance
    const { data: profile } = await admin.from('profiles').select('balance').eq('id', user.id).single()
    if (!profile || (profile.balance || 0) < ROOM_PRICE) {
      return NextResponse.json({ error: 'Fonds insuffisants (500 € requis)' }, { status: 400 })
    }

    // Deduct money (atomic, refuses if short)
    await debit(user.id, ROOM_PRICE, 'house', `Nouvelle pièce : ${name}`)

    // Create Discord Channel
    let discord_channel_id = null
    if (house.discord_category_id) {
      discord_channel_id = await createHouseDiscordRoom(house.discord_category_id, name, type as 'text' | 'voice')
    }

    // Save Room
    const { error: insertError } = await supabase.from('house_rooms').insert({
      house_id: house.id,
      name,
      type,
      discord_channel_id
    })

    if (insertError) {
      // Paid but nothing delivered: remove the channel and give the money back.
      if (discord_channel_id) await deleteDiscordChannel(discord_channel_id)
      await credit(user.id, ROOM_PRICE, 'house', `Remboursement pièce : ${name}`)
      throw insertError
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    const moneyRes = moneyErrorResponse(err)
    if (moneyRes) return moneyRes
    console.error('Error creating room:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
