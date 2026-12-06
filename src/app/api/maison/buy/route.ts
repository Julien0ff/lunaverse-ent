import { createSupabaseServer } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { NextResponse } from 'next/server'
import { credit, debit, moneyErrorResponse } from '@/lib/money'
import { createHouseDiscordChannels, deleteDiscordChannel } from '@/lib/discord-api'

const PRICES = {
  'Appartement': 5000,
  'Maison': 20000,
  'Villa': 50000
}

export async function POST(req: Request) {
  try {
    const supabase = createSupabaseServer()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { type } = await req.json()
    if (!['Appartement', 'Maison', 'Villa'].includes(type)) {
      return NextResponse.json({ error: 'Invalid house type' }, { status: 400 })
    }
    const price = PRICES[type as keyof typeof PRICES]

    // Check if user already has a house
    const { data: existingHouse } = await supabase.from('houses').select('id').eq('owner_id', user.id).maybeSingle()
    if (existingHouse) {
      return NextResponse.json({ error: 'Vous possédez déjà une maison.' }, { status: 400 })
    }

    // We use Admin to bypass RLS for fetching the profile and updating the wallet
    const admin = createSupabaseAdmin()

    // Get user balance and profile
    const { data: profile, error: profileError } = await admin.from('profiles').select('balance, discord_id, username, nickname_rp').eq('id', user.id).single()
    if (!profile) return NextResponse.json({ error: 'Profile not found: ' + (profileError?.message || 'No profile data') }, { status: 404 })

    // 1. Deduct money (atomic, refuses if short)
    await debit(user.id, price, 'house', `Achat logement : ${type}`)

    // 2. Create Discord Channels
    const ownerPseudo = profile.nickname_rp || profile.username
    let discordCatId = null
    let channels = null
    
    if (profile.discord_id) {
       channels = await createHouseDiscordChannels(ownerPseudo, profile.discord_id)
       if (channels) {
         discordCatId = channels.categoryId
       }
    }

    // 3. Create House
    const { data: house, error: houseError } = await supabase.from('houses').insert({
      owner_id: user.id,
      house_type: type,
      sq_meters: type === 'Villa' ? 250 : type === 'Maison' ? 120 : 60,
      discord_category_id: discordCatId
    }).select().single()
    
    if (houseError) {
      // The purchase failed after payment: remove the Discord channels and give the money back.
      if (channels) {
        for (const id of [channels.textChannelId, channels.voiceChannelId, channels.categoryId]) {
          if (id) await deleteDiscordChannel(id)
        }
      }
      await credit(user.id, price, 'house', `Remboursement achat logement : ${type}`)
      // One house per owner (unique index): a second parallel purchase lands here.
      if ((houseError as any).code === '23505') {
        return NextResponse.json({ error: 'Vous possédez déjà une maison.' }, { status: 400 })
      }
      throw houseError
    }

    // 4. Save default rooms if created
    if (channels) {
      await supabase.from('house_rooms').insert([
        { house_id: house.id, name: 'salon', type: 'text', discord_channel_id: channels.textChannelId },
        { house_id: house.id, name: 'vocal', type: 'voice', discord_channel_id: channels.voiceChannelId }
      ])
    }

    return NextResponse.json({ success: true, house })
  } catch (err: any) {
    const moneyRes = moneyErrorResponse(err)
    if (moneyRes) return moneyRes
    console.error('Error buying house:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
