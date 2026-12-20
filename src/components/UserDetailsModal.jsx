import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { getFriendshipStatus } from '../lib/friendshipPolicy'

const overlayStyle = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  zIndex: 1500, padding: 16
}

const cardStyle = {
  background: '#fff', width: '100%', maxWidth: 380,
  borderRadius: 16, overflow: 'hidden',
  boxShadow: '0 10px 40px rgba(0,0,0,0.25)',
  animation: 'udmSlideUp 0.2s ease-out'
}

export default function UserDetailsModal({ userId, onClose, onOpenChat, onOpenFriends, currentUserId }) {
  const [profile, setProfile] = useState(null)
  const [stats, setStats] = useState({ posts: 0 })
  const [loading, setLoading] = useState(true)
  const [zoomedAvatar, setZoomedAvatar] = useState(false)
  const [friendship, setFriendship] = useState('none')

  useEffect(() => {
    if (!userId) return
    let cancelled = false

    const load = async () => {
      setLoading(true)

      const { data: prof, error: profError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle()

      if (profError) {
        console.error("UserDetailsModal profile load error:", profError)
      }

      const { count: postCount } = await supabase
        .from('posts')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)

      let fs = 'none'
      if (currentUserId && currentUserId !== userId) {
        fs = await getFriendshipStatus(supabase, currentUserId, userId)
      }

      if (!cancelled) {
        setProfile(prof || null)
        setStats({ posts: postCount || 0 })
        setFriendship(fs)
        setLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [userId, currentUserId])

  const isMe = userId === currentUserId

  const handleChat = () => {
    if (!profile) return
    onClose?.()
    onOpenChat?.({
      id: profile.id,
      username: profile.username,
      full_name: profile.full_name,
      avatar_url: profile.avatar_url
    })
  }

  const handleAddFriend = () => {
    if (!profile) return
    onClose?.()
    onOpenFriends?.({ user: profile })
  }

  const handleOpenRequests = () => {
    onClose?.()
    onOpenFriends?.()
  }

  return (
    <div style={overlayStyle} onClick={onClose}>
      <style>{`
        @keyframes udmSlideUp {
          from { transform: translateY(30px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
      `}</style>

      <div style={cardStyle} onClick={e => e.stopPropagation()}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#666' }}>
            Loading...
          </div>
        ) : !profile ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#666' }}>
            User not found
            <div style={{ marginTop: 12 }}>
              <button onClick={onClose} style={{ padding: '8px 16px', cursor: 'pointer' }}>Close</button>
            </div>
          </div>
        ) : (
          <>
            <div style={{
              height: 90,
              background: 'linear-gradient(135deg, #0D47A1, #1976D2)'
            }} />

            <div style={{ position: 'relative', padding: '0 20px' }}>
              <button
                onClick={onClose}
                aria-label="Close"
                style={{
                  position: 'absolute', top: -70, right: 12,
                  background: 'rgba(0,0,0,0.35)', color: 'white',
                  border: 'none', width: 34, height: 34, borderRadius: '50%',
                  fontSize: 18, cursor: 'pointer', display: 'flex',
                  alignItems: 'center', justifyContent: 'center'
                }}
              >✕</button>

              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.username}
                  onClick={() => setZoomedAvatar(true)}
                  style={{
                    width: 90, height: 90, borderRadius: '50%',
                    objectFit: 'cover', border: '4px solid white',
                    marginTop: -45, boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                    background: '#fff', cursor: 'zoom-in'
                  }}
                />
              ) : (
                <div style={{
                  width: 90, height: 90, borderRadius: '50%',
                  background: '#4CAF50', color: 'white',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 36, fontWeight: 'bold',
                  border: '4px solid white', marginTop: -45,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
                }}>
                  {(profile.username?.[0] || profile.full_name?.[0] || 'U').toUpperCase()}
                </div>
              )}

              <div style={{ marginTop: 12 }}>
                <div style={{ fontSize: 20, fontWeight: 'bold', color: '#111' }}>
                  {profile.full_name || profile.username || 'User'}
                </div>
                {profile.username && (
                  <div style={{ fontSize: 14, color: '#666', marginTop: 2 }}>
                    @{profile.username}
                  </div>
                )}
              </div>

              {profile.bio && (
                <div style={{
                  marginTop: 10, fontSize: 14, color: '#333',
                  lineHeight: 1.4, whiteSpace: 'pre-wrap'
                }}>
                  {profile.bio}
                </div>
              )}

              <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {profile.location && (
                  <div style={{ fontSize: 13, color: '#555' }}>📍 {profile.location}</div>
                )}
                {profile.website && (
                  <div style={{ fontSize: 13, color: '#1976D2', wordBreak: 'break-all' }}>
                    🔗 {profile.website}
                  </div>
                )}
                {profile.phone && (
                  <div style={{ fontSize: 13, color: '#555' }}>📞 {profile.phone}</div>
                )}
                {profile.created_at && (
                  <div style={{ fontSize: 13, color: '#888' }}>
                    📅 Joined {new Date(profile.created_at).toLocaleDateString()}
                  </div>
                )}
              </div>

              <div style={{
                marginTop: 16, display: 'flex', gap: 20,
                padding: '12px 0', borderTop: '1px solid #eee',
                borderBottom: '1px solid #eee'
              }}>
                <div style={{ flex: 1, textAlign: 'center' }}>
                  <div style={{ fontSize: 18, fontWeight: 'bold', color: '#111' }}>{stats.posts}</div>
                  <div style={{ fontSize: 12, color: '#888' }}>Posts</div>
                </div>
              </div>

              <div style={{
                padding: '16px 0 20px', display: 'flex',
                flexDirection: 'column', gap: 10
              }}>
                {!isMe && (
                  <>
                    {friendship === 'friend' && (
                      <button
                        onClick={handleChat}
                        style={{
                          padding: '12px', background: '#0D47A1', color: 'white',
                          border: 'none', borderRadius: 8, fontSize: 15,
                          fontWeight: 'bold', cursor: 'pointer'
                        }}
                      >
                        💬 Send Message
                      </button>
                    )}

                    {friendship === 'none' && (
                      <button
                        onClick={handleAddFriend}
                        style={{
                          padding: '12px', background: '#4CAF50', color: 'white',
                          border: 'none', borderRadius: 8, fontSize: 15,
                          fontWeight: 'bold', cursor: 'pointer'
                        }}
                      >
                        ➕ Add Friend
                      </button>
                    )}

                    {friendship === 'outgoing' && (
                      <div style={{
                        padding: '12px', background: '#f0f0f0', color: '#555',
                        borderRadius: 8, fontSize: 14, textAlign: 'center'
                      }}>
                        ⏳ Friend request sent — waiting for response
                      </div>
                    )}

                    {friendship === 'incoming' && (
                      <button
                        onClick={handleOpenRequests}
                        style={{
                          padding: '12px', background: '#FF9800', color: 'white',
                          border: 'none', borderRadius: 8, fontSize: 15,
                          fontWeight: 'bold', cursor: 'pointer'
                        }}
                      >
                        📩 View Friend Request
                      </button>
                    )}
                  </>
                )}

                <button
                  onClick={onClose}
                  style={{
                    padding: '12px', background: '#f0f0f0', color: '#333',
                    border: '1px solid #ddd', borderRadius: 8, fontSize: 15,
                    cursor: 'pointer'
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {zoomedAvatar && profile?.avatar_url && (
        <div
          onClick={(e) => { e.stopPropagation(); setZoomedAvatar(false) }}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.95)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 1700, cursor: 'zoom-out'
          }}
        >
          <img
            src={profile.avatar_url}
            alt="Zoomed avatar"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '90%', maxHeight: '90%', objectFit: 'contain', borderRadius: '50%' }}
          />
          <button
            onClick={(e) => { e.stopPropagation(); setZoomedAvatar(false) }}
            style={{
              position: 'absolute', top: 20, right: 20,
              background: 'rgba(255,255,255,0.2)', border: 'none',
              color: 'white', fontSize: 22, width: 44, height: 44,
              borderRadius: '50%', cursor: 'pointer'
            }}
          >✕</button>
        </div>
      )}
    </div>
  )
}