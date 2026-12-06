'use client'

import { useState, useEffect, useRef } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import Image from 'next/image'
import { Papicon } from '@/components/icons/Papicon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { Spinner } from '@/components/ui/Spinner'
import { renderMarkdown } from '@/lib/markdown'
import clsx from 'clsx'
import { renderMarkdown } from '@/lib/markdown'

interface Post {
  id: string
  content: string
  created: string
  expand: {
    user: {
      username: string
      avatar_url: string | null
    }
  }
  likes_count: number
  is_liked: boolean
  image_url?: string | null
  comments_count?: number
}

interface Comment {
  id: string
  content: string
  created_at: string
  expand: {
    user: {
      username: string
      avatar_url: string | null
    }
  }
}

/* ─── Format toolbar button ────────────────────────────────── */
function ToolbarBtn({
  onClick, title, children, active = false
}: { onClick: () => void; title: string; children: React.ReactNode; active?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={clsx(
        'lv-press flex h-10 min-w-10 items-center justify-center rounded-[10px] px-2 text-[14px]',
        active ? 'bg-[var(--lv-active)] text-lv-accent' : 'text-lv-muted hover:bg-lv-card-hover hover:text-lv-text'
      )}
    >
      {children}
    </button>
  )
}

export default function SocialPage() {
  const { profile } = useAuth()
  const { t } = useLanguage()
  const [posts, setPosts] = useState<Post[]>([])
  const [content, setContent] = useState('')
  const [commentingPostId, setCommentingPostId] = useState<string | null>(null)
  const [comments, setComments] = useState<Record<string, Comment[]>>({})
  const [newComment, setNewComment] = useState('')
  const [loading, setLoading] = useState(true)
  const [posting, setPosting] = useState(false)
  const [preview, setPreview] = useState(false)
  const [attachments, setAttachments] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  
  // Create supabase client for browser
  const { supabase } = useAuth()

  /* ─── Fetch posts ──────────────────────────────────────── */
  const fetchPosts = async () => {
    try {
      const res = await fetch('/api/social/posts')
      if (res.ok) {
        const data = await res.json()
        setPosts(data.posts || [])
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchPosts() }, [])

  /* ─── Insert markdown syntax into textarea ─────────────── */
  const insertMarkdown = (prefix: string, suffix = prefix) => {
    const ta = textareaRef.current
    if (!ta) return
    const start = ta.selectionStart
    const end = ta.selectionEnd
    const selected = content.slice(start, end)
    const replacement = selected ? `${prefix}${selected}${suffix}` : `${prefix}texte${suffix}`
    const newContent = content.slice(0, start) + replacement + content.slice(end)
    setContent(newContent)
    setTimeout(() => {
      ta.focus()
      const cursor = start + prefix.length + (selected ? selected.length : 5)
      ta.setSelectionRange(cursor, cursor)
    }, 0)
  }

  const insertBlock = (prefix: string) => {
    const lines = content.split('\n')
    const ta = textareaRef.current
    if (!ta) return
    const pos = ta.selectionStart
    let charCount = 0
    let lineIndex = 0
    for (let i = 0; i < lines.length; i++) {
      if (charCount + lines[i].length >= pos) { lineIndex = i; break }
      charCount += lines[i].length + 1
    }
    lines[lineIndex] = `${prefix} ${lines[lineIndex]}`
    setContent(lines.join('\n'))
  }

  /* ─── File attachments ─────────────────────────────────── */
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    setAttachments(prev => [...prev, ...files].slice(0, 4)) // max 4
  }
  const removeAttachment = (i: number) =>
    setAttachments(prev => prev.filter((_, idx) => idx !== i))

  /* ─── Submit post ──────────────────────────────────────── */
  const handlePost = async () => {
    if (!content.trim() || posting || uploading) return
    setPosting(true)
    
    let image_url = null
    try {
      // 1. Upload first attachment if exists (simpler social version)
      if (attachments.length > 0) {
        setUploading(true)
        const file = attachments[0]
        const fileExt = file.name.split('.').pop()
        const fileName = `${Math.random()}.${fileExt}`
        const filePath = `${profile?.id}/${fileName}`

        const { error: uploadError, data } = await supabase.storage
          .from('posts')
          .upload(filePath, file)

        if (uploadError) throw uploadError
        
        // Get public URL
        const { data: { publicUrl } } = supabase.storage
          .from('posts')
          .getPublicUrl(filePath)
          
        image_url = publicUrl
      }

      // 2. Submit post
      const res = await fetch('/api/social/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          content: content.trim(),
          image_url: image_url
        }),
      })
      if (res.ok) {
        setContent('')
        setAttachments([])
        setPreview(false)
        await fetchPosts()
      }
    } catch (err) {
      console.error('Error post creation:', err)
      alert(t('social_page.post_error'))
    } finally {
      setPosting(false)
      setUploading(false)
    }
  }

  /* ─── Like post ────────────────────────────────────────── */
  const handleLike = async (postId: string) => {
    // Find previous state
    const post = posts.find(p => p.id === postId)
    if (!post) return
    const action = post.is_liked ? 'unlike' : 'like'

    // Optimistic cache update
    setPosts(prev => prev.map(p =>
      p.id === postId
        ? { ...p, is_liked: !p.is_liked, likes_count: p.likes_count + (p.is_liked ? -1 : 1) }
        : p
    ))
    
    // Call the API to persist
    try {
      const res = await fetch('/api/social/likes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ post_id: postId, action }),
      })
      if (!res.ok) {
        // Revert on error
        setPosts(prev => prev.map(p =>
          p.id === postId
            ? { ...p, is_liked: !p.is_liked, likes_count: p.likes_count + (p.is_liked ? -1 : 1) }
            : p
        ))
      }
    } catch (err) {
      console.error('Erreur lors du like:', err)
      // Revert on error
      setPosts(prev => prev.map(p =>
        p.id === postId
          ? { ...p, is_liked: !p.is_liked, likes_count: p.likes_count + (p.is_liked ? -1 : 1) }
          : p
      ))
    }
  }

  /* ─── Comments ────────────────────────────────────────── */
  const fetchComments = async (postId: string) => {
    try {
      const res = await fetch(`/api/social/comments?post_id=${postId}`)
      if (res.ok) {
        const data = await res.json()
        setComments(prev => ({ ...prev, [postId]: data.items }))
      }
    } catch (err) {
      console.error(err)
    }
  }

  const toggleComments = (postId: string) => {
    if (commentingPostId === postId) {
      setCommentingPostId(null)
    } else {
      setCommentingPostId(postId)
      if (!comments[postId]) {
        fetchComments(postId)
      }
    }
  }

  const handleComment = async (postId: string) => {
    if (!newComment.trim()) return
    try {
      const res = await fetch('/api/social/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ post_id: postId, content: newComment.trim() }),
      })
      if (res.ok) {
        const comment = await res.json()
        setComments(prev => ({
          ...prev,
          [postId]: [...(prev[postId] || []), comment]
        }))
        setPosts(prev => prev.map(p => 
          p.id === postId 
            ? { ...p, comments_count: (p.comments_count || 0) + 1 } 
            : p
        ))
        setNewComment('')
      }
    } catch (err) {
      console.error(err)
    }
  }

  const charCount = content.length
  const maxChars = 2000

  const avatar = (url: string | null | undefined) => url || 'https://cdn.discordapp.com/embed/avatars/0.png'
  const myName = (profile as any)?.nickname_rp || profile?.username

  return (
    <div>
      <PageHeader title={t('social_page.title')} subtitle={t('social_page.subtitle')} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">

      {/* Composer */}
      <section className="lv-rise space-y-3 rounded-[var(--lv-r-card)] bg-lv-card p-4 md:p-5 xl:sticky xl:top-2 xl:order-2" style={{ '--i': 0 } as React.CSSProperties}>
        <div className="flex items-center gap-3">
          <Image src={avatar(profile?.avatar_url)} alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover" />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold text-lv-text">{myName || 'Toi'}</p>
            <p className="text-[12px] text-lv-muted">{t('social_page.share')}</p>
          </div>
          <button onClick={() => setPreview(v => !v)} className="btn btn-ghost ml-auto !min-h-[40px] text-[13px]">
            {preview ? t('social_page.edit') : t('social_page.preview')}
          </button>
        </div>

        {preview ? (
          <div
            className="discord-content min-h-[110px] rounded-[14px] bg-[var(--lv-active)] p-3 text-[15px] leading-relaxed text-lv-text"
            dangerouslySetInnerHTML={{ __html: renderMarkdown(content || t('social_page.nothing_preview')) }}
          />
        ) : (
          <textarea
            ref={textareaRef}
            value={content}
            onChange={e => setContent(e.target.value.slice(0, maxChars))}
            placeholder={`Quoi de neuf${myName ? ', ' + myName : ''} ?`}
            aria-label="Nouvelle publication"
            className="lv-input min-h-[110px] resize-y"
            rows={4}
            onKeyDown={e => {
              if (e.key === 'Enter' && e.ctrlKey) handlePost()
              if (e.key === 'b' && e.ctrlKey) { e.preventDefault(); insertMarkdown('**') }
              if (e.key === 'i' && e.ctrlKey) { e.preventDefault(); insertMarkdown('*') }
            }}
          />
        )}

        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {attachments.map((file, i) => (
              <div key={i} className="relative h-20 w-20 overflow-hidden rounded-[12px] bg-[var(--lv-active)]">
                {file.type.startsWith('image') ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={URL.createObjectURL(file)} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-1 text-[11px] text-lv-muted">
                    <Papicon name="paper" size={20} />
                    <span className="w-full truncate text-center">{file.name}</span>
                  </div>
                )}
                <button onClick={() => removeAttachment(i)} aria-label={`Retirer ${file.name}`}
                  className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white hover:bg-[var(--lv-negative)]">
                  <Papicon name="cross" size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1 border-t border-lv-line pt-3">
          {!preview && (
            <>
              <ToolbarBtn onClick={() => insertMarkdown('**')} title="Gras (Ctrl+B)"><b>G</b></ToolbarBtn>
              <ToolbarBtn onClick={() => insertMarkdown('*')} title="Italique (Ctrl+I)"><i className="font-serif">I</i></ToolbarBtn>
              <ToolbarBtn onClick={() => insertMarkdown('__')} title="Souligné"><u>S</u></ToolbarBtn>
              <ToolbarBtn onClick={() => insertMarkdown('~~')} title="Barré"><s>B</s></ToolbarBtn>
              <ToolbarBtn onClick={() => insertMarkdown('`', '`')} title="Code en ligne"><span className="font-mono text-[13px]">{'</>'}</span></ToolbarBtn>
              <ToolbarBtn onClick={() => insertBlock('>')} title="Citation"><span className="text-[18px] leading-none">“</span></ToolbarBtn>
              <ToolbarBtn onClick={() => fileInputRef.current?.click()} title="Ajouter une image"><Papicon name="gallery" size={18} /></ToolbarBtn>
              <input ref={fileInputRef} type="file" multiple accept="image/*,video/*,audio/*,.pdf,.doc,.docx" className="hidden" onChange={handleFileChange} />
            </>
          )}
          <span className={clsx('ml-auto text-[12px] tabular-nums', charCount > maxChars * 0.9 ? 'text-[#FEE75C]' : 'text-lv-muted')}>
            {charCount} / {maxChars}
          </span>
          <button onClick={handlePost} disabled={!content.trim() || posting} className="btn btn-primary ml-2" id="post-submit-btn" title={t('social_page.ctrl_enter')}>
            {posting ? <Spinner /> : t('social_page.publish')}
          </button>
        </div>
      </section>

      {/* Feed */}
      <div className="min-w-0 xl:order-1">
      {loading ? (
        <div className="space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[140px] rounded-[var(--lv-r-card)]" />)}</div>
      ) : posts.length === 0 ? (
        <div className="rounded-[var(--lv-r-card)] bg-lv-card px-6 py-12 text-center">
          <Papicon name="text-bubble" size={32} className="mx-auto text-lv-muted" />
          <p className="mt-3 text-[16px] font-bold text-lv-text">{t('social_page.no_posts')}</p>
          <p className="mt-1 text-[14px] text-lv-muted">{t('social_page.be_first')}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {posts.map((post, i) => {
            const open = commentingPostId === post.id
            return (
              <li key={post.id} className="lv-rise rounded-[var(--lv-r-card)] bg-lv-card p-4 md:p-5" style={{ '--i': Math.min(i + 1, 8) } as React.CSSProperties}>
                <div className="mb-3 flex items-center gap-3">
                  <Image src={avatar(post.expand.user.avatar_url)} alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover" />
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold text-lv-text">{(post.expand.user as any).rp_name || post.expand.user.username}</p>
                    <p className="text-[12px] text-lv-muted">
                      {new Date(post.created).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>

                <div className="discord-content text-[15px] leading-relaxed text-lv-text [overflow-wrap:anywhere]" dangerouslySetInnerHTML={{ __html: renderMarkdown(post.content) }} />

                {post.image_url && (
                  <div className="relative mt-3 aspect-video w-full overflow-hidden rounded-[16px] bg-black/30">
                    <Image src={post.image_url} alt="Image de la publication" fill className="object-contain" unoptimized />
                  </div>
                )}

                <div className="mt-3 flex items-center gap-1 border-t border-lv-line pt-2">
                  <button onClick={() => handleLike(post.id)} aria-pressed={post.is_liked}
                    className={clsx('lv-press inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-[14px] font-semibold hover:bg-lv-card-hover',
                      post.is_liked ? 'text-[#ff7aa8]' : 'text-lv-muted')}>
                    <Papicon name="heart" size={18} /> {post.likes_count > 0 ? post.likes_count : ''} J’aime
                  </button>
                  <button onClick={() => toggleComments(post.id)} aria-expanded={open}
                    className={clsx('lv-press inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-[14px] font-semibold hover:bg-lv-card-hover',
                      open ? 'text-lv-text' : 'text-lv-muted')}>
                    <Papicon name="text-bubble" size={18} /> {(post.comments_count ?? 0) > 0 ? post.comments_count : ''} {t('social_page.comment')}
                  </button>
                </div>

                {open && (
                  <div className="mt-2 space-y-3 border-t border-lv-line pt-3">
                    {comments[post.id]?.map(comment => (
                      <div key={comment.id} className="flex gap-2.5">
                        <Image src={avatar(comment.expand.user.avatar_url)} alt="" width={32} height={32} className="h-8 w-8 flex-shrink-0 rounded-full object-cover" />
                        <div className="min-w-0 flex-1 rounded-[14px] bg-[var(--lv-active)] px-3 py-2">
                          <p className="flex items-baseline justify-between gap-2">
                            <span className="truncate text-[13px] font-semibold text-lv-text">{comment.expand.user.username}</span>
                            <span className="flex-shrink-0 text-[11px] text-lv-muted">{new Date(comment.created_at).toLocaleDateString('fr-FR')}</span>
                          </p>
                          <p className="mt-0.5 text-[14px] text-lv-text-2 [overflow-wrap:anywhere]">{comment.content}</p>
                        </div>
                      </div>
                    ))}
                    {(!comments[post.id] || comments[post.id].length === 0) && (
                      <p className="py-1 text-center text-[13px] text-lv-muted">{t('social_page.no_comments')}</p>
                    )}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newComment}
                        onChange={e => setNewComment(e.target.value)}
                        placeholder={t('social_page.add_comment')}
                        aria-label={t('social_page.add_comment')}
                        className="lv-input"
                        onKeyDown={e => { if (e.key === 'Enter') handleComment(post.id) }}
                      />
                      <button onClick={() => handleComment(post.id)} disabled={!newComment.trim()} aria-label="Envoyer le commentaire" className="btn btn-primary !px-3 disabled:opacity-50">
                        <Papicon name="arrow-right-up" size={18} />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      </div>
      </div>
    </div>
  )
}
