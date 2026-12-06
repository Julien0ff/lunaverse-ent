/**
 * LunaVerse Discord bot entry point (npm run bot).
 * BOT_DRY_RUN=1 loads every module and listener, prints the command count and exits without connecting.
 */
import { commands } from './commands'

async function main() {
  const { client, supabase } = await import('./context')
  const { setMoneyClient } = await import('@/lib/money')
  // Money moves through the same SQL functions as the site, with the bot's service-role client.
  setMoneyClient(supabase)
  await import('./events/ready')
  await import('./events/members')
  await import('./events/discord-activity')
  const { handleAutocomplete } = await import('./interactions/autocomplete')
  const { handleModal } = await import('./interactions/modals')
  const { handleButton } = await import('./interactions/buttons')
  const { handleSelect } = await import('./interactions/selects')

  const byName = new Map(commands.map(c => [c.data.name, c]))

  client.on('interactionCreate', async (interaction: any) => {
    if (interaction.isChatInputCommand()) {
      const command = byName.get(interaction.commandName)
      if (!command) return
      try {
        await command.execute(interaction)
      } catch (error) {
        console.error('Error handling command:', error)
        if (interaction.isRepliable()) await interaction.reply({ content: 'Une erreur est survenue.', ephemeral: true }).catch(() => null)
      }
      return
    }
    if (interaction.isAutocomplete()) return handleAutocomplete(interaction)
    if (interaction.isModalSubmit()) return handleModal(interaction)
    if (interaction.isButton()) return handleButton(interaction)
    if (interaction.isStringSelectMenu()) return handleSelect(interaction)
  })

  if (process.env.BOT_DRY_RUN === '1') {
    // Every module is loaded and every listener registered; stop before connecting.
    console.log(`commands: ${commands.length}`)
    process.exit(0)
  }

  await client.login(process.env.DISCORD_BOT_TOKEN)
}

main().catch(err => {
  console.error('Bot failed to start:', err)
  process.exit(1)
})
