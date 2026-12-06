import { createSupabaseServer } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { NextRequest, NextResponse } from 'next/server'

/**
 * Admin management (grant / revoke the 'admin' role from the ENT).
 *
 * - GET    → list of current admins + whether the caller can manage them
 * - POST   { userId } → grant the 'admin' role
 * - DELETE ?userId=… → revoke the 'admin' role
 *
 * Only super-admins (ADMIN_DISCORD_IDS) may grant/revoke. Super-admins themselves
 * are defined by the env var and cannot be revoked from here.
 */

function getEnvAdmins() {
    return (process.env.ADMIN_DISCORD_IDS || '').split(',').map(s => s.trim()).filter(Boolean)
}

async function getCaller() {
    const supabase = createSupabaseServer()
    const admin = createSupabaseAdmin()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { admin, user: null, isSuperAdmin: false }

    const { data: profile } = await admin.from('profiles').select('discord_id').eq('id', user.id).maybeSingle()
    const isSuperAdmin = Boolean(profile?.discord_id && getEnvAdmins().includes(profile.discord_id))
    return { admin, user, isSuperAdmin }
}

/** Add/remove a Discord role via the bot REST API, in every guild the bot is in. Best-effort. */
async function setDiscordRole(discordId: string, discordRoleId: string, add: boolean): Promise<boolean> {
    const token = process.env.DISCORD_BOT_TOKEN
    if (!token || !discordId || !discordRoleId) return false
    const headers = { Authorization: `Bot ${token}`, 'X-Audit-Log-Reason': add ? 'Promu admin depuis l\'ENT' : 'Retiré des admins depuis l\'ENT' }
    try {
        const guildsRes = await fetch('https://discord.com/api/v10/users/@me/guilds', { headers })
        if (!guildsRes.ok) return false
        const guilds: { id: string }[] = await guildsRes.json()
        let ok = false
        for (const g of guilds) {
            const res = await fetch(`https://discord.com/api/v10/guilds/${g.id}/members/${discordId}/roles/${discordRoleId}`, {
                method: add ? 'PUT' : 'DELETE',
                headers,
            })
            if (res.ok) ok = true
        }
        return ok
    } catch (e) {
        console.error('[ADMINS] Discord role update failed:', e)
        return false
    }
}

async function getAdminRole(admin: ReturnType<typeof createSupabaseAdmin>) {
    const { data } = await admin.from('roles').select('id, name, discord_role_id').eq('name', 'admin').maybeSingle()
    return data
}

export async function GET() {
    try {
        const { admin, user, isSuperAdmin } = await getCaller()
        if (!user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

        const role = await getAdminRole(admin)
        const envAdmins = getEnvAdmins()

        let adminUserIds: string[] = []
        if (role) {
            const { data } = await admin.from('user_roles').select('user_id').eq('role_id', role.id)
            adminUserIds = (data || []).map((r: any) => r.user_id)
        }

        return NextResponse.json({
            canManage: isSuperAdmin,
            adminUserIds,
            superAdminDiscordIds: envAdmins,
            adminRoleSyncedFromDiscord: Boolean(role?.discord_role_id),
        })
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}

export async function POST(request: NextRequest) {
    try {
        const { admin, user, isSuperAdmin } = await getCaller()
        if (!user || !isSuperAdmin) {
            return NextResponse.json({ error: 'Seul un Super Admin peut gérer les administrateurs.' }, { status: 403 })
        }

        const { userId } = await request.json()
        if (!userId) return NextResponse.json({ error: 'userId requis' }, { status: 400 })

        const role = await getAdminRole(admin)
        if (!role) return NextResponse.json({ error: "Le rôle 'admin' n'existe pas (créez-le dans Rôles)." }, { status: 400 })

        const { error } = await admin.from('user_roles').upsert(
            { user_id: userId, role_id: role.id },
            { onConflict: 'user_id,role_id' }
        )
        if (error) throw error

        const { data: target } = await admin.from('profiles').select('discord_id').eq('id', userId).maybeSingle()
        if (target?.discord_id && role.discord_role_id) {
            await setDiscordRole(target.discord_id, role.discord_role_id, true)
        }

        return NextResponse.json({ success: true })
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const { admin, user, isSuperAdmin } = await getCaller()
        if (!user || !isSuperAdmin) {
            return NextResponse.json({ error: 'Seul un Super Admin peut gérer les administrateurs.' }, { status: 403 })
        }

        const userId = new URL(request.url).searchParams.get('userId')
        if (!userId) return NextResponse.json({ error: 'userId requis' }, { status: 400 })

        const { data: target } = await admin.from('profiles').select('discord_id').eq('id', userId).maybeSingle()
        if (target?.discord_id && getEnvAdmins().includes(target.discord_id)) {
            return NextResponse.json({ error: 'Ce compte est Super Admin (ADMIN_DISCORD_IDS) : retirez-le de la variable d\'environnement.' }, { status: 400 })
        }

        const role = await getAdminRole(admin)
        if (!role) return NextResponse.json({ success: true })

        const { error } = await admin.from('user_roles').delete().eq('user_id', userId).eq('role_id', role.id)
        if (error) throw error

        // The admin role is mirrored from Discord: remove it there too, otherwise the sync gives it back.
        let discordSynced = true
        if (target?.discord_id && role.discord_role_id) {
            discordSynced = await setDiscordRole(target.discord_id, role.discord_role_id, false)
        }

        return NextResponse.json({
            success: true,
            warning: discordSynced
                ? undefined
                : 'Retiré de l\'ENT, mais impossible de retirer le rôle Discord : retirez-le à la main, sinon la synchro le lui redonnera.',
        })
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}
