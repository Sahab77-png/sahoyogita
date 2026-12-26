import { useEffect, useState, useRef, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import UploadForm from '../components/UploadForm'
import PostCard from '../components/PostCard'
import AdBanner from '../components/AdBanner'
import UserDetailsModal from '../components/UserDetailsModal'
import StatusBar from '../components/StatusBar'
import { useTranslation } from 'react-i18next'

const POSTS_PER_PAGE = 10;

export default function Feed({ onOpenProfile, onOpenChat, onOpenFriends }) {
  const { user, signOut } = useAuth()
  const { t } = useTranslation()

  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(true)
  const [page, setPage] = useState(0)
  const [unreadTotal, setUnreadTotal] = useState(0)
  const [pendingRequests, setPendingRequests] = useState(0)

  const [detailsUserId, setDetailsUserId] = useState(null)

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

  const fetchUnreadTotal = async () => {
    const { count } = await supabase
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('is_read', false)
      .neq('sender_id', user.id)
    setUnreadTotal(count || 0)
  }

  const fetchPendingRequests = async () => {
    const { count } = await supabase
      .from('friendships')
      .select('id', { count: 'exact', head: true })
      .eq('addressee_id', user.id)
      .eq('status', 'pending')
    setPendingRequests(count || 0)
  }

  useEffect(() => {
    fetchPosts(0)
    fetchUnreadTotal()
    fetchPendingRequests()

    const interval = setInterval(() => {
      fetchUnreadTotal()
      fetchPendingRequests()
    }, 8000)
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

  const handleUserClick = (userId) => {
    if (!userId) return
    setDetailsUserId(userId)
  }

  return (
    <div style={{ maxWidth: 600, margin: '0 auto', padding: 16 }}>

      {/* === HEADER === */}
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ margin: '0 0 12px 0' }}>Sahoyogita</h1>

        <div style={{
          display: 'flex',
          gap: 8,
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'flex-start'
        }}>

          <button
            onClick={() => onOpenFriends?.()}
            style={{
              padding: '8px 12px', cursor: 'pointer',
              background: '#4CAF50', color: 'white',
              border: 'none', borderRadius: 4,
              display: 'flex', alignItems: 'center', gap: 6,
              fontSize: 14
            }}
          >
            👥 {t('friends', 'Friends')}
            {pendingRequests > 0 && (
              <span style={{
                background: '#FF9800', color: 'white',
                borderRadius: 10, padding: '2px 6px',
                fontSize: 11, fontWeight: 'bold',
                minWidth: 18, textAlign: 'center'
              }}>
                {pendingRequests}
              </span>
            )}
          </button>

          <button
            onClick={onOpenChat}
            style={{
              padding: '8px 12px', cursor: 'pointer',
              background: '#1976D2', color: 'white',
              border: 'none', borderRadius: 4,
              display: 'flex', alignItems: 'center', gap: 6,
              fontSize: 14
            }}
          >
            💬 {t('chat', 'Chats')}
            {unreadTotal > 0 && (
              <span style={{
                background: '#E53935', color: 'white',
                borderRadius: 10, padding: '2px 6px',
                fontSize: 11, fontWeight: 'bold',
                minWidth: 18, textAlign: 'center'
              }}>
                {unreadTotal}
              </span>
            )}
          </button>

          <button
            onClick={onOpenProfile}
            style={{
              padding: '8px 12px', cursor: 'pointer',
              background: '#0066cc', color: 'white',
              border: 'none', borderRadius: 4,
              fontSize: 14
            }}
          >
            {t('my_profile', 'My Profile')}
          </button>

          <button
            onClick={signOut}
            style={{
              padding: '8px 12px', cursor: 'pointer',
              background: '#f0f0f0', border: '1px solid #ccc',
              borderRadius: 4, fontSize: 14
            }}
          >
            {t('logout', 'Logout')}
          </button>

        </div>
      </div>
      {/* === HEADER শেষ === */}

      <UploadForm onPosted={handleNewPost} />

      {/* নতুন: Status feature */}
      <StatusBar />

      {posts.length === 0 && loading ? (
        <p>{t('loading', 'Loading...')}</p>
      ) : posts.length === 0 ? (
        <p>{t('no_posts', 'No posts yet')}</p>
      ) : (
        posts.map((post, index) => {
          const card = (
            <PostCard
              post={post}
              onUpdate={handleNewPost}
              currentUser={user}
              onUserClick={handleUserClick}
            />
          )
          const banner = (index + 1) % 5 === 0 ? <AdBanner adSlot="6957373042" /> : null

          if (posts.length === index + 1) {
            return (
              <div key={post.id} ref={lastPostElementRef}>
                {card}
                {banner}
              </div>
            )
          }
          return (
            <div key={post.id}>
              {card}
              {banner}
            </div>
          )
        })
      )}

      {loading && posts.length > 0 && (
        <p style={{ textAlign: 'center' }}>{t('loading', 'Loading...')}...</p>
      )}
      {!hasMore && posts.length > 0 && (
        <p style={{ textAlign: 'center', color: '#888' }}>
          {t('end_of_feed', 'End of feed')}
        </p>
      )}

      {detailsUserId && (
        <UserDetailsModal
          userId={detailsUserId}
          currentUserId={user.id}
          onClose={() => setDetailsUserId(null)}
          onOpenChat={onOpenChat}
          onOpenFriends={onOpenFriends}
        />
      )}
    </div>
  )
}