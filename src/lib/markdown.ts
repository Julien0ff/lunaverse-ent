/* ─── Discord-style markdown renderer ─────────────────────── */
export function renderMarkdown(text: string): string {
  return text
    // Escape HTML first: post content comes from other users.
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
    // Bold: **text**
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    // Italic: *text* or _text_
    .replace(/(?<!\*)\*(?!\*)(.*?)(?<!\*)\*(?!\*)/g, '<em>$1</em>')
    .replace(/(?<!_)_(?!_)(.*?)(?<!_)_(?!_)/g, '<em>$1</em>')
    // Underline: __text__
    .replace(/__(.*?)__/g, '<u>$1</u>')
    // Strikethrough: ~~text~~
    .replace(/~~(.*?)~~/g, '<s>$1</s>')
    // Inline code: `code`
    .replace(/`([^`]+)`/g, '<code class="discord-code">$1</code>')
    // Blockquote: > text
    .replace(/^&gt;\s(.+)/gm, '<blockquote class="discord-quote">$1</blockquote>')
    // Line breaks
    .replace(/\n/g, '<br />')
}
