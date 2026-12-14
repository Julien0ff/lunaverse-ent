import { EmbedBuilder, type ButtonInteraction } from 'discord.js'
import { readCredentials } from '@/lib/pronote-credentials'
import { BLURPLE, supabase } from '../context'

const PRONOTE_URL = process.env.NEXT_PUBLIC_PRONOTE_URL || 'https://pronote.lunaverse.fr'

/** « Récupérer mes identifiants »: private answer, for the enrolled student only. */
export async function handleCredentialsButton(interaction: ButtonInteraction) {
  await interaction.deferReply({ ephemeral: true })
  try {
    const answer = await readCredentials(supabase, interaction.customId.split('|')[1], interaction.user.id)
    if (answer.status === 'ok') {
      // Code blocks show any character as typed (a spoiler would break on « || »).
      const block = (v: string) => `\`\`\`\n${v.replace(/```/g, '`\u200b``')}\n\`\`\``
      await interaction.editReply({
        embeds: [new EmbedBuilder()
          .setTitle('Tes identifiants Pronote')
          .setURL(PRONOTE_URL)
          .setColor(BLURPLE)
          .setDescription(`Connecte-toi sur ${PRONOTE_URL}, puis change ton mot de passe.`)
          .addFields({ name: 'Identifiant', value: block(answer.login) }, { name: 'Mot de passe', value: block(answer.password) })
          .setFooter({ text: 'Toi seul vois ce message. Ne partage ces identifiants avec personne.' })],
      })
    } else {
      await interaction.editReply({
        content: answer.status === 'forbidden'
          ? '❌ Ce bouton ne t’est pas destiné.'
          : '⌛ Ces identifiants ne sont plus disponibles. Demande à un admin de t’en renvoyer.',
      })
    }
  } catch (err: any) {
    console.error('[Inscriptions] Credentials not delivered:', err?.message || err)
    await interaction.editReply({ content: '❌ Impossible de lire tes identifiants pour le moment. Réessaie dans un instant.' }).catch(() => null)
  }
}
