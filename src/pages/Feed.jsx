import { useEffect, useState, useRef, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import UploadForm from '../components/UploadForm'
import PostCard from '../components/PostCard'
import AdBanner from '../components/AdBanner'
import { useTranslation } from 'react-i18next'

const POSTS_PER_PAGE = 10;

export default function Feed({ onOpenProfile, onOpenChat }) { 
  const { user, signOut } = useAuth()
  const { t } = useTranslation()
  
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(true)
  const [page, setPage] = useState(0)
  const [unreadTotal, setUnreadTotal] = useState(0) // নতুন
  
  const observer = useRef()

  const fetchPosts = async (currentPage) => {
    setLoading(true)
    const from = currentPage * POSTS_PER_PAGE;
    const to = from + POSTS_PER_PAGE - 1;

    const { data, error } = await supabase
      .from('posts')
      .select('*, profiles(username, full_name, avatar_url)')
      .order('created_at', { ascending: false })
      .range(from, to)

    if (!error) {
      if (data.length < POSTS_PER_PAGE) setHasMore(false);
      setPosts(prev => currentPage === 0 ? data : [...prev, ...data])
    }
    setLoading(false)
  }

  // নতুন: মুঠ unread count লোৱা
  const fetchUnreadTotal = async () => {
    const { count } = await supabase
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('is_read', false)
      .neq('sender_id', user.id)
    setUnreadTotal(count || 0)
  }

  useEffect(() => {
    fetchPosts(0)
    fetchUnreadTotal()
    
    // Polling (প্ৰতি ৮ ছেকেণ্ডত)
    const interval = setInterval(fetchUnreadTotal, 8000)
    return () => clearInterval(interval)
  }, [])

  const lastPostElementRef = useCallback(node => {
    if (loading) return
    if (observer.current) observer.current.disconnect()
    observer.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMore) {
        setPage(prevPage => prevPage + 1)
      }
    })
    if (node) observer.current.observe(node)
  }, [loading, hasMore])

  useEffect(() => {
    if (page > 0) fetchPosts(page)
  }, [page])

  const handleNewPost = () => {
    setPage(0);
    setHasMore(true);
    fetchPosts(0);
  }

  return (
    <div style={{ maxWidth: 600, margin: '0 auto', padding: 16 }}>
      
      {/* হেডাৰ অংশ */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h1>Sahoyogita</h1>
        <div style={{ display: 'flex', gap: 10 }}>
          
          {/* নতুন: unread badge সহ Chats বুটাম */}
          <button 
            onClick={onOpenChat} 
            style={{ 
              padding: '8px 16px', cursor: 'pointer', 
              background: '#1976D2', color: 'white', 
              border: 'none', borderRadius: 4,
              display: 'flex', alignItems: 'center', gap: 6
            }}
          >
            💬 {t('chat', 'Chats')}
            {unreadTotal > 0 && (
              <span style={{ 
                background: '#E53935', color: 'white', 
                borderRadius: 10, padding: '2px 7px', 
                fontSize: 12, fontWeight: 'bold',
                minWidth: 18, textAlign: 'center'
              }}>
                {unreadTotal}
              </span>
            )}
          </button>

          <button onClick={onOpenProfile} style={{ padding: '8px 16px', cursor: 'pointer', background: '#0066cc', color: 'white', border: 'none', borderRadius: 4 }}>
            {t('my_profile')}
          </button>
          
          <button onClick={signOut} style={{ padding: '8px 16px', cursor: 'pointer', background: '#f0f0f0', border: '1px solid #ccc', borderRadius: 4 }}>
            {t('logout')}
          </button>
        </div>
      </div>

      <UploadForm onPosted={handleNewPost} />

      {posts.length === 0 && loading ? (
        <p>{t('loading')}</p>
      ) : posts.length === 0 ? (
        <p>{t('no_posts')}</p>
      ) : (
        posts.map((post, index) => {
          if (posts.length === index + 1) {
            return (
              <div key={post.id} ref={lastPostElementRef}>
                <PostCard post={post} onUpdate={handleNewPost} currentUser={user} />
                {(index + 1) % 3 === 0 && <AdBanner adSlot="6957373042" />}
              </div>
            )
          } else {
            return (
              <div key={post.id}>
                <PostCard post={post} onUpdate={handleNewPost} currentUser={user} />
                {(index + 1) % 3 === 0 && <AdBanner adSlot="6957373042" />}
              </div>
            )
          }
        })
      )}
      
      {loading && posts.length > 0 && <p style={{ textAlign: 'center' }}>{t('loading')}...</p>}
      {!hasMore && posts.length > 0 && <p style={{ textAlign: 'center', color: '#888' }}>End of feed</p>}
    </div>
  )
}