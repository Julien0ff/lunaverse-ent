import type { SupabaseClient } from '@supabase/supabase-js'
import { cleanPronoteHtml, plain } from './normalize'
import { classList, readSettings } from './visibility'

/** Pronote news and surveys, relayed to the Discord announcement channels. */
const SEEN_SETTING = 'pronote_news_keys'
const DEFAULT_CHANNEL = '1504976034750271678'
const DAY = 86_400_000
const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '')

/** Pronote's ids change at each login, so a news item is known by its content. */
export const newsKey = (n: any) => [plain(n.title || ''), plain(n.author || ''), n.creationDate ? new Date(n.creationDate).toISOString().slice(0, 10) : ''].join('|')

/** Posts what was never posted. The very first run only takes note of what exists. */
export async function publishNews(db: Pick<SupabaseClient, 'from'>, items: any[], now = Date.now()): Promise<number> {
  if (!items.length) return 0
  const settings = await readSettings(db, [SEEN_SETTING, 'salon_annonces_generales', 'salon_annonces', 'rp_classes'])
  const first = !Array.isArray(settings[SEEN_SETTING])
  const seen = new Set<string>(first ? [] : settings[SEEN_SETTING])
  const fresh = items.filter(n => !seen.has(newsKey(n)))
  if (!fresh.length) return 0

  // Noted before posting: a failure must not post the same news every 15 minutes.
  fresh.forEach(n => seen.add(newsKey(n)))
  const { error } = await db.from('server_settings').upsert({ key: SEEN_SETTING, value: Array.from(seen).slice(-500), updated_at: new Date(now).toISOString() })
  if (error) throw new Error(error.message)
  if (first) return 0

  const general = digits(settings.salon_annonces_generales || settings.salon_annonces || process.env.DISCORD_ANNONCES_CHANNEL_ID || DEFAULT_CHANNEL)
  const recent = fresh
    .filter(n => !n.creationDate || now - new Date(n.creationDate).getTime() < 7 * DAY)
    .sort((a, b) => new Date(a.creationDate || 0).getTime() - new Date(b.creationDate || 0).getTime())
  let posted = 0
  for (const item of recent) {
    const media = extractPronoteMedia(item)
    const about = `${plain(item.title || '')} ${plain(item.category?.name || '')}`.split(/[^a-z0-9]+/)
    const target = classList(settings.rp_classes).find(c => about.includes(plain(c.name)))
    if (await sendDiscordNewsNotification({ channelId: general, embed: buildPronoteNewsEmbed(item, media), primaryImage: media.images[0] })) posted++
    const channel = digits(target?.channelId)
    if (channel && channel !== general) {
      await sendDiscordNewsNotification({ channelId: channel, roleMention: digits(target!.roleId) ? `<@&${digits(target!.roleId)}>` : '', embed: buildPronoteNewsEmbed(item, media), primaryImage: media.images[0] })
    }
  }
  return posted
}

function extractImagesFromHtml(html: string): string[] {
  if (!html) return []
  const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi
  const urls: string[] = []
  let match
  while ((match = imgRegex.exec(html)) !== null) {
    if (match[1]) urls.push(match[1])
  }
  return urls
}

function extractPronoteMedia(item: any): {
  images: Array<{ name: string; url: string }>
  files: Array<{ name: string; url: string }>
} {
  const allAttachments: any[] = []
  if (Array.isArray(item.attachments)) {
    allAttachments.push(...item.attachments)
  }
  if (item.question?.attachments && Array.isArray(item.question.attachments)) {
    allAttachments.push(...item.question.attachments)
  }
  if (Array.isArray(item.questions)) {
    for (const q of item.questions) {
      if (Array.isArray(q.attachments)) {
        allAttachments.push(...q.attachments)
      }
    }
  }

  const contentHtml = item.content || item.question?.content || ''
  const inlineImages = extractImagesFromHtml(contentHtml)
  for (const src of inlineImages) {
    allAttachments.push({
      name: 'image_annonce.png',
      url: src,
    })
  }

  const seenUrls = new Set<string>()
  const images: Array<{ name: string; url: string }> = []
  const files: Array<{ name: string; url: string }> = []
  const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg']

  for (const att of allAttachments) {
    if (!att || !att.url || seenUrls.has(att.url)) continue
    seenUrls.add(att.url)

    const name = (att.name || '').trim()
    const lowerName = name.toLowerCase()
    const isImage = IMAGE_EXTS.some(ext => lowerName.endsWith(ext)) || att.url.toLowerCase().includes('.jpg') || att.url.toLowerCase().includes('.png')

    if (isImage) {
      images.push({ name: name || 'image.png', url: att.url })
    } else {
      files.push({ name: name || 'Document joint', url: att.url })
    }
  }

  return { images, files }
}

function buildPronoteNewsEmbed(
  item: any,
  media: { images: Array<{ name: string; url: string }>; files: Array<{ name: string; url: string }> }
) {
  const isSurvey = item.is === 'survey'
  const title = (item.title || (isSurvey ? 'Sondage de l\'établissement' : 'Information de l\'établissement')).trim()
  const author = (item.author || 'Direction / Vie Scolaire').trim()
  const category = (item.category?.name || (isSurvey ? 'Sondage' : 'Information générale')).trim()

  const creationDate = item.creationDate ? new Date(item.creationDate) : new Date()
  const dateFormatted = creationDate.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  const descriptionLines: string[] = []

  descriptionLines.push(`👤 **Auteur :** ${author}`)
  descriptionLines.push(`📁 **Catégorie :** ${category}`)
  if (isSurvey && item.isAnonymous !== undefined) {
    descriptionLines.push(`🔒 **Type :** ${item.isAnonymous ? 'Sondage anonyme' : 'Sondage nominatif'}`)
  }
  if (item.endDate) {
    const endFormatted = new Date(item.endDate).toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    descriptionLines.push(`⏳ **Date limite :** ${endFormatted}`)
  } else {
    descriptionLines.push(`📅 **Date :** ${dateFormatted}`)
  }
  descriptionLines.push('───────────────────────────────')

  if (!isSurvey) {
    const rawContent = item.content || item.question?.content || ''
    const cleanContent = cleanPronoteHtml(rawContent)
    if (cleanContent) {
      const maxLen = 3000
      descriptionLines.push(cleanContent.length > maxLen ? cleanContent.slice(0, maxLen) + '\n\n*(Texte tronqué...)*' : cleanContent)
    }
  } else {
    if (Array.isArray(item.questions) && item.questions.length > 0) {
      item.questions.forEach((q: any, qIdx: number) => {
        const qTitle = (q.fullTitle || q.title || `Question ${qIdx + 1}`).trim()
        descriptionLines.push(`**❓ Question ${qIdx + 1} : ${qTitle}**`)
        const qContent = cleanPronoteHtml(q.content || '')
        if (qContent && qContent !== qTitle) {
          descriptionLines.push(qContent)
        }
        if (Array.isArray(q.choices) && q.choices.length > 0) {
          descriptionLines.push(`*Choix proposés :*`)
          q.choices.forEach((c: any) => {
            descriptionLines.push(`▫️ ${c.value}`)
          })
        }
        descriptionLines.push('')
      })
      descriptionLines.push(`👉 *Rendez-vous sur votre espace Pronote pour voter !*`)
    }
  }

  if (media.files.length > 0) {
    descriptionLines.push('')
    descriptionLines.push('📎 **Documents joints :**')
    media.files.forEach(f => {
      descriptionLines.push(`• [${f.name}](${f.url})`)
    })
  }

  if (media.images.length > 1) {
    descriptionLines.push('')
    descriptionLines.push('🖼️ **Autres images :**')
    media.images.slice(1).forEach((img, idx) => {
      descriptionLines.push(`• [Image ${idx + 2} : ${img.name}](${img.url})`)
    })
  }

  const embed: any = {
    title: isSurvey ? `📊 SONDAGE PRONOTE : ${title.toUpperCase()}` : `📢 INFORMATION PRONOTE : ${title.toUpperCase()}`,
    description: descriptionLines.join('\n'),
    color: isSurvey ? 0xFEE75C : 0x5865F2,
    footer: {
      text: isSurvey ? 'LunaVerse ENT — Sondage Pronote' : 'LunaVerse ENT — Actualités Pronote',
    },
    timestamp: creationDate.toISOString(),
  }

  return embed
}

async function sendDiscordNewsNotification({
  channelId,
  roleMention,
  embed,
  primaryImage,
}: {
  channelId: string
  roleMention?: string
  embed: any
  primaryImage?: { name: string; url: string }
}) {
  const token = process.env.DISCORD_BOT_TOKEN
  if (!token || !channelId) return false

  // Tenter de télécharger l'image et l'envoyer comme pièce jointe directe dans Discord
  if (primaryImage?.url) {
    try {
      const imgRes = await fetch(primaryImage.url, {
        headers: {
          'User-Agent': "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 PRONOTE Mobile APP Version/2.0.11",
        },
      })

      if (imgRes.ok) {
        const ab = await imgRes.arrayBuffer()
        const buf = Buffer.from(ab)
        if (buf.length > 0 && buf.length < 8 * 1024 * 1024) {
          const safeName = primaryImage.name.replace(/[^a-zA-Z0-9._-]/g, '_') || 'image.png'
          const finalEmbed = {
            ...embed,
            image: { url: `attachment://${safeName}` },
          }

          const formData = new FormData()
          formData.append(
            'payload_json',
            JSON.stringify({
              content: roleMention || undefined,
              embeds: [finalEmbed],
            })
          )
          const blob = new Blob([buf], { type: imgRes.headers.get('content-type') || 'image/png' })
          formData.append('files[0]', blob, safeName)

          const postRes = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
            method: 'POST',
            headers: {
              Authorization: `Bot ${token}`,
            },
            body: formData,
          })

          if (postRes.ok) return true
        }
      }
    } catch (fetchErr) {
      console.warn('[PronoteSync] Impossible de joindre l\'image en direct, fallback embed URL:', fetchErr)
    }

    embed.image = { url: primaryImage.url }
  }

  // Envoi standard en JSON
  try {
    const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        content: roleMention || undefined,
        embeds: [embed],
      }),
    })
    return res.ok
  } catch (err) {
    console.error(`[PronoteSync] Erreur lors de l'envoi de l'annonce Pronote au salon ${channelId}:`, err)
    return false
  }
}
