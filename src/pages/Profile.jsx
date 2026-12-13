import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useTranslation } from 'react-i18next'

export default function Profile({ onClose }) {
  const { user } = useAuth()
  const { t } = useTranslation() 
  
  const [profile, setProfile] = useState(null)
  const [bio, setBio] = useState('')
  const [fullName, setFullName] = useState('')
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [isEnhancing, setIsEnhancing] = useState(false)

  useEffect(() => {
    fetchProfile()
  }, [])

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

  // নতুন: প্ৰকৃত AI Bio Enhance ৰ লজিক (Gemini API)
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
        alert(data.error || "Failed to enhance bio.");
      }
    } catch (err) {
      console.error(err);
      alert("Error connecting to AI server.");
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
        // R2 লৈ এভাটাৰ আপলোড কৰাৰ লজিক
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
        alert(t('upload_failed') + err.message)
        setUploading(false)
        return
      }
    }

    // ডাটাবেছ আপডেট কৰক
    const { error } = await supabase
      .from('profiles')
      .update({ bio: bio, full_name: fullName, avatar_url: avatarUrl })
      .eq('id', user.id)

    if (error) alert(t('update_failed') + error.message)
    else {
      alert(t('profile_updated'))
      setProfile({ ...profile, bio, full_name: fullName, avatar_url: avatarUrl })
    }
    setUploading(false)
  }

  if (loading) return <div style={{ padding: 20 }}>{t('loading')}</div>

  return (
    <div style={{ maxWidth: 400, margin: '50px auto', padding: 20, background: 'white', borderRadius: 8, border: '1px solid #ddd' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>{t('my_profile')}</h2>
        <button onClick={onClose} style={{ padding: '5px 10px', cursor: 'pointer' }}>X</button>
      </div>

      <div style={{ textAlign: 'center', marginBottom: 20 }}>
        {profile?.avatar_url ? (
          <img src={profile.avatar_url} alt="Avatar" style={{ width: 100, height: 100, borderRadius: '50%', objectFit: 'cover', marginBottom: 10 }} />
        ) : (
          <div style={{ width: 100, height: 100, borderRadius: '50%', background: '#4CAF50', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 40, margin: '0 auto 10px' }}>
            {(profile?.username || 'U')[0].toUpperCase()}
          </div>
        )}
        
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files[0])} style={{ fontSize: 14 }} />
      </div>

      <form onSubmit={handleUpdate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <label style={{ fontSize: 14, color: '#555' }}>Full Name:</label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            style={{ width: '100%', padding: 10, fontSize: 16, borderRadius: 4, border: '1px solid #ccc', marginTop: 5 }}
          />
        </div>
        <div>
          <label style={{ fontSize: 14, color: '#555' }}>{t('bio')}:</label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder={t('bio_placeholder')}
            rows={3}
            style={{ width: '100%', padding: 10, fontSize: 16, borderRadius: 4, border: '1px solid #ccc', marginTop: 5 }}
          />
          
          {/* নতুন: AI Bio Enhance বুটাম */}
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
            {isEnhancing ? 'Enhancing...' : '✨ AI Enhance Bio'}
          </button>
        </div>
        <button type="submit" disabled={uploading || isEnhancing} style={{ padding: 12, background: '#4CAF50', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', marginTop: 10 }}>
          {uploading ? t('saving') : t('save_profile')}
        </button>
      </form>
    </div>
  )
}