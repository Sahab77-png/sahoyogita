import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useTranslation } from 'react-i18next'

export default function PostCard({ post, onUpdate, currentUser }) {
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

  useEffect(() => { loadInteractions() }, [post.id])

  const toggleLike = async () => {
    if (isLiked) {
      await supabase.from('likes').delete().eq('post_id', post.id).eq('user_id', currentUser.id)
    } else {
      await supabase.from('likes').insert({ post_id: post.id, user_id: currentUser.id })
    }
    loadInteractions()
  }

  const handleUpdateComment = async (commentId) => {
    if (!editCommentContent.trim()) return
    await supabase.from('comments').update({ content: editCommentContent }).eq('id', commentId)
    setEditingCommentId(null)
    setEditCommentContent('')
    loadInteractions()
  }

  const handleDeleteComment = async (commentId) => {
    if (window.confirm(t('confirm_delete_comment') || "Are you sure you want to delete this comment?")) {
      await supabase.from('comments').delete().eq('id', commentId)
      loadInteractions()
    }
  }

  const handleDelete = async () => {
    if (window.confirm(t('confirm_delete'))) {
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
      alert(t('copy_success'))
    }
  }

  const handleAIEnhance = () => {
    alert("✨ AI Enhance feature will be integrated soon using Gemini API!");
  }

  const handleFactCheck = () => {
    setFactCheckMessage(t('fact_check_disclaimer') || "Disclaimer: AI fact-checking may not be 100% accurate. For state-level volunteer fact-check networks, please contact sahabuddinsheikh877@gmail.com.");
  }

  return (
    <div style={{ background: 'white', border: '1px solid #ddd', borderRadius: 8, padding: 16, marginBottom: 16 }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10 }}>
          {post.profiles?.avatar_url ? (
            <img src={post.profiles.avatar_url} alt="Avatar" style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover' }} />
          ) : (
            <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#4CAF50', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>
              {(post.profiles?.username || 'U')[0].toUpperCase()}
            </div>
          )}
          <div>
            <strong>{post.profiles?.full_name || post.profiles?.username || 'User'}</strong>
            <div style={{ fontSize: 12, color: '#666' }}>
              @{post.profiles?.username} • {' '}
              {new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(post.created_at))}
            </div>
          </div>
        </div>

        {currentUser?.id === post.user_id && (
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={() => setIsEditing(!isEditing)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#0066cc' }}>
              ✏️ {t('edit')}
            </button>
            <button onClick={handleDelete} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'red' }}>
              🗑️ {t('delete')}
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
            <button onClick={handleSaveEdit} style={{ padding: '5px 15px', background: '#4CAF50', color: 'white', border: 'none', borderRadius: 4 }}>{t('save')}</button>
            <button onClick={() => setIsEditing(false)} style={{ padding: '5px 15px', background: '#ccc', color: 'black', border: 'none', borderRadius: 4 }}>{t('cancel')}</button>
            <button onClick={handleAIEnhance} style={{ padding: '5px 15px', background: '#9C27B0', color: 'white', border: 'none', borderRadius: 4 }}>{t('ai_enhance')}</button>
          </div>
        </div>
      ) : (
        <div>
          {post.content && <p style={{ whiteSpace: 'pre-wrap', marginBottom: 8 }}>{post.content}</p>}
          <button onClick={handleFactCheck} style={{ background: 'none', border: '1px solid #0066cc', color: '#0066cc', padding: '4px 8px', borderRadius: 4, fontSize: 12, cursor: 'pointer', marginBottom: 8 }}>
            {t('fact_check')}
          </button>
          {factCheckMessage && (
            <div style={{ background: '#fff3cd', color: '#856404', padding: 10, borderRadius: 4, fontSize: 12, marginBottom: 10 }}>
              {factCheckMessage}
            </div>
          )}
        </div>
      )}

      {post.media_url && post.media_type === 'video' && (
        <video src={post.media_url} controls playsInline crossOrigin="anonymous" preload="metadata" style={{ width: '100%', borderRadius: 8, marginTop: 10 }} />
      )}
      {post.media_url && post.media_type === 'audio' && (
        <audio src={post.media_url} controls style={{ width: '100%', marginTop: 10 }} />
      )}
      {post.media_url && post.media_type === 'image' && (
        <img src={post.media_url} alt="" loading="lazy" style={{ width: '100%', borderRadius: 8, marginTop: 10 }} />
      )}

      {/* ডকুমেন্ট ডাউনলোড লিংক */}
      {post.media_url && post.media_type === 'document' && (
        <div style={{ marginTop: 10, padding: 10, background: '#f0f8ff', border: '1px solid #b0d4f1', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 24 }}>📄</span>
          <a 
            href={post.media_url} 
            target="_blank" 
            rel="noopener noreferrer"
            style={{ color: '#0066cc', textDecoration: 'none', fontWeight: 'bold', flex: 1 }}
          >
            {t('download_document')}
          </a>
        </div>
      )}

      <div style={{ display: 'flex', gap: 20, marginTop: 12, paddingTop: 12, borderTop: '1px solid #eee' }}>
        <button onClick={toggleLike} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 15 }}>
          {isLiked ? '❤️' : '🤍'} {likesCount}
        </button>
        <button onClick={() => setShowComments(!showComments)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 15 }}>
          💬 {comments.length}
        </button>
        <button onClick={sharePost} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 15 }}>
          🔗 {t('share')}
        </button>
        <span style={{ fontSize: 15, color: '#666', display: 'flex', alignItems: 'center' }}>
          👁️ {views} {t('views')}
        </span>
      </div>

      {showComments && (
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #eee' }}>
          {comments.map(c => (
            <div key={c.id} style={{ marginBottom: 12, fontSize: 14, background: '#f9f9f9', padding: 8, borderRadius: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ flex: 1 }}>
                  <strong>@{c.profiles?.username}:</strong>{' '}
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
                        <button onClick={() => handleUpdateComment(c.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'green', fontSize: 12 }}>✔️ {t('save')}</button>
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
              placeholder={t('comment_placeholder')}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              style={{ flex: 1, padding: 8, borderRadius: 4, border: '1px solid #ccc' }}
            />
            <button type="submit" style={{ padding: '8px 16px', cursor: 'pointer' }}>{t('send')}</button>
          </form>
        </div>
      )}
    </div>
  )
}