import { useEffect, useState, useRef } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useTranslation } from 'react-i18next'

const MAX_VIDEO_SECONDS = 10
const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const MAX_VIDEO_SIZE = 15 * 1024 * 1024
const MAX_CAPTION = 80

export default function StatusBar() {
  const { user } = useAuth()
  const { t } = useTranslation()

  const [myStatus, setMyStatus] = useState(null)
  const [friendStatuses, setFriendStatuses] = useState([])
  const [loading, setLoading] = useState(true)

  const [showModal, setShowModal] = useState(false)
  const [file, setFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [mediaType, setMediaType] = useState(null)
  const [duration, setDuration] = useState(null)
  const [caption, setCaption] = useState('')
  const [pledge, setPledge] = useState(false)
  const [posting, setPosting] = useState(false)

  const [viewStatus, setViewStatus] = useState(null)

  const videoRef = useRef(null)

  const fetchStatuses = async () => {
    setLoading(true)

    const { data: mine } = await supabase
      .from('statuses')
      .select('*')
      .eq('user_id', user.id)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
    setMyStatus(mine?.[0] || null)

    const { data: fData } = await supabase
      .from('friendships')
      .select('requester_id, addressee_id')
      .eq('status', 'accepted')
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)

    if (fData && fData.length > 0) {
      const friendIds = fData.map(f => f.requester_id === user.id ? f.addressee_id : f.requester_id)
      const { data: statuses } = await supabase
        .from('statuses')
        .select('*, profiles(username, full_name, avatar_url)')
        .in('user_id', friendIds)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
      setFriendStatuses(statuses || [])
    } else {
      setFriendStatuses([])
    }
    setLoading(false)
  }

  useEffect(() => {
    fetchStatuses()

    const onFocus = () => fetchStatuses()
    window.addEventListener('focus', onFocus)

    const interval = setInterval(() => {
      if (!document.hidden) fetchStatuses()
    }, 300000) // 6 → 5 মিনিট

    return () => {
      window.removeEventListener('focus', onFocus)
      clearInterval(interval)
    }
  }, [])

  const onPickFile = (e) => {
    const f = e.target.files?.[0]
    if (!f) return

    const isImage = f.type.startsWith('image/')
    const isVideo = f.type.startsWith('video/')

    if (!isImage && !isVideo) {
      alert(t('status_only_media', 'Only photo or video allowed'))
      e.target.value = null
      return
    }
    if (isImage && f.size > MAX_IMAGE_SIZE) {
      alert(t('status_image_too_big', 'Photo must be under 5 MB'))
      e.target.value = null
      return
    }
    if (isVideo && f.size > MAX_VIDEO_SIZE) {
      alert(t('status_video_too_big', 'Video must be under 15 MB'))
      e.target.value = null
      return
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl)
    const url = URL.createObjectURL(f)
    setFile(f)
    setPreviewUrl(url)
    setMediaType(isImage ? 'image' : 'video')
    setDuration(null)
  }

  const onVideoLoaded = (e) => {
    const d = e.target.duration
    setDuration(d)
    if (d > MAX_VIDEO_SECONDS + 0.5) {
      alert(t('status_video_too_long', `Video must be ${MAX_VIDEO_SECONDS} seconds or less`))
      setFile(null)
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
      setMediaType(null)
    }
  }

  const uploadMedia = async (f, type) => {
    const ext = (f.name.split('.').pop() || '').toLowerCase() || (type === 'image' ? 'jpg' : 'mp4')
    const fileName = `${user.id}/status_${Date.now()}.${ext}`

    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-r2-upload-url`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`
      },
      body: JSON.stringify({ fileName, fileType: f.type || 'application/octet-stream' })
    })
    const { url, error } = await res.json()
    if (error) throw new Error(error)

    const uploadRes = await fetch(url, {
      method: 'PUT',
      body: f,
      headers: { 'Content-Type': f.type || 'application/octet-stream' }
    })
    if (!uploadRes.ok) throw new Error('Upload failed')

    return `${import.meta.env.VITE_R2_PUBLIC_URL}/${fileName}`
  }

  const postStatus = async () => {
    if (!file || !pledge) return
    setPosting(true)

    try {
      const mediaUrl = await uploadMedia(file, mediaType)

      if (myStatus) {
        await supabase.from('statuses').delete().eq('id', myStatus.id)
      }

      const { error } = await supabase.from('statuses').insert({
        user_id: user.id,
        media_url: mediaUrl,
        media_type: mediaType,
        caption: caption.trim() || null,
        duration_seconds: duration ? Math.round(duration * 10) / 10 : null,
      })
      if (error) throw error

      setFile(null)
      setPreviewUrl(null)
      setMediaType(null)
      setDuration(null)
      setCaption('')
      setPledge(false)
      setShowModal(false)
      fetchStatuses()
    } catch (err) {
      alert(t('status_post_failed', 'Failed to post status: ') + err.message)
    }
    setPosting(false)
  }

  const deleteMyStatus = async () => {
    if (!myStatus) return
    if (!confirm(t('status_confirm_delete', 'Delete your status?'))) return
    await supabase.from('statuses').delete().eq('id', myStatus.id)
    fetchStatuses()
  }

  return (
    <div style={{ marginBottom: 16 }}>

      <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 6 }}>

        {/* My status bubble */}
        <div
          onClick={() => setShowModal(true)}
          style={{ minWidth: 72, cursor: 'pointer', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}
        >
          <div style={{
            width: 56, height: 56, borderRadius: '50%',
            background: myStatus ? '#4CAF50' : '#e0e0e0',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 26, color: myStatus ? 'white' : '#666',
            border: myStatus ? '3px solid #4CAF50' : '2px dashed #999',
            overflow: 'hidden'
          }}>
            {myStatus ? (myStatus.media_type === 'image' ? (
              <img src={myStatus.media_url} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              // ⚡ preload="none" — thumbnail ৰ বাবে সম্পূৰ্ণ ভিডিঅ' ডাউনলোড নহ'ব
              <video
                src={myStatus.media_url}
                preload="none"
                muted
                playsInline
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            )) : '＋'}
          </div>
          <div style={{ fontSize: 11, marginTop: 4, color: '#333', fontWeight: myStatus ? 'bold' : 'normal' }}>
            {myStatus ? t('status_your', 'Your status') : t('status_set', 'Set status')}
          </div>
        </div>

        {/* Friends */}
        {friendStatuses.map(s => (
          <div
            key={s.id}
            onClick={() => s.user_id !== user.id && setViewStatus(s)}
            style={{ minWidth: 72, cursor: 'pointer', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}
          >
            {s.profiles?.avatar_url ? (
              <img src={s.profiles.avatar_url} alt="" loading="lazy" decoding="async" style={{
                width: 56, height: 56, borderRadius: '50%', objectFit: 'cover',
                border: '3px solid #FF9800', padding: 2
              }} />
            ) : (
              <div style={{
                width: 56, height: 56, borderRadius: '50%', background: '#4CAF50', color: 'white',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 22, fontWeight: 'bold', border: '3px solid #FF9800', padding: 2
              }}>
                {(s.profiles?.username || 'U')[0].toUpperCase()}
              </div>
            )}
            <div style={{ fontSize: 11, marginTop: 4, color: '#333', maxWidth: 72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {s.profiles?.full_name || s.profiles?.username || 'User'}
            </div>
          </div>
        ))}
      </div>

      {myStatus && (
        <div style={{
          marginTop: 8, padding: 8, background: '#e8f5e9', borderRadius: 8,
          display: 'flex', gap: 10, alignItems: 'center'
        }}>
          <div style={{ width: 40, height: 40, borderRadius: 6, overflow: 'hidden', flexShrink: 0 }}>
            {myStatus.media_type === 'image'
              ? <img src={myStatus.media_url} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : <video src={myStatus.media_url} preload="none" muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            }
          </div>
          <div style={{ flex: 1, fontSize: 13, color: '#2e7d32' }}>
            {myStatus.caption || t('status_no_caption', '(no caption)')}
          </div>
          <button
            onClick={deleteMyStatus}
            style={{ background: 'none', border: 'none', color: '#2e7d32', cursor: 'pointer', fontSize: 12 }}
          >
            {t('delete', 'Delete')}
          </button>
        </div>
      )}

      {showModal && (
        <div
          onClick={() => { if (!posting) { setShowModal(false); setFile(null); if (previewUrl) URL.revokeObjectURL(previewUrl); setPreviewUrl(null); setMediaType(null); setCaption(''); setPledge(false) } }}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1500, padding: 16
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ background: 'white', borderRadius: 14, maxWidth: 400, width: '100%', padding: 20, maxHeight: '90vh', overflowY: 'auto' }}
          >
            <div style={{ fontWeight: 'bold', fontSize: 17, marginBottom: 12 }}>
              {t('status_set', 'Set status')}
            </div>

            {!previewUrl ? (
              <label style={{
                display: 'block', padding: 30, textAlign: 'center',
                border: '2px dashed #bbb', borderRadius: 10, cursor: 'pointer',
                background: '#fafafa'
              }}>
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={onPickFile}
                  style={{ display: 'none' }}
                />
                <div style={{ fontSize: 32 }}>📷</div>
                <div style={{ fontSize: 14, color: '#666', marginTop: 6 }}>
                  {t('status_pick_media', 'Tap to choose photo or short video')}
                </div>
                <div style={{ fontSize: 11, color: '#999', marginTop: 4 }}>
                  {t('status_media_limits', 'Photo ≤ 5MB · Video ≤ 10s / 15MB')}
                </div>
              </label>
            ) : (
              <>
                <div style={{ marginBottom: 12, borderRadius: 10, overflow: 'hidden', background: '#000' }}>
                  {mediaType === 'image' ? (
                    <img src={previewUrl} alt="preview" style={{ width: '100%', maxHeight: 300, objectFit: 'contain', display: 'block' }} />
                  ) : (
                    <video
                      ref={videoRef}
                      src={previewUrl}
                      controls
                      onLoadedMetadata={onVideoLoaded}
                      style={{ width: '100%', maxHeight: 300, display: 'block' }}
                    />
                  )}
                </div>
                {duration !== null && (
                  <div style={{ fontSize: 12, color: '#666', marginBottom: 8 }}>
                    ⏱ {duration.toFixed(1)}s / {MAX_VIDEO_SECONDS}s
                  </div>
                )}
              </>
            )}

            {previewUrl && (
              <input
                type="text"
                value={caption}
                onChange={e => setCaption(e.target.value)}
                placeholder={t('status_caption_ph', 'Add a short caption (optional)')}
                maxLength={MAX_CAPTION}
                style={{
                  width: '100%', padding: 10, borderRadius: 8, border: '1px solid #ccc',
                  fontSize: 14, marginTop: 12, boxSizing: 'border-box'
                }}
              />
            )}

            {previewUrl && (
              <label style={{
                display: 'flex', gap: 8, alignItems: 'flex-start',
                marginTop: 12, padding: 10, background: '#f0f7ff',
                borderRadius: 8, fontSize: 12, color: '#333', cursor: 'pointer'
              }}>
                <input
                  type="checkbox"
                  checked={pledge}
                  onChange={e => setPledge(e.target.checked)}
                  style={{ marginTop: 2 }}
                />
                <span>
                  🕊️ {t('status_dignity_pledge', 'I confirm this media does not harm anyone’s dignity (no mockery, no misinformation).')}
                </span>
              </label>
            )}

            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button
                onClick={() => {
                  setShowModal(false)
                  setFile(null)
                  if (previewUrl) URL.revokeObjectURL(previewUrl)
                  setPreviewUrl(null)
                  setMediaType(null)
                  setCaption('')
                  setPledge(false)
                }}
                disabled={posting}
                style={{ flex: 1, padding: 10, background: '#f0f0f0', border: 'none', borderRadius: 8, cursor: 'pointer' }}
              >
                {t('cancel', 'Cancel')}
              </button>
              <button
                onClick={postStatus}
                disabled={posting || !file || !pledge}
                style={{
                  flex: 1, padding: 10, background: '#4CAF50', color: 'white',
                  border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 'bold',
                  opacity: (posting || !file || !pledge) ? 0.5 : 1
                }}
              >
                {posting ? t('saving', 'Saving...') : t('status_post', 'Post')}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewStatus && (
        <div
          onClick={() => setViewStatus(null)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.9)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 1600, padding: 16
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ maxWidth: 500, width: '100%' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, color: 'white' }}>
              {viewStatus.profiles?.avatar_url && (
                <img src={viewStatus.profiles.avatar_url} alt="" style={{ width: 36, height: 36, borderRadius: '50%' }} />
              )}
              <div style={{ flex: 1, fontWeight: 'bold' }}>
                {viewStatus.profiles?.full_name || viewStatus.profiles?.username}
              </div>
              <button
                onClick={() => setViewStatus(null)}
                style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: 'white', fontSize: 22, width: 36, height: 36, borderRadius: '50%', cursor: 'pointer' }}
              >✕</button>
            </div>

            <div style={{ background: '#000', borderRadius: 12, overflow: 'hidden' }}>
              {viewStatus.media_type === 'image' ? (
                <img src={viewStatus.media_url} alt="" style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', display: 'block' }} />
              ) : (
                // ⚡ preload="none" + autoPlay — লগে লগে streaming আৰম্ভ হ'ব
                <video
                  src={viewStatus.media_url}
                  controls
                  autoPlay
                  playsInline
                  preload="none"
                  style={{ width: '100%', maxHeight: '70vh', display: 'block', background: '#000' }}
                />
              )}
            </div>

            {viewStatus.caption && (
              <div style={{ color: 'white', marginTop: 10, fontSize: 14 }}>{viewStatus.caption}</div>
            )}
            <div style={{ color: '#bbb', marginTop: 4, fontSize: 12 }}>
              {new Date(viewStatus.created_at).toLocaleString()}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}