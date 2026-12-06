import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'

/** Shared body of /frigo and /four (moved verbatim). */
export async function houseAppliance(interaction: any) {
    const channelId = interaction.channelId
    // Check if channel is a house room
    const { data: room } = await supabase.from('house_rooms').select('house_id').eq('discord_channel_id', channelId).maybeSingle()

    if (!room) {
      return interaction.reply({ content: '❌ Vous devez être dans un salon de maison pour utiliser cette commande.', ephemeral: true })
    }

    // Check if house has the item
    const itemToLookFor = interaction.commandName === 'frigo' ? 'frigo' : 'four'
    const { data: hasItem } = await supabase.from('house_items').select('id').eq('house_id', room.house_id).ilike('item_id', `%${itemToLookFor}%`).maybeSingle()

    if (!hasItem) {
      return interaction.reply({ content: `❌ Cette maison ne possède pas de ${itemToLookFor}. Il faut l'acheter depuis l'ENT !`, ephemeral: true })
    }

    // Show basic UI
    const embed = new EmbedBuilder()
      .setTitle(interaction.commandName === 'frigo' ? '❄️ Le Frigo' : '🔥 Le Four')
      .setDescription(`Que voulez-vous faire avec le ${interaction.commandName} ? (Le système de stockage complet sera bientôt disponible)`)
      .setColor(interaction.commandName === 'frigo' ? 0x5865F2 : 0xED4245)

    return interaction.reply({ embeds: [embed], ephemeral: true })
}
