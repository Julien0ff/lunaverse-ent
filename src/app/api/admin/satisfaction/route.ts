import { adminGuard } from '@/lib/auth-server'
import { createSupabaseServer } from '@/lib/supabase-server'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const denied = await adminGuard()
  if (denied) return denied

    try {
        const supabase = createSupabaseServer()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const { data: forms, error } = await supabase
            .from('satisfaction_forms')
            .select('*')
            .order('created_at', { ascending: false })

        if (error) throw error

        // Fetch profiles to attach username and avatar
        const discordIds = forms.map(f => f.target_discord_id).filter(Boolean)
        const { data: profiles } = await supabase.from('profiles').select('discord_id, username, avatar_url, nickname_rp').in('discord_id', discordIds)
        const profileMap = new Map((profiles || []).map(p => [p.discord_id, p]))
        
        const enrichedForms = forms.map(f => ({
            ...f,
            profile: f.target_discord_id ? profileMap.get(f.target_discord_id) : null
        }))

        return NextResponse.json({ forms: enrichedForms })
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}

export async function POST(req: Request) {
  const denied = await adminGuard()
  if (denied) return denied

    try {
        const supabase = createSupabaseServer()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const body = await req.json()
        const { target_discord_id } = body

        if (!target_discord_id) {
            return NextResponse.json({ error: 'target_discord_id is required' }, { status: 400 })
        }

        const { data, error } = await supabase
            .from('satisfaction_forms')
            .insert({
                target_discord_id,
                status: 'draft'
            })
            .select()
            .single()

        if (error) throw error

        return NextResponse.json({ form: data })
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}
