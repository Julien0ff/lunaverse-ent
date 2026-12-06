import { createSupabaseServer } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { NextResponse } from 'next/server'
import { syncRolesFromDiscord } from '@/lib/discord-role-sync'

/**
 * GET /api/auth/roles
 * Returns the current user's RP roles using the admin client (bypasses RLS on user_roles).
 */
export async function GET(request: Request) {
    try {
        const supabase = createSupabaseServer()
        const { data: { user }, error } = await supabase.auth.getUser()
        
        // Only the authenticated session decides whose roles are returned.
        const userId = user?.id
        
        if (!userId) {
            console.log('[ROLES] No authenticated user found ')
            return NextResponse.json({ roles: [] })
        }

        console.log(`[ROLES] Fetching roles for user: ${userId}`)

        const admin = createSupabaseAdmin()
        const { data: userRoles } = await admin
            .from('user_roles')
            .select('role:roles (*)')
            .eq('user_id', userId)

        const roles = (userRoles || []).map((ur: any) => ur.role).filter(Boolean)
        console.log(`[ROLES] Found ${roles.length} role(s) in DB: ${roles.map((r: any) => r.name).join(', ') || 'none'}`)
        
        // --- Super Admin Injection ---
        const { data: profile } = await admin.from('profiles').select('discord_id').eq('id', userId).maybeSingle()
        if (profile) {
            console.log(`[ROLES] Discord ID: ${profile.discord_id}`)
            const envAdmins = (process.env.ADMIN_DISCORD_IDS || '').split(',').map(s => s.trim()).filter(Boolean)
            if (envAdmins.includes(profile.discord_id)) {
                console.log(`[ROLES] ✅ Super admin detected via ADMIN_DISCORD_IDS`)
                if (!roles.some(r => r.name === 'admin')) {
                    roles.push({
                        id: 'super-admin-virtual-id',
                        name: 'admin',
                        can_connect: true,
                        color: '#FF0000'
                    })
                }
            } else {
                console.log(`[ROLES] Not in ADMIN_DISCORD_IDS. ENV contains: ${(process.env.ADMIN_DISCORD_IDS || '(empty)')}`)
            }
        } else {
            console.log(`[ROLES] ⚠️ No profile found in DB for user ${userId}`)
        }

        // --- New member: no role grants access yet → read their roles on Discord now ---
        // (otherwise a new student with the role is refused until the bot resyncs)
        if (!roles.some((r: any) => r.can_connect) && profile?.discord_id) {
            const synced = await syncRolesFromDiscord(admin, userId, profile.discord_id)
            for (const role of synced) {
                if (!roles.some((r: any) => r.id === role.id)) roles.push(role)
            }
            console.log(`[ROLES] Discord sync: ${synced.map(r => r.name).join(', ') || 'no matching role'}`)
        }

        console.log(`[ROLES] Returning ${roles.length} role(s) total: ${roles.map((r: any) => r.name).join(', ') || 'none'}`)
        return NextResponse.json({ roles })
    } catch (err: any) {
        console.error('[ROLES] Unexpected error:', err.message)
        return NextResponse.json({ roles: [] })
    }
}
