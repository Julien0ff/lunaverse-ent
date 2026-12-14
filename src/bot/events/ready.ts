import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import { commands } from '../commands'
import { startSchedulers } from '../schedulers'
import { startRealtime } from '../realtime'
import { runDepartureSweep } from '../departures'

client.on('ready', async () => {
  console.log(`Bot logged in as ${client.user?.tag}`)
  console.log('📡 Initializing Supabase Realtime synchronization...')

  // Register commands
  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_BOT_TOKEN!)

  try {
    await rest.put(Routes.applicationCommands(client.user!.id), { body: commands.map(c => c.data.toJSON()) })
    console.log('✅ Slash commands registered globally.')
  } catch (error) {
    console.error('❌ Error registering commands:', error)
  }

  // Initial sync
  await syncDiscordData()

  startSchedulers()
  startRealtime()

  // Discord allows one full member list every 30 s, and the sync above just used it.
  setTimeout(runDepartureSweep, 90_000)
})
