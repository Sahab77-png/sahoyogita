import { useState, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useTranslation } from 'react-i18next'

const zoomStyles = `
  .zoom-modal {
    position: fixed; inset: 0; background: rgba(0,0,0,0.96);
    display: flex; align-items: center; justify-content: center;
    z-index: 2000; touch-action: none; overflow: hidden;
  }
  .zoom-modal img {
    max-width: 100%; max-height: 100%; object-fit: contain;
    user-select: none; -webkit-user-drag: none;
    transition: transform 0.2s ease-out;
  }
  .zoom-btn {
    position: absolute; background: rgba(255,255,255,0.2);
    border: none; color: white; width: 44px; height: 44px;
    border-radius: 50%; cursor: pointer; font-size: 20px;
    display: flex; align-items: center; justify-content: center;
  }
  .zoom-btn:active { background: rgba(255,255,255,0.35); }
  .avatar-clickable {
    cursor: zoom-in;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
    transition: transform 0.15s ease;
  }
  .avatar-clickable:active { transform: scale(0.96); }
`;

export default function Profile({ onClose }) {
  const { user } = useAuth()
  const { t } = useTranslation()

  const [profile, setProfile] = useState(null)
  const [bio, setBio] = useState('')
  const [fullName, setFullName] = useState('')
  const [file, setFile] = useState(null)
  const [filePreview, setFilePreview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [isEnhancing, setIsEnhancing] = useState(false)

  const [zoomUrl, setZoomUrl] = useState(null)
  const [zoomScale, setZoomScale] = useState(1)
  const pinchStartDist = useRef(0)
  const pinchStartScale = useRef(1)
  const longPressTimer = useRef(null)
  const longPressFired = useRef(false)

  useEffect(() => {
    fetchProfile()
  }, [])

  useEffect(() => {
    if (!file) { setFilePreview(null); return }
    const url = URL.createObjectURL(file)
    setFilePreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const fetchProfile = async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()
    if (!error) {
      setProfile(data)
      setBio(data.bio || '')
      setFullName(data.full_name || '')
    }
    setLoading(false)
  }

  const handleAIEnhance = async () => {
    if (!bio.trim()) return;
    setIsEnhancing(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/gemini-enhance`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`
        },
        body: JSON.stringify({
          prompt: `Improve the following user bio for a social media profile. Make it sound professional, engaging, and natural in the same language. Return ONLY the improved bio text, nothing else: "${bio}"`
        })
      });
      const data = await res.json();
      if (data.result) {
        setBio(data.result.trim());
      } else {
        alert(data.error || t('profile_enhance_failed', 'Failed to enhance bio.'));
      }
    } catch (err) {
      console.error(err);
      alert(t('ai_server_error', 'Error connecting to AI server.'));
    }
    setIsEnhancing(false);
  }

  const handleUpdate = async (e) => {
    e.preventDefault()
    setUploading(true)
    let avatarUrl = profile.avatar_url

    if (file) {
      const fileExt = file.name.split('.').pop()
      const fileName = `avatars/${user.id}/${Date.now()}.${fileExt}`

      try {
        const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-r2-upload-url`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`
          },
          body: JSON.stringify({ fileName: fileName, fileType: file.type })
        });

        const { url, error: edgeError } = await res.json();
        if (edgeError) throw new Error(edgeError);

        const uploadRes = await fetch(url, {
          method: 'PUT',
          body: file,
          headers: { 'Content-Type': file.type }
        });

        if (!uploadRes.ok) throw new Error('R2 Upload failed');

        avatarUrl = `${import.meta.env.VITE_R2_PUBLIC_URL}/${fileName}`;

      } catch (err) {
        console.error(err);
        alert(t('upload_failed', 'Upload failed: ') + err.message)
        setUploading(false)
        return
      }
    }

    const { error } = await supabase
      .from('profiles')
      .update({ bio: bio, full_name: fullName, avatar_url: avatarUrl })
      .eq('id', user.id)

    if (error) alert(t('update_failed', 'Update failed: ') + error.message)
    else {
      alert(t('profile_updated', 'Profile updated'))
      setProfile({ ...profile, bio, full_name: fullName, avatar_url: avatarUrl })
      setFile(null)
    }
    setUploading(false)
  }

  const openZoom = (url) => {
    if (!url) return
    setZoomUrl(url)
    setZoomScale(1)
  }

  const closeZoom = () => {
    setZoomUrl(null)
    setZoomScale(1)
    pinchStartDist.current = 0
  }

  const cancelLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current)
      longPressTimer.current = null
    }
  }

  const handleAvatarTouchStart = (url) => {
    if (!url) return
    longPressFired.current = false
    cancelLongPress()
    longPressTimer.current = setTimeout(() => {
      longPressFired.current = true
      if (navigator.vibrate) navigator.vibrate(40)
      openZoom(url)
    }, 500)
  }

  const handleAvatarTouchEnd = () => cancelLongPress()

  const handleAvatarClick = (url) => {
    if (longPressFired.current) return
    openZoom(url)
  }

  const handleAvatarContext = (e, url) => {
    e.preventDefault()
    cancelLongPress()
    openZoom(url)
  }

  const downloadZoomedImage = async () => {
    if (!zoomUrl) return
    try {
      const res = await fetch(zoomUrl)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const ext = zoomUrl.split('?')[0].split('.').pop() || 'jpg'
      a.download = `avatar_${Date.now()}.${ext}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      window.open(zoomUrl, '_blank')
    }
  }

  if (loading) return <div style={{ padding: 20 }}>{t('loading', 'Loading...')}</div>

  const displayAvatar = filePreview || profile?.avatar_url

  return (
    <>
      <style>{zoomStyles}</style>
      <div style={{ maxWidth: 400, margin: '50px auto', padding: 20, background: 'white', borderRadius: 8, border: '1px solid #ddd' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>{t('my_profile', 'My Profile')}</h2>
          <button onClick={onClose} style={{ padding: '5px 10px', cursor: 'pointer' }}>X</button>
        </div>

        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          {displayAvatar ? (
            <img
              src={displayAvatar}
              alt="Avatar"
              className="avatar-clickable"
              onClick={() => handleAvatarClick(displayAvatar)}
              onTouchStart={() => handleAvatarTouchStart(displayAvatar)}
              onTouchEnd={handleAvatarTouchEnd}
              onTouchMove={handleAvatarTouchEnd}
              onContextMenu={(e) => handleAvatarContext(e, displayAvatar)}
              style={{
                width: 100, height: 100, borderRadius: '50%',
                objectFit: 'cover', marginBottom: 10,
                pointerEvents: 'auto'
              }}
            />
          ) : (
            <div style={{
              width: 100, height: 100, borderRadius: '50%', background: '#4CAF50',
              color: 'white', display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontSize: 40, margin: '0 auto 10px'
            }}>
              {(profile?.username || 'U')[0].toUpperCase()}
            </div>
          )}

          {displayAvatar && (
            <div style={{ fontSize: 11, color: '#888', marginBottom: 8 }}>
              {filePreview
                ? t('profile_new_avatar_zoom_hint', '🔍 New avatar — tap to zoom before saving')
                : t('profile_tap_to_zoom', '🔍 Tap to zoom')}
            </div>
          )}

          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files[0])}
            style={{ fontSize: 14 }}
          />
        </div>

        <form onSubmit={handleUpdate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 14, color: '#555' }}>{t('full_name', 'Full Name')}:</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              style={{ width: '100%', padding: 10, fontSize: 16, borderRadius: 4, border: '1px solid #ccc', marginTop: 5 }}
            />
          </div>
          <div>
            <label style={{ fontSize: 14, color: '#555' }}>{t('bio', 'Bio')}:</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={t('bio_placeholder', 'Write something about yourself...')}
              rows={3}
              style={{ width: '100%', padding: 10, fontSize: 16, borderRadius: 4, border: '1px solid #ccc', marginTop: 5 }}
            />

            <button
              type="button"
              onClick={handleAIEnhance}
              disabled={isEnhancing || uploading || !bio.trim()}
              style={{
                marginTop: 8,
                padding: '6px 12px',
                background: '#9C27B0',
                color: 'white',
                border: 'none',
                borderRadius: 4,
                cursor: (!bio.trim() || isEnhancing || uploading) ? 'not-allowed' : 'pointer',
                fontSize: 12,
                opacity: (!bio.trim() || isEnhancing || uploading) ? 0.6 : 1
              }}
            >
              {isEnhancing ? t('enhancing', 'Enhancing...') : t('ai_enhance_bio', '✨ AI Enhance Bio')}
            </button>
          </div>
          <button type="submit" disabled={uploading || isEnhancing} style={{ padding: 12, background: '#4CAF50', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', marginTop: 10 }}>
            {uploading ? t('saving', 'Saving...') : t('save_profile', 'Save Profile')}
          </button>
        </form>
      </div>

      {zoomUrl && (
        <div
          className="zoom-modal"
          onClick={closeZoom}
          onTouchStart={(e) => {
            if (e.touches.length === 2) {
              const dx = e.touches[0].clientX - e.touches[1].clientX
              const dy = e.touches[0].clientY - e.touches[1].clientY
              pinchStartDist.current = Math.sqrt(dx * dx + dy * dy)
              pinchStartScale.current = zoomScale
            }
          }}
          onTouchMove={(e) => {
            if (e.touches.length === 2 && pinchStartDist.current > 0) {
              const dx = e.touches[0].clientX - e.touches[1].clientX
              const dy = e.touches[0].clientY - e.touches[1].clientY
              const dist = Math.sqrt(dx * dx + dy * dy)
              const scale = (dist / pinchStartDist.current) * pinchStartScale.current
              setZoomScale(Math.max(1, Math.min(5, scale)))
            }
          }}
          onTouchEnd={() => { pinchStartDist.current = 0 }}
        >
          <img
            src={zoomUrl}
            alt={t('zoomed_avatar', 'Zoomed Avatar')}
            draggable={false}
            style={{
              transform: `scale(${zoomScale})`,
              transition: pinchStartDist.current > 0 ? 'none' : 'transform 0.2s ease-out'
            }}
            onClick={(e) => {
              e.stopPropagation()
              setZoomScale(prev => prev === 1 ? 2.5 : 1)
            }}
            onDoubleClick={(e) => {
              e.stopPropagation()
              setZoomScale(prev => prev === 1 ? 2.5 : 1)
            }}
          />

          <button
            className="zoom-btn"
            style={{ top: 20, right: 20 }}
            onClick={(e) => { e.stopPropagation(); closeZoom() }}
            aria-label={t('close', 'Close')}
          >✕</button>

          <button
            className="zoom-btn"
            style={{ top: 20, left: 20, fontSize: 18 }}
            onClick={(e) => { e.stopPropagation(); downloadZoomedImage() }}
            aria-label={t('download', 'Download')}
          >⬇️</button>

          <div style={{
            position: 'absolute', bottom: 30, left: 0, right: 0,
            display: 'flex', justifyContent: 'center', gap: 10
          }}>
            <button
              className="zoom-btn"
              onClick={(e) => { e.stopPropagation(); setZoomScale(prev => Math.max(1, prev - 0.5)) }}
              aria-label={t('zoom_out', 'Zoom out')}
            >−</button>
            <button
              className="zoom-btn"
              onClick={(e) => { e.stopPropagation(); setZoomScale(prev => Math.min(5, prev + 0.5)) }}
              aria-label={t('zoom_in', 'Zoom in')}
            >+</button>
          </div>
        </div>
      )}
    </>
  )
}