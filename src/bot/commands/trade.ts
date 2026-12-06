import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('trade')
  .setDescription('Échanger ou donner un objet à un autre joueur')
  .addUserOption(o => o.setName('utilisateur').setDescription('La cible de votre échange').setRequired(true))
  .addStringOption(o => o.setName('objet').setDescription('Le nom (ou ID) de l\'objet à donner').setRequired(true)),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const uTarget = interaction.options.getUser('utilisateur')
    const itemQuery = interaction.options.getString('objet')?.toLowerCase()

    if (!uTarget || !itemQuery) return

    if (uTarget.id === user.id) {
      await interaction.reply({ content: '❌ Vous ne pouvez pas vous échanger un objet à vous-même.', ephemeral: true })
      return
    }

    const sourceProfile = await getProfile(user.id)
    const targetProfile = await getProfile(uTarget.id)

    if (!sourceProfile || !targetProfile) {
      await interaction.reply({ content: '❌ L\'un des joueurs n\'est pas inscrit dans la base.', ephemeral: true })
      return
    }

    // Fetch source user's inventory
    const { data: inventory, error: invError } = await supabase
      .from('purchases')
      .select('id, item_id')
      .eq('user_id', sourceProfile.id)
      .is('used_at', null)

    if (invError || !inventory || inventory.length === 0) {
      await interaction.reply({ content: '❌ Vous ne possédez aucun objet.', ephemeral: true })
      return
    }

    // Find matching item by ID
    const matchedItem = inventory.find(i => i.item_id.toLowerCase().includes(itemQuery))

    if (!matchedItem) {
      await interaction.reply({ content: `❌ Vous ne possédez aucun objet correspondant à "${itemQuery}".`, ephemeral: true })
      return
    }

    // Transfer the item
    const { error: transferError } = await supabase
      .from('purchases')
      .update({ user_id: targetProfile.id })
      .eq('id', matchedItem.id)

    if (transferError) {
      console.error(transferError)
      await interaction.reply({ content: '❌ Erreur lors du transfert.', ephemeral: true })
      return
    }

    await interaction.reply({ content: `✅ Vous avez donné **${matchedItem.item_id}** à <@${uTarget.id}> !` })
    return
  },
}

export default command
