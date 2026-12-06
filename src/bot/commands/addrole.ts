import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('addrole')
  .setDescription('[ADMIN] Assigner un rôle RP à un utilisateur')
  .addUserOption(o => o.setName('utilisateur').setDescription('L\'utilisateur').setRequired(true))
  .addStringOption(o => o.setName('role').setDescription('Nom du rôle dans la DB').setRequired(true)),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const targetUser = interaction.options.getUser('utilisateur')
    const roleName = interaction.options.getString('role')
    if (!targetUser || !roleName) { await interaction.reply('Paramètres invalides.'); return }

    if (!await isAdmin(user.id, interaction)) {
      await interaction.reply({ embeds: [new EmbedBuilder().setColor(ERROR).setTitle('🚫 Accès refusé').setDescription('Vous ne disposez pas des permissions admin.')] })
      return
    }

    const targetProf = await getProfile(targetUser.id)
    if (!targetProf) {
      await interaction.reply('❌ Utilisateur introuvable dans la DB.\nL\'utilisateur doit d\'abord se connecter à l\'ENT.')
      return
    }

    const { data: role } = await supabase.from('roles').select('*').eq('name', roleName).maybeSingle()
    if (!role) {
      const { data: allRoles } = await supabase.from('roles').select('name')
      const list = (allRoles || []).map((r: any) => `\`${r.name}\``).join(', ') || 'Aucun (créez-en dans Supabase)'
      await interaction.reply({ embeds: [new EmbedBuilder().setColor(WARNING).setTitle(`❌ Rôle "${roleName}" introuvable`).setDescription(`Rôles disponibles: ${list}`)] })
      return
    }

    await supabase.from('user_roles').upsert(
      { user_id: targetProf.id, role_id: role.id },
      { onConflict: 'user_id,role_id' }
    )

    await interaction.reply({
      embeds: [new EmbedBuilder()
        .setColor(role.color ? parseInt(role.color.replace('#', ''), 16) : SUCCESS)
        .setTitle('✅ Rôle assigné')
        .setDescription(`Rôle **${role.name}** assigné à ${targetUser.username}.${role.salary_amount > 0 ? `\n💼 Salaire: ${role.salary_amount}€/semaine` : ''}${role.pocket_money > 0 ? `\n🎒 Argent de poche: ${role.pocket_money}€/semaine` : ''}`)
        .setTimestamp()]
    })
    return
  },
}

export default command
