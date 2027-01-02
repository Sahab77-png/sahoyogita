import { useState, useRef } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useTranslation } from 'react-i18next'

export default function UploadForm({ onPosted }) {
  const { user } = useAuth()
  const { t } = useTranslation()

  const [content, setContent] = useState('')
  const [file, setFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [isEnhancing, setIsEnhancing] = useState(false)

  const fileInputRef = useRef(null)

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0]
    if (!selectedFile) return

    const fileType = selectedFile.type
    let maxSize = 15 * 1024 * 1024 // Images 15MB

    if (fileType.startsWith('video/')) {
      maxSize = 50 * 1024 * 1024 // Videos 50MB
    } else if (
      fileType.includes('pdf') ||
      fileType.includes('document') ||
      fileType.includes('sheet') ||
      fileType.includes('text')
    ) {
      maxSize = 20 * 1024 * 1024 // Documents 20MB
    } else if (fileType.startsWith('audio/')) {
      maxSize = 20 * 1024 * 1024 // Audio 20MB
    }

    if (selectedFile.size > maxSize) {
      alert(
        t(
          'file_too_large_limit',
          `File is too large! Maximum size is ${maxSize / (1024 * 1024)}MB.`
        )
      )
      e.target.value = null
      return
    }
    setFile(selectedFile)
  }

  const handleAIEnhance = async () => {
    if (!content.trim()) return
    setIsEnhancing(true)
    try {
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/gemini-enhance`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          },
          body: JSON.stringify({
            prompt: `Improve the following social media post. Fix grammar, spelling, and make it sound natural and engaging in the same language. Return ONLY the improved text, nothing else: "${content}"`,
          }),
        }
      )
      const data = await res.json()
      if (data.result) {
        setContent(data.result.trim())
      } else {
        alert(data.error || t('ai_enhance_failed', 'Failed to enhance text.'))
      }
    } catch (err) {
      console.error(err)
      alert(t('ai_server_error', 'Error connecting to AI server.'))
    }
    setIsEnhancing(false)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!content.trim() && !file) return

    setUploading(true)

    let mediaUrl = null
    let mediaType = 'text' // ফাইল নাথাকিলে 'text' (আগৰ 'none' ৰ বাবে DB constraint error হৈছিল)

    if (file) {
      const fileExt = (file.name.split('.').pop() || 'bin').toLowerCase()
      const fileName = `${user.id}/${Date.now()}.${fileExt}`

      try {
        // ১. R2 public URL চেক
        const r2BaseRaw = import.meta.env.VITE_R2_PUBLIC_URL
        if (!r2BaseRaw || String(r2BaseRaw).includes('undefined')) {
          throw new Error(
            'VITE_R2_PUBLIC_URL is missing or invalid in environment variables'
          )
        }
        const r2Base = String(r2BaseRaw).trim().replace(/\/+$/, '')

        // ২. Upload URL লোৱা
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-r2-upload-url`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
            },
            body: JSON.stringify({ fileName, fileType: file.type }),
          }
        )

        const { url, error } = await res.json()
        if (error) throw new Error(error)
        if (!url) throw new Error('Upload URL not returned from server')

        // ৩. R2 লৈ PUT upload
        const uploadRes = await fetch(url, {
          method: 'PUT',
          body: file,
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
        })

        if (!uploadRes.ok) throw new Error('R2 Upload failed')

        // ৪. সম্পূৰ্ণ URL বনোৱা
        mediaUrl = `${r2Base}/${fileName}`

        if (file.type.startsWith('video')) mediaType = 'video'
        else if (file.type.startsWith('audio')) mediaType = 'audio'
        else if (file.type.startsWith('image')) mediaType = 'image'
        else mediaType = 'document'
      } catch (err) {
        console.error(err)
        alert(t('upload_failed', 'File upload failed: ') + err.message)
        setUploading(false)
        return
      }
    }

    const { error } = await supabase.from('posts').insert({
      user_id: user.id,
      content: content.trim() || null,
      media_url: mediaUrl,
      media_type: mediaType,
    })

    if (error) {
      console.error('Post insert error:', error)
      alert(
        t('post_failed', 'Post failed: ') +
          (error.message || '') +
          (error.details ? ` (${error.details})` : '')
      )
    } else {
      setContent('')
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      onPosted()
    }

    setUploading(false)
  }

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        background: '#f5f5f5',
        padding: 16,
        borderRadius: 8,
        marginBottom: 20,
      }}
    >
      <textarea
        placeholder={t('post_placeholder', 'Write your thoughts...')}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={3}
        style={{
          width: '100%',
          padding: 10,
          fontSize: 16,
          borderRadius: 4,
          border: '1px solid #ccc',
          resize: 'vertical',
          boxSizing: 'border-box',
        }}
      />

      <div
        style={{
          display: 'flex',
          gap: 10,
          marginTop: 10,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/heic,video/mp4,video/quicktime,video/webm,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
          onChange={handleFileChange}
          style={{
            padding: '8px',
            background: 'white',
            borderRadius: 4,
            border: '1px solid #ccc',
          }}
        />

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 10 }}>
          <button
            type="button"
            onClick={handleAIEnhance}
            disabled={isEnhancing || uploading || !content.trim()}
            style={{
              padding: '10px 15px',
              background: '#9C27B0',
              color: 'white',
              border: 'none',
              borderRadius: 4,
              cursor:
                !content.trim() || isEnhancing || uploading
                  ? 'not-allowed'
                  : 'pointer',
              fontWeight: 'bold',
              opacity: !content.trim() || isEnhancing || uploading ? 0.6 : 1,
            }}
          >
            {isEnhancing
              ? t('enhancing', '✨ Enhancing...')
              : t('ai_enhance', '✨ AI Enhance')}
          </button>

          <button
            type="submit"
            disabled={uploading || isEnhancing}
            style={{
              padding: '10px 20px',
              background: '#4CAF50',
              color: 'white',
              border: 'none',
              borderRadius: 4,
              cursor: uploading || isEnhancing ? 'not-allowed' : 'pointer',
              fontWeight: 'bold',
              opacity: uploading || isEnhancing ? 0.6 : 1,
            }}
          >
            {uploading ? t('uploading', 'Uploading...') : t('post_button', 'Post')}
          </button>
        </div>
      </div>

      <p style={{ fontSize: 12, color: '#666', marginTop: 8, marginBottom: 0 }}>
        {t(
          'upload_limits',
          'Limits: Images (15MB), Videos (50MB), Documents (20MB)'
        )}
      </p>
    </form>
  )
}