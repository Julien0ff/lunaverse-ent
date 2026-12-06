import { adminGuard } from '@/lib/auth-server'
import { createSupabaseServer } from '@/lib/supabase-server'
import { NextResponse } from 'next/server'
import { generateInterviewQuestions } from '@/lib/interview-questions'
import { sendDiscordDMByDiscordId, setDiscordMemberNickname, addDiscordMemberRole } from '@/lib/discord-api'

export const dynamic = 'force-dynamic'

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const denied = await adminGuard()
  if (denied) return denied

    try {
        const supabase = createSupabaseServer()
        const { data, error } = await supabase
            .from('interviews')
            .select('*, inspector:inspector_id (username, avatar_url)')
            .eq('id', params.id)
            .single()

        if (error) throw error

        let profile = null
        if (data.candidate_discord_id) {
            const { data: profileData } = await supabase.from('profiles').select('discord_id, username, avatar_url, nickname_rp').eq('discord_id', data.candidate_discord_id).maybeSingle()
            profile = profileData
        }

        return NextResponse.json({ interview: { ...data, profile } })
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const denied = await adminGuard()
  if (denied) return denied

    try {
        const supabase = createSupabaseServer()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const body = await req.json()
        
        // 1. Fetch old data to compare
        const { data: oldData } = await supabase.from('interviews').select('*').eq('id', params.id).single()
        if (!oldData) throw new Error('Interview not found')

        let questions_data = body.questions_data
        
        // If target_role is updated OR we transition to 'scheduled' without oral questions, generate them
        const isScheduling = body.status === 'scheduled' && oldData.status !== 'scheduled';
        if ((body.target_role && body.target_role !== oldData.target_role) || isScheduling) {
            const q = generateInterviewQuestions(body.target_role || oldData.target_role)
            const oralQuestions = q.map((question: any) => ({
                ...question,
                note: null,
                response: '',
                isOral: true
            }))

            if (isScheduling) {
                // Keep existing (dossier) questions and append new oral ones
                questions_data = [...(body.questions_data || oldData.questions_data || []), ...oralQuestions]
            } else {
                questions_data = oralQuestions
            }
        }

        // Auto calculate global note if we have dossier_note and interview_note
        let global_note = body.global_note
        if (body.interview_note !== undefined && body.dossier_note !== undefined) {
            const oral = parseFloat(body.interview_note) || 0
            const dossier = parseFloat(body.dossier_note) || 0
            global_note = ((dossier + (oral * 2)) / 3).toFixed(2)
        }

        const updates = { ...body, global_note, ...(questions_data && { questions_data }) }
        
        // Remove joined fields before updating
        delete updates.inspector
        delete updates.profile
        
        const { data, error } = await supabase
            .from('interviews')
            .update(updates)
            .eq('id', params.id)
            .select()
            .single()

        if (error) throw error

        // --- DISCORD INTEGRATION ---
        
        // 1. DM for Convocation
        if (
            (updates.scheduled_at && updates.scheduled_at !== oldData.scheduled_at) ||
            (updates.vocal_channel_name && updates.vocal_channel_name !== oldData.vocal_channel_name)
        ) {
            const dateStr = data.scheduled_at ? new Date(data.scheduled_at).toLocaleString('fr-FR') : 'à définir'
            const chanStr = data.vocal_channel_name || 'à définir'
            if (data.candidate_discord_id) {
                const components = [
                    {
                        type: 1, // ActionRow
                        components: [
                            {
                                type: 2, // Button
                                style: 5, // Link
                                label: '📅 Pas disponible ? Proposer une autre date',
                                url: 'https://ent.lunaverse.fr/recrutement'
                            }
                        ]
                    }
                ]

                await sendDiscordDMByDiscordId(data.candidate_discord_id, {
                    title: `📅 Convocation à un Entretien : ${data.target_role}`,
                    description: `Félicitations, votre dossier a été retenu ! Vous êtes convoqué à un entretien pour le poste de **${data.target_role}**.\n\n**Date :** ${dateStr}\n**Lieu :** Salon Vocal \`${chanStr}\`\n\n⚠️ *Vous n'êtes pas disponible ce jour-là ? Cliquez sur le bouton ci-dessous pour proposer directement un autre créneau depuis l'ENT.*`,
                    color: 0x5865F2,
                    footer: { text: 'LunaVerse — Recrutement' }
                }, components)
            }
        }

        // 2. Acceptance Logic
        if (updates.status === 'accepted' && oldData.status !== 'accepted') {
            const newNick = `${data.target_role} | ${data.rp_firstname} ${data.rp_lastname}`
            await setDiscordMemberNickname(data.candidate_discord_id, newNick)
            
            // Try to add the role in Discord (and update profile in DB)
            const { data: dbRoles } = await supabase.from('roles').select('id, discord_role_id').ilike('name', `%${data.target_role}%`).limit(1)
            if (dbRoles && dbRoles.length > 0) {
                const targetRole = dbRoles[0]
                if (targetRole.discord_role_id) {
                    await addDiscordMemberRole(data.candidate_discord_id, targetRole.discord_role_id)
                }
                await supabase.from('user_roles').upsert({ user_id: data.candidate_id, role_id: targetRole.id })
            }
            // Update profile nickname
            await supabase.from('profiles').update({ nickname_rp: `${data.rp_firstname} ${data.rp_lastname}` }).eq('id', data.candidate_id)
            
            if (data.candidate_discord_id) {
                await sendDiscordDMByDiscordId(data.candidate_discord_id, {
                    title: `🎉 Résultats de recrutement`,
                    description: `Tu as reçu tes résultats pour le poste de **${data.target_role}**.\n\nJe te laisse les consulter sur [l'ENT (ent.lunaverse.fr)](https://ent.lunaverse.fr/recrutement).`,
                    color: 0x57F287
                })
            }
        } else if (updates.status === 'refused' && oldData.status !== 'refused') {
            if (data.candidate_discord_id) {
                await sendDiscordDMByDiscordId(data.candidate_discord_id, {
                    title: `❌ Résultats de recrutement`,
                    description: `Tu as reçu tes résultats pour le poste de **${data.target_role}**.\n\nJe te laisse les consulter sur [l'ENT (ent.lunaverse.fr)](https://ent.lunaverse.fr/recrutement).`,
                    color: 0xED4245
                })
            }
        }

        return NextResponse.json({ interview: data })
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const denied = await adminGuard()
  if (denied) return denied

    try {
        const supabase = createSupabaseServer()
        const { error } = await supabase
            .from('interviews')
            .delete()
            .eq('id', params.id)

        if (error) throw error
        return NextResponse.json({ success: true })
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}
