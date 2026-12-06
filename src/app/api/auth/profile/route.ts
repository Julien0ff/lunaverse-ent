import { createSupabaseServer } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { NextResponse } from 'next/server'
import { fetchDiscordAvatarUrl } from '@/lib/discord-avatar'

export async function POST() {
    try {
        const supabase = createSupabaseServer()
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
        }

        console.log(`[PROFILE] Upserting profile for user: ${user.id} (Discord ID: ${user.user_metadata?.provider_id || user.user_metadata?.sub || '?'})`)
        const admin = createSupabaseAdmin()
        const meta = user.user_metadata || {}

        const discordId = meta.provider_id || meta.sub || user.id
        // The session metadata keeps the avatar from the last login; ask Discord
        // for the current one so a new profile picture shows without re-login.
        const avatarUrl = (await fetchDiscordAvatarUrl(discordId)) ?? meta.avatar_url ?? null

        const profileData = {
            id: user.id,
            discord_id: discordId,
            username:
                meta.custom_claims?.global_name ||
                meta.full_name ||
                meta.name ||
                meta.user_name ||
                meta.preferred_username ||
                'Joueur',
            avatar_url: avatarUrl,
        }

        const { data: upserted, error: upsertErr } = await admin
            .from('profiles')
            .upsert(profileData, { onConflict: 'id' })
            .select()
            .single()

        if (!upsertErr && upserted) {
            return NextResponse.json({ profile: upserted })
        }

        console.warn('Upsert error:', upsertErr?.message)
        const { data: existing } = await admin
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .maybeSingle()

        if (existing) return NextResponse.json({ profile: existing })

        return NextResponse.json({ error: upsertErr?.message || 'Profile error' }, { status: 500 })
    } catch (err: any) {
        console.error('/api/auth/profile error:', err)
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}
