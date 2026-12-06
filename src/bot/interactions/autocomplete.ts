import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { AutocompleteInteraction } from 'discord.js'

/** Autocomplete handlers (moved verbatim from the interactionCreate listener). */
export async function handleAutocomplete(interaction: AutocompleteInteraction): Promise<unknown> {
    const focusedValue = interaction.options.getFocused()
    if (interaction.commandName === 'buy' || interaction.commandName === 'utiliser') {
      try {
        const profile = await getProfile(interaction.user.id)
        if (interaction.commandName === 'utiliser' && profile) {
          // Autocomplete from purchases
          const { data: purchases } = await supabase
            .from('purchases')
            .select('item:shop_items(id, name)')
            .eq('user_id', profile.id)

          const f = focusedValue.toLowerCase()
          const matched = (purchases || [])
            .map((p: any) => p.item)
            .filter((item: any) => item && item.name && item.name.toLowerCase().includes(f))

          // Remove duplicates
          const uniqueNames = Array.from(new Set(matched.map((i: any) => i.name)))
          await interaction.respond(
            uniqueNames.slice(0, 25).map((name: any) => ({ name, value: name }))
          )
        } else {
          const { data: items } = await supabase
            .from('shop_items')
            .select('id, name, price')
            .eq('is_available', true)
            .ilike('name', `%${focusedValue}%`)
            .limit(25)
          if (items) await interaction.respond(items.map((item: any) => ({ name: `${item.name} (${item.price}€)`, value: item.id })))
        }
      } catch (error) { console.error('Autocomplete error:', error) }
    }
    return
}
