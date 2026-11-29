import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import UploadForm from '../components/UploadForm'
import PostCard from '../components/PostCard'
import AdBanner from '../components/AdBanner' // নতুন: AdBanner ইমপৰ্ট কৰক
import { useTranslation } from 'react-i18next'

export default function Feed({ onOpenProfile }) { 
  const { user, signOut } = useAuth()
  const { t } = useTranslation()
  
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchPosts = async () => {
    const { data, error } = await supabase
      .from('posts')
      .select('*, profiles(username, full_name, avatar_url)')
      .order('created_at', { ascending: false })
    if (!error) setPosts(data)
    setLoading(false)
  }

  useEffect(() => { fetchPosts() }, [])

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

      {/* নতুন পোষ্ট কৰাৰ ফৰ্ম */}
      <UploadForm onPosted={fetchPosts} />

      {/* ফীড লিষ্ট */}
      {loading ? (
        <p>{t('loading')}</p>
      ) : posts.length === 0 ? (
        <p>{t('no_posts')}</p>
      ) : (
        posts.map((post, index) => (
          <div key={post.id}>
            {/* পোষ্ট কাৰ্ড */}
            <PostCard post={post} onUpdate={fetchPosts} currentUser={user} />
            
            {/* নতুন: প্ৰতি ৩ টা পোষ্টৰ পিছত এড দেখুৱাওক */}
            {(index + 1) % 3 === 0 && (
              <AdBanner adSlot="6957373042" /> // ⚠️ ইয়াত আপোনাৰ AdSense ৰ Ad Slot ID টো দিয়ক
            )}
          </div>
        ))
      )}
    </div>
  )
}
