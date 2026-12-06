import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('utiliser')
  .setDescription('Utiliser un article de votre inventaire')
  .addStringOption(option =>
    option.setName('article').setDescription('Le nom de l\'article').setRequired(true).setAutocomplete(true)
  ),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const articleName = interaction.options.getString('article')
    if (!articleName) { await interaction.reply('Article invalide.'); return }

    const profile = await getProfile(user.id)
    if (!profile) { await interaction.reply('❌ Non enregistré.'); return }

    // Fetch all purchases and find the item locally
    const { data: purchases } = await supabase
      .from('purchases')
      .select('id, quantity, item:item_id(id, name, category, description)')
      .eq('user_id', profile.id)

    if (!purchases || purchases.length === 0) {
      await interaction.reply({ embeds: [new EmbedBuilder().setColor(ERROR).setTitle('❌ Inventaire vide').setDescription('Vous ne possédez aucun article.')] })
      return
    }

    const purchase = (purchases as any[]).find((p: any) => {
      const i = Array.isArray(p.item) ? p.item[0] : p.item
      return i && i.name.toLowerCase() === articleName.toLowerCase() && p.quantity > 0
    })

    if (!purchase) {
      await interaction.reply({ embeds: [new EmbedBuilder().setColor(ERROR).setTitle('❌ Article introuvable').setDescription(`Vous ne possédez pas **${articleName}** ou vous l'avez épuisé. Vérifiez votre inventaire avec \`/inventaire\`.`)] })
      return
    }

    const item = Array.isArray(purchase.item) ? purchase.item[0] : purchase.item

    // Item Effect Mapping
    const itemEffects: Record<string, { faim?: number, soif?: number, fatigue?: number, sante?: number, alcool?: number }> = {
      'barre chocolatée': { faim: 15, fatigue: 10 },
      'bonbons haribo': { faim: 10, sante: -10, soif: -10 },
      'burger lunaverse': { faim: 40, sante: -10 },
      'chips lays': { faim: 20 },
      'cornet de frites': { faim: 20 },
      'croissant': { faim: 10 },
      'croque monsieur': { faim: 30 },
      'madeleine': { faim: 10 },
      'pizza margherita': { faim: 35 },
      'salade césar': { faim: 40 },
      'sandwich jambon-beurre': { faim: 30 },
      'wrap poulet': { faim: 40 },
      'bière': { soif: -20, alcool: -30 },
      'dom pérignon': { soif: -20, alcool: -30 },
      'coca-cola': { soif: 10, fatigue: 15 },
      'eau minérale': { soif: 50 },
      'jus d’orange': { soif: 40 },
      'red bull': { soif: 25 },
      'smoothie fruits': { soif: 40 },
      'doliprane': { sante: 30 },
      'café': { fatigue: 30 },
    };

    const effects = itemEffects[articleName.toLowerCase()];
    let effectLog = '';

    if (effects) {
      const newStats = {
        hunger: Math.min(100, Math.max(0, (profile.hunger ?? 100) + (effects.faim || 0))),
        thirst: Math.min(100, Math.max(0, (profile.thirst ?? 100) + (effects.soif || 0))),
        fatigue: Math.min(100, Math.max(0, (profile.fatigue ?? 100) + (effects.fatigue || 0))),
        health: Math.min(100, Math.max(0, (profile.health ?? 100) + (effects.sante || 0))),
        alcohol: Math.min(100, Math.max(0, (profile.alcohol ?? 0) + (effects.alcool || 0))),
      };

      await supabase.from('profiles').update(newStats).eq('id', profile.id);

      const changes = [];
      if (effects.faim) changes.push(`${effects.faim > 0 ? '+' : ''}${effects.faim} Faim`);
      if (effects.soif) changes.push(`${effects.soif > 0 ? '+' : ''}${effects.soif} Soif`);
      if (effects.fatigue) changes.push(`${effects.fatigue > 0 ? '+' : ''}${effects.fatigue} Énergie`);
      if (effects.sante) changes.push(`${effects.sante > 0 ? '+' : ''}${effects.sante} Santé`);
      if (effects.alcool) changes.push(`${effects.alcool > 0 ? '+' : ''}${effects.alcool} Sobriété`);

      if (changes.length > 0) {
        effectLog = `\n\n**Effets :** ${changes.join(' | ')}`;
      }
    }

    const rpMessages: Record<string, string> = {
      'food': `🍽️ *${interaction.user.displayName} déguste **${item.name}** avec appétit.*`,
      'drink': `🥤 *${interaction.user.displayName} boit **${item.name}** d'une traite.*`,
      'snack': `🍿 *${interaction.user.displayName} grignote **${item.name}** discrètement en cours.*`,
      'clothing': `👕 *${interaction.user.displayName} enfile **${item.name}** avec style.*`,
      'special': `✨ *${interaction.user.displayName} utilise **${item.name}**...*`,
      'luxury': `💎 *${interaction.user.displayName} exhibe fièrement **${item.name}**.*`,
      'cigarettes': `🚬 *${interaction.user.displayName} allume **${item.name}** et souffle une bouffée de fumée.*`,
    }

    const catLower = (item.category || '').toLowerCase()
    const rpMsg = rpMessages[catLower] || `*${interaction.user.displayName} utilise **${item.name}**.*`

    // Deduct item
    if (purchase.quantity > 1) {
      await supabase.from('purchases').update({ quantity: purchase.quantity - 1 }).eq('id', purchase.id)
    } else {
      await supabase.from('purchases').delete().eq('id', purchase.id)
    }

    await interaction.reply({ content: rpMsg + effectLog, allowedMentions: { parse: [] } })
    return
  },
}

export default command
