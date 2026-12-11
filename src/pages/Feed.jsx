import { useEffect, useState, useRef, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import UploadForm from '../components/UploadForm'
import PostCard from '../components/PostCard'
import AdBanner from '../components/AdBanner'
import { useTranslation } from 'react-i18next'

const POSTS_PER_PAGE = 10;

export default function Feed({ onOpenProfile }) { 
  const { user, signOut } = useAuth()
  const { t } = useTranslation()
  
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(true)
  const [page, setPage] = useState(0)
  
  // Infinite Scroll ৰ বাবে observer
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
      // পুৰণি পোষ্টৰ সৈতে নতুন পোষ্ট মিলাই দিয়া
      setPosts(prev => currentPage === 0 ? data : [...prev, ...data])
    }
    setLoading(false)
  }

  useEffect(() => {
    fetchPosts(0)
  }, [])

  // Infinite Scroll ৰ বাবে লাষ্ট Element টো চোৱা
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

  // নতুন পোষ্ট কৰাৰ পিছত ফীড ৰিফ্ৰেছ কৰিবলৈ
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
          <button onClick={onOpenProfile} style={{ padding: '8px 16px', cursor: 'pointer', background: '#0066cc', color: 'white', border: 'none', borderRadius: 4 }}>
            {t('my_profile')}
          </button>
          <button onClick={signOut} style={{ padding: '8px 16px', cursor: 'pointer' }}>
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
            // লাষ্ট পোষ্টত ref দিয়া হৈছে Infinite Scroll ৰ বাবে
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
      
      {/* লোডিং ইণ্ডিকেটৰ (তললৈ স্ক্ৰল কৰোঁতে) */}
      {loading && posts.length > 0 && <p style={{ textAlign: 'center' }}>{t('loading')}...</p>}
      {!hasMore && posts.length > 0 && <p style={{ textAlign: 'center', color: '#888' }}>End of feed</p>}
    </div>
  )
}