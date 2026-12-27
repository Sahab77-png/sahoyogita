import { useEffect, useState, useRef, memo } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useTranslation } from 'react-i18next'

function PostCard({ post, onUpdate, currentUser, onUserClick }) {
  const { t, i18n } = useTranslation()

  const [comments, setComments] = useState([])
  const [newComment, setNewComment] = useState('')
  const [likesCount, setLikesCount] = useState(0)
  const [isLiked, setIsLiked] = useState(false)
  const [showComments, setShowComments] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editContent, setEditContent] = useState(post.content || '')
  const [views, setViews] = useState(post.views || 0)

  const [editingCommentId, setEditingCommentId] = useState(null)
  const [editCommentContent, setEditCommentContent] = useState('')
  const [factCheckMessage, setFactCheckMessage] = useState('')

  const [isEnhancing, setIsEnhancing] = useState(false)
  const [isFactChecking, setIsFactChecking] = useState(false)

  const [showLikesModal, setShowLikesModal] = useState(false)
  const [likesList, setLikesList] = useState([])
  const [loadingLikes, setLoadingLikes] = useState(false)

  const longPressTimer = useRef(null)
  const longPressFired = useRef(false)

  useEffect(() => {
    const viewedPosts = JSON.parse(localStorage.getItem('viewedPosts') || '[]')
    if (!viewedPosts.includes(post.id)) {
      supabase.rpc('increment_post_view', { post_id: post.id }).then(({ error }) => {
        if (!error) {
          setViews(prev => prev + 1)
          viewedPosts.push(post.id)
          localStorage.setItem('viewedPosts', JSON.stringify(viewedPosts))
        }
      })
    }
  }, [post.id])

  const loadInteractions = async () => {
    const { data: commentsData } = await supabase
      .from('comments')
      .select('*, profiles(username)')
      .eq('post_id', post.id)
      .order('created_at', { ascending: true })
    setComments(commentsData || [])

    const { data: likesData } = await supabase
      .from('likes')
      .select('user_id')
      .eq('post_id', post.id)
    setLikesCount(likesData?.length || 0)
    setIsLiked(likesData?.some(l => l.user_id === currentUser?.id) || false)
  }

  // ⚡ Only likes reload — comments reload নকৰি
  const reloadLikesOnly = async () => {
    const { data: likesData } = await supabase
      .from('likes')
      .select('user_id')
      .eq('post_id', post.id)
    setLikesCount(likesData?.length || 0)
    setIsLiked(likesData?.some(l => l.user_id === currentUser?.id) || false)
  }

  useEffect(() => { loadInteractions() }, [post.id])

  const toggleLike = async () => {
    const newVal = !isLiked
    const newCount = newVal ? likesCount + 1 : Math.max(0, likesCount - 1)

    setIsLiked(newVal)
    setLikesCount(newCount)

    try {
      if (newVal) {
        const { error } = await supabase
          .from('likes')
          .insert({ post_id: post.id, user_id: currentUser.id })
        if (error && error.code !== '23505') {
          setIsLiked(false)
          setLikesCount(prev => Math.max(0, prev - 1))
          console.error('Like failed:', error)
        }
      } else {
        const { error } = await supabase
          .from('likes')
          .delete()
          .eq('post_id', post.id)
          .eq('user_id', currentUser.id)
        if (error) {
          setIsLiked(true)
          setLikesCount(prev => prev + 1)
          console.error('Unlike failed:', error)
        }
      }
    } catch (err) {
      console.error('Toggle like error:', err)
    }

    reloadLikesOnly()
  }

  const openLikes = async () => {
    setShowLikesModal(true)
    setLoadingLikes(true)
    const { data, error } = await supabase
      .from('likes')
      .select('user_id, created_at, profiles(username, full_name, avatar_url)')
      .eq('post_id', post.id)
      .order('created_at', { ascending: false })
    if (!error) setLikesList(data || [])
    setLoadingLikes(false)
  }

  const handleUpdateComment = async (commentId) => {
    if (!editCommentContent.trim()) return
    await supabase.from('comments').update({ content: editCommentContent }).eq('id', commentId)
    setEditingCommentId(null)
    setEditCommentContent('')
    loadInteractions()
  }

  const handleDeleteComment = async (commentId) => {
    if (window.confirm(t('confirm_delete_comment', 'Are you sure you want to delete this comment?'))) {
      await supabase.from('comments').delete().eq('id', commentId)
      loadInteractions()
    }
  }

  const handleDelete = async () => {
    if (window.confirm(t('confirm_delete', 'Are you sure you want to delete this post?'))) {
      await supabase.from('posts').delete().eq('id', post.id)
      onUpdate()
    }
  }

  const handleSaveEdit = async () => {
    if (!editContent.trim()) return
    await supabase.from('posts').update({ content: editContent }).eq('id', post.id)
    setIsEditing(false)
    onUpdate()
  }

  const sharePost = async () => {
    const url = window.location.origin + window.location.pathname + '?post=' + post.id
    if (navigator.share) {
      await navigator.share({ title: 'Sahoyogita', text: post.content || '', url })
    } else {
      await navigator.clipboard.writeText(url)
      alert(t('copy_success', 'Copied!'))
    }
  }

  const handleAIEnhance = async () => {
    if (!editContent.trim()) return;
    setIsEnhancing(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/gemini-enhance`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`
        },
        body: JSON.stringify({
          prompt: `Improve the following social media post. Fix grammar, spelling, and make it sound natural and engaging in the same language. Return ONLY the improved text, nothing else: "${editContent}"`
        })
      });
      const data = await res.json();
      if (data.result) {
        setEditContent(data.result.trim());
      } else {
        alert(data.error || t('ai_enhance_failed', 'Failed to enhance text.'))
      }
    } catch (err) {
      console.error(err);
      alert(t('ai_server_error', 'Error connecting to AI server.'))
    }
    setIsEnhancing(false);
  }

  const handleFactCheck = async () => {
    if (!post.content) return;
    setFactCheckMessage(t('fact_checking', 'Checking facts with AI... ⏳'))
    setIsFactChecking(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/gemini-enhance`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`
        },
        body: JSON.stringify({
          prompt: `Fact-check this statement briefly: "${post.content}". Respond in the same language as the statement.`
        })
      });
      const data = await res.json();
      if (data.result) {
        setFactCheckMessage(
          data.result + "\n\n" + t('fact_check_disclaimer', 'Disclaimer: AI may not be 100% accurate.')
        )
      } else {
        setFactCheckMessage(
          t('fact_check_failed', 'Failed to fact-check: ') + (data.error || t('unknown_error', 'Unknown error'))
        )
      }
    } catch (err) {
      console.error(err);
      setFactCheckMessage(t('ai_server_error', 'Error connecting to AI server.'))
    }
    setIsFactChecking(false);
  }

  const cancelLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current)
      longPressTimer.current = null
    }
  }

  const handleUserPressStart = () => {
    if (!post.user_id || !onUserClick) return
    longPressFired.current = false
    cancelLongPress()
    longPressTimer.current = setTimeout(() => {
      longPressFired.current = true
      if (navigator.vibrate) navigator.vibrate(40)
      onUserClick(post.user_id)
    }, 450)
  }

  const handleUserPressEnd = () => {
    cancelLongPress()
  }

  const handleUserClick = (e) => {
    if (longPressFired.current) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    if (post.user_id && onUserClick) {
      onUserClick(post.user_id)
    }
  }

  const handleUserContextMenu = (e) => {
    e.preventDefault()
    cancelLongPress()
    if (!longPressFired.current && post.user_id && onUserClick) {
      onUserClick(post.user_id)
    }
  }

  const handleLikeUserClick = (userId) => {
    setShowLikesModal(false)
    if (onUserClick) onUserClick(userId)
  }

  const handleCommentUserClick = (e, userId) => {
    e.stopPropagation()
    if (onUserClick) onUserClick(userId)
  }

  return (
    <div style={{ background: 'white', border: '1px solid #ddd', borderRadius: 8, padding: 16, marginBottom: 16 }}>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>

        <div
          onClick={handleUserClick}
          onTouchStart={handleUserPressStart}
          onTouchEnd={handleUserPressEnd}
          onTouchMove={handleUserPressEnd}
          onContextMenu={handleUserContextMenu}
          style={{
            display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10,
            cursor: onUserClick ? 'pointer' : 'default',
            userSelect: 'none', WebkitTapHighlightColor: 'transparent',
            borderRadius: 8, padding: 2, marginLeft: -2
          }}
        >
          {post.profiles?.avatar_url ? (
            <img
              src={post.profiles.avatar_url}
              alt="Avatar"
              style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', pointerEvents: 'none' }}
            />
          ) : (
            <div style={{
              width: 40, height: 40, borderRadius: '50%', background: '#4CAF50',
              color: 'white', display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontWeight: 'bold', pointerEvents: 'none'
            }}>
              {(post.profiles?.username || 'U')[0].toUpperCase()}
            </div>
          )}
          <div>
            <strong>{post.profiles?.full_name || post.profiles?.username || t('user', 'User')}</strong>
            <div style={{ fontSize: 12, color: '#666' }}>
              @{post.profiles?.username} • {' '}
              {new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(post.created_at))}
            </div>
          </div>
        </div>

        {currentUser?.id === post.user_id && (
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={() => setIsEditing(!isEditing)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#0066cc' }}>
              ✏️ {t('edit', 'Edit')}
            </button>
            <button onClick={handleDelete} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'red' }}>
              🗑️ {t('delete', 'Delete')}
            </button>
          </div>
        )}
      </div>

      {isEditing ? (
        <div style={{ marginTop: 10 }}>
          <textarea
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            style={{ width: '100%', padding: 8, fontSize: 16, borderRadius: 4, border: '1px solid #ccc' }}
            rows={3}
          />
          <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
            <button onClick={handleSaveEdit} style={{ padding: '5px 15px', background: '#4CAF50', color: 'white', border: 'none', borderRadius: 4 }}>{t('save', 'Save')}</button>
            <button onClick={() => setIsEditing(false)} style={{ padding: '5px 15px', background: '#ccc', color: 'black', border: 'none', borderRadius: 4 }}>{t('cancel', 'Cancel')}</button>
            <button onClick={handleAIEnhance} disabled={isEnhancing} style={{ padding: '5px 15px', background: '#9C27B0', color: 'white', border: 'none', borderRadius: 4 }}>
              {isEnhancing ? t('enhancing', '✨ Enhancing...') : t('ai_enhance', '✨ AI Enhance')}
            </button>
          </div>
        </div>
      ) : (
        <div>
          {post.content && <p style={{ whiteSpace: 'pre-wrap', marginBottom: 8 }}>{post.content}</p>}
          <button onClick={handleFactCheck} disabled={isFactChecking} style={{ background: 'none', border: '1px solid #0066cc', color: '#0066cc', padding: '4px 8px', borderRadius: 4, fontSize: 12, cursor: 'pointer', marginBottom: 8 }}>
            {isFactChecking ? t('checking', '🔍 Checking...') : t('fact_check', 'Fact Check')}
          </button>
          {factCheckMessage && (
            <div style={{ background: '#fff3cd', color: '#856404', padding: 10, borderRadius: 4, fontSize: 12, marginBottom: 10, whiteSpace: 'pre-wrap' }}>
              {factCheckMessage}
            </div>
          )}
        </div>
      )}

      {/* ⚡ Video: preload="none" — user play নকৰালৈকে download আৰম্ভ নহ'ব */}
      {post.media_url && post.media_type === 'video' && (
        <video
          src={post.media_url}
          controls
          playsInline
          preload="none"
          style={{ width: '100%', borderRadius: 8, marginTop: 10, background: '#000' }}
        />
      )}
      {post.media_url && post.media_type === 'audio' && (
        <audio src={post.media_url} controls preload="none" style={{ width: '100%', marginTop: 10 }} />
      )}
      {post.media_url && post.media_type === 'image' && (
        <img
          src={post.media_url}
          alt=""
          loading="lazy"
          decoding="async"
          style={{ width: '100%', borderRadius: 8, marginTop: 10 }}
        />
      )}
      {post.media_url && post.media_type === 'document' && (
        <div style={{ marginTop: 10, padding: 10, background: '#f0f8ff', border: '1px solid #b0d4f1', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 24 }}>📄</span>
          <a href={post.media_url} target="_blank" rel="noopener noreferrer" style={{ color: '#0066cc', textDecoration: 'none', fontWeight: 'bold', flex: 1 }}>
            {t('download_document', 'Download Document')}
          </a>
        </div>
      )}

      <div style={{ display: 'flex', gap: 20, marginTop: 12, paddingTop: 12, borderTop: '1px solid #eee' }}>
        <button onClick={toggleLike} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 15, display: 'flex', alignItems: 'center', gap: 4 }}>
          <span>{isLiked ? '❤️' : '🤍'}</span>
          <span
            onClick={(e) => {
              e.stopPropagation()
              if (likesCount > 0) openLikes()
            }}
            style={{
              textDecoration: likesCount > 0 ? 'underline' : 'none',
              cursor: likesCount > 0 ? 'pointer' : 'default',
            }}
          >
            {likesCount}
          </span>
        </button>

        <button onClick={() => setShowComments(!showComments)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 15 }}>
          💬 {comments.length}
        </button>
        <button onClick={sharePost} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 15 }}>
          🔗 {t('share', 'Share')}
        </button>
        <span style={{ fontSize: 15, color: '#666', display: 'flex', alignItems: 'center' }}>
          👁️ {views} {t('views', 'Views')}
        </span>
      </div>

      {showComments && (
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #eee' }}>
          {comments.map(c => (
            <div key={c.id} style={{ marginBottom: 12, fontSize: 14, background: '#f9f9f9', padding: 8, borderRadius: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ flex: 1 }}>
                  <strong
                    onClick={(e) => handleCommentUserClick(e, c.user_id)}
                    style={{
                      cursor: onUserClick ? 'pointer' : 'default',
                      color: onUserClick ? '#0066cc' : 'inherit'
                    }}
                  >@{c.profiles?.username}:</strong>{' '}
                  {editingCommentId === c.id ? (
                    <input
                      type="text"
                      value={editCommentContent}
                      onChange={(e) => setEditCommentContent(e.target.value)}
                      style={{ width: '80%', padding: 4, marginLeft: 4, borderRadius: 4, border: '1px solid #ccc' }}
                    />
                  ) : (
                    c.content
                  )}
                </div>

                {currentUser?.id === c.user_id && (
                  <div style={{ display: 'flex', gap: 5, marginLeft: 10 }}>
                    {editingCommentId === c.id ? (
                      <>
                        <button onClick={() => handleUpdateComment(c.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'green', fontSize: 12 }}>✔️ {t('save', 'Save')}</button>
                        <button onClick={() => setEditingCommentId(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'gray', fontSize: 12 }}>❌</button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => { setEditingCommentId(c.id); setEditCommentContent(c.content); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#0066cc', fontSize: 12 }}>✏️</button>
                        <button onClick={() => handleDeleteComment(c.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'red', fontSize: 12 }}>🗑️</button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}

          <form onSubmit={(e) => { e.preventDefault(); if (!newComment.trim()) return; supabase.from('comments').insert({ post_id: post.id, user_id: currentUser.id, content: newComment.trim() }).then(() => { setNewComment(''); loadInteractions(); }) }} style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <input
              type="text"
              placeholder={t('comment_placeholder', 'Write a comment...')}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              style={{ flex: 1, padding: 8, borderRadius: 4, border: '1px solid #ccc' }}
            />
            <button type="submit" style={{ padding: '8px 16px', cursor: 'pointer' }}>{t('send', 'Send')}</button>
          </form>
        </div>
      )}

      {showLikesModal && (
        <div
          onClick={() => setShowLikesModal(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'white', borderRadius: 12, width: '85%', maxWidth: 360,
              maxHeight: '70vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
            }}
          >
            <div style={{ padding: 14, borderBottom: '1px solid #eee', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>❤️ {likesCount} {t('likes', 'Likes')}</strong>
              <button onClick={() => setShowLikesModal(false)} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', lineHeight: 1 }}>×</button>
            </div>

            <div style={{ overflowY: 'auto', flex: 1 }}>
              {loadingLikes ? (
                <p style={{ padding: 20, textAlign: 'center', color: '#888' }}>{t('loading', 'Loading...')}</p>
              ) : likesList.length === 0 ? (
                <p style={{ padding: 20, textAlign: 'center', color: '#888' }}>{t('no_likes', 'No likes yet')}</p>
              ) : (
                likesList.map(like => (
                  <div
                    key={like.user_id}
                    onClick={() => handleLikeUserClick(like.user_id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '10px 14px', borderBottom: '1px solid #f0f0f0',
                      cursor: onUserClick ? 'pointer' : 'default',
                      WebkitTapHighlightColor: 'transparent'
                    }}
                  >
                    {like.profiles?.avatar_url ? (
                      <img src={like.profiles.avatar_url} alt="Avatar" loading="lazy" decoding="async" style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }} />
                    ) : (
                      <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#4CAF50', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>
                        {(like.profiles?.username || 'U')[0].toUpperCase()}
                      </div>
                    )}
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 'bold', fontSize: 14 }}>
                        {like.profiles?.full_name || like.profiles?.username || t('user', 'User')}
                        {like.user_id === currentUser?.id ? ` (${t('you', 'You')})` : ''}
                      </div>
                      <div style={{ fontSize: 12, color: '#888' }}>@{like.profiles?.username}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// memo — parent re-render হ'লে PostCard re-render নহ'ব
export default memo(PostCard)