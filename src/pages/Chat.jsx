import { useEffect, useState, useRef } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useTranslation } from 'react-i18next'
import { FRIENDSHIP_POLICY, areFriends } from '../lib/friendshipPolicy'

const chatStyles = `
  .chat-container { display: flex; height: 100dvh; width: 100vw; background: #fff; overflow: hidden; }
  .chat-sidebar { width: 100%; border-right: 1px solid #eee; display: flex; flex-direction: column; transition: transform 0.3s ease; }
  .chat-main { width: 100%; display: flex; flex-direction: column; background: #e5ddd5; transition: transform 0.3s ease; }
  .chat-header { padding: 15px; background: #0D47A1; color: white; display: flex; align-items: center; gap: 10px; z-index: 10; flex-shrink: 0; position: sticky; top: 0; }
  .chat-messages { flex: 1; padding: 15px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
  .chat-bubble { max-width: 80%; padding: 10px 14px; border-radius: 15px; font-size: 15px; line-height: 1.4; word-wrap: break-word; position: relative; -webkit-touch-callout: none; }
  .chat-bubble-me { background: #dcf8c6; align-self: flex-end; border-bottom-right-radius: 2px; }
  .chat-bubble-other { background: #fff; align-self: flex-start; border-bottom-left-radius: 2px; }
  .chat-input-area { padding: 10px; background: #f0f0f0; display: flex; gap: 8px; align-items: center; flex-shrink: 0; }
  .chat-input { flex: 1; padding: 12px 15px; border-radius: 20px; border: 1px solid #ccc; outline: none; font-size: 16px; }
  .chat-send-btn { background: #0D47A1; color: white; border: none; border-radius: 50%; width: 45px; height: 45px; display: flex; justify-content: center; align-items: center; cursor: pointer; }
  .mic-btn { background: #4CAF50; color: white; border: none; border-radius: 50%; width: 45px; height: 45px; display: flex; justify-content: center; align-items: center; cursor: pointer; font-size: 20px; }
  .mic-btn.recording { background: red; animation: pulse 1s infinite; }
  .file-btn { background: #607D8B; color: white; border: none; border-radius: 50%; width: 45px; height: 45px; display: flex; justify-content: center; align-items: center; cursor: pointer; font-size: 20px; }
  .file-btn:disabled, .mic-btn:disabled, .chat-send-btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .keep-btn { position: absolute; top: 4px; right: 4px; background: none; border: none; cursor: pointer; font-size: 13px; opacity: 0.6; padding: 0; line-height: 1; }
  .keep-btn:hover { opacity: 1; }
  @keyframes pulse { 0% { transform: scale(1); } 50% { transform: scale(1.1); } 100% { transform: scale(1); } }

  .action-sheet-btn {
    display: block; width: 100%; padding: 14px 20px; background: white; border: none;
    border-bottom: 1px solid #f0f0f0; text-align: left; font-size: 16px;
    cursor: pointer; color: #333; font-family: inherit;
  }
  .action-sheet-btn:active { background: #f5f5f5; }
  .action-sheet-btn:last-child { border-bottom: none; }
  .action-sheet-btn.danger { color: #e53935; }

  .zoom-modal {
    position: fixed; inset: 0; background: rgba(0,0,0,0.96);
    display: flex; align-items: center; justify-content: center;
    z-index: 2000; touch-action: none; overflow: hidden;
  }

  @media (min-width: 768px) {
    .chat-sidebar { width: 35%; }
    .chat-main { width: 65%; }
  }
  @media (max-width: 767px) {
    .sidebar-hidden { display: none !important; }
    .main-hidden { display: none !important; }
  }
`;

export default function Chat({ onClose, targetUser }) {
  const { user } = useAuth()
  const { t } = useTranslation()

  const [chats, setChats] = useState([])
  const [selectedChat, setSelectedChat] = useState(null)
  const [messages, setMessages] = useState([])
  const [newMessage, setNewMessage] = useState('')
  const [loading, setLoading] = useState(true)

  const [showNewChatModal, setShowNewChatModal] = useState(false)
  const [allUsers, setAllUsers] = useState([])
  const [userSearch, setUserSearch] = useState('')

  const [unreadCounts, setUnreadCounts] = useState({})

  const [isRecording, setIsRecording] = useState(false)
  const mediaRecorderRef = useRef(null)
  const audioChunksRef = useRef([])

  const [uploadingFile, setUploadingFile] = useState(false)
  const fileInputRef = useRef(null)

  const messagesEndRef = useRef(null)

  const [actionMsg, setActionMsg] = useState(null)
  const [zoomedImage, setZoomedImage] = useState(null)
  const [zoomScale, setZoomScale] = useState(1)
  const longPressTimer = useRef(null)
  const longPressFired = useRef(false)
  const pinchStartDist = useRef(0)
  const pinchStartScale = useRef(1)

  const scrollToBottom = () => {
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
  }

  const fetchUnreadCounts = async () => {
    const { data } = await supabase
      .from('messages')
      .select('chat_id')
      .eq('is_read', false)
      .neq('sender_id', user.id)

    if (data) {
      const counts = {}
      data.forEach(m => {
        counts[m.chat_id] = (counts[m.chat_id] || 0) + 1
      })
      setUnreadCounts(counts)
    }
  }

  const fetchChats = async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('chat_participants')
      .select(`
        chat_id,
        chats ( id, name, is_group, created_at ),
        profiles:user_id ( id, username, full_name, avatar_url )
      `)
      .eq('user_id', user.id)

    if (error) {
      console.error("fetchChats error:", error)
      setLoading(false)
      return
    }

    if (data) {
      const formattedChats = await Promise.all(data.map(async (item) => {
        let displayName = 'Group Chat'
        let avatarUrl = null
        let otherUserId = null
        let dedupKey = `group_${item.chat_id}`

        if (!item.chats?.is_group) {
          const { data: others } = await supabase
            .from('chat_participants')
            .select('user_id, profiles(username, full_name, avatar_url)')
            .eq('chat_id', item.chat_id)
            .neq('user_id', user.id)
            .limit(1)

          const other = others?.[0]?.profiles
          otherUserId = others?.[0]?.user_id
          displayName = other?.full_name || other?.username || 'User Chat'
          avatarUrl = other?.avatar_url || null
          dedupKey = `user_${otherUserId}`
        } else {
          displayName = item.chats.name || 'Group Chat'
        }

        const { data: lastMsg } = await supabase
          .from('messages')
          .select('created_at')
          .eq('chat_id', item.chat_id)
          .order('created_at', { ascending: false })
          .limit(1)

        return {
          ...item.chats,
          displayName,
          avatarUrl,
          otherUserId,
          dedupKey,
          lastMessageAt: lastMsg?.[0]?.created_at || item.chats?.created_at || '1970-01-01T00:00:00Z'
        }
      }))

      const deduped = {}
      formattedChats.forEach(chat => {
        if (!deduped[chat.dedupKey] || new Date(chat.lastMessageAt) > new Date(deduped[chat.dedupKey].lastMessageAt)) {
          deduped[chat.dedupKey] = chat
        }
      })

      const sorted = Object.values(deduped).sort((a, b) =>
        new Date(b.lastMessageAt) - new Date(a.lastMessageAt)
      )

      setChats(sorted)
    }
    setLoading(false)
  }

  useEffect(() => {
    fetchChats()
    fetchUnreadCounts()

    const interval = setInterval(fetchUnreadCounts, 5000)
    return () => clearInterval(interval)
  }, [])

  // ─────────────────────────────────────────────
  //  FRIENDSHIP POLICY — কেৱল friends লোড কৰক (default)
  // ─────────────────────────────────────────────
  const loadAllUsers = async () => {
    if (FRIENDSHIP_POLICY.allowNonFriendMessages) {
      // open messaging — list all users
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url')
        .neq('id', user.id)
        .limit(50)
      if (!error) setAllUsers(data || [])
    } else {
      // friends-only — list accepted friends
      const { data: fData } = await supabase
        .from('friendships')
        .select('requester_id, addressee_id')
        .eq('status', 'accepted')
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)

      if (fData && fData.length > 0) {
        const friendIds = fData.map(f => f.requester_id === user.id ? f.addressee_id : f.requester_id)
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, username, full_name, avatar_url')
          .in('id', friendIds)
        setAllUsers(profs || [])
      } else {
        setAllUsers([])
      }
    }
  }

  useEffect(() => { if (showNewChatModal) loadAllUsers() }, [showNewChatModal])

  const startNewChat = async (targetUser) => {
    setShowNewChatModal(false)

    // Enforce friendship policy (when allowNonFriendMessages=false)
    if (!FRIENDSHIP_POLICY.allowNonFriendMessages) {
      const ok = await areFriends(supabase, user.id, targetUser.id)
      if (!ok) {
        alert(t('chat_friends_only', '🔒 You must be friends to chat. Go to Friends → Discover to send a friend request.'))
        return
      }
    }

    const { data: myNonGroupChats } = await supabase
      .from('chat_participants')
      .select('chat_id, chats!inner(is_group)')
      .eq('user_id', user.id)
      .eq('chats.is_group', false)

    if (myNonGroupChats && myNonGroupChats.length > 0) {
      const chatIds = myNonGroupChats.map(c => c.chat_id)

      const { data: existing } = await supabase
        .from('chat_participants')
        .select('chat_id')
        .eq('user_id', targetUser.id)
        .in('chat_id', chatIds)
        .limit(1)

      if (existing && existing.length > 0) {
        await fetchChats()
        openChat({
          id: existing[0].chat_id,
          displayName: targetUser.full_name || targetUser.username,
          avatarUrl: targetUser.avatar_url || null
        })
        return
      }
    }

    const newChatId = crypto.randomUUID()
    const { error: chatError } = await supabase.from('chats').insert({ id: newChatId, is_group: false })
    if (chatError) { alert("Error: " + chatError.message); return }

    const { error: partError } = await supabase.from('chat_participants').insert([
      { chat_id: newChatId, user_id: user.id },
      { chat_id: newChatId, user_id: targetUser.id }
    ])
    if (partError) { alert("Error: " + partError.message); return }

    await fetchChats()
    openChat({
      id: newChatId,
      displayName: targetUser.full_name || targetUser.username,
      avatarUrl: targetUser.avatar_url || null
    })
  }

  useEffect(() => {
    if (targetUser && targetUser.id) {
      startNewChat(targetUser)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetUser?.id])

  const openChat = async (chat) => {
    setSelectedChat(chat)

    await supabase
      .from('messages')
      .update({ is_read: true })
      .eq('chat_id', chat.id)
      .eq('is_read', false)
      .neq('sender_id', user.id)

    setUnreadCounts(prev => {
      const next = { ...prev }
      delete next[chat.id]
      return next
    })
  }

  const cleanupExpiredKept = async (data) => {
    const now = Date.now()
    const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000

    const expired = data.filter(m => {
      if (!m.is_kept) return false
      const keepTime = m.kept_at
        ? new Date(m.kept_at).getTime()
        : new Date(m.created_at).getTime()
      return now - keepTime > THIRTY_DAYS
    })

    if (expired.length > 0) {
      const ids = expired.map(m => m.id)
      const { error } = await supabase.from('messages').delete().in('id', ids)
      if (error) {
        console.warn("Auto-delete kept failed:", error.message)
        return data
      }
    }

    const expiredIds = new Set(expired.map(m => m.id))
    return data.filter(m => !expiredIds.has(m.id))
  }

  const fetchMessages = async (chatId) => {
    const { data, error } = await supabase
      .from('messages')
      .select('*, profiles(username, avatar_url)')
      .eq('chat_id', chatId)
      .order('created_at', { ascending: true })

    if (!error && data) {
      const visible = data.filter(m => !m.deleted_for?.includes(user.id))
      const cleaned = await cleanupExpiredKept(visible)
      setMessages(cleaned)
      scrollToBottom()
    }
  }

  useEffect(() => {
    if (!selectedChat) return;
    fetchMessages(selectedChat.id)

    const channel = supabase.channel(`chat_${selectedChat.id}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${selectedChat.id}` },
        payload => {
          supabase.from('messages')
            .select('*, profiles(username, avatar_url)')
            .eq('id', payload.new.id)
            .single()
            .then(({ data }) => {
              if (data) {
                if (data.deleted_for?.includes(user.id)) return

                setMessages(prev => {
                  if (prev.some(m => m.id === data.id)) return prev
                  return [...prev, data]
                })
                scrollToBottom()

                if (data.sender_id !== user.id) {
                  supabase.from('messages').update({ is_read: true }).eq('id', data.id).then(() => {})
                }
              }
            })
        })
      .subscribe((status) => {
        console.log("Realtime status:", status)
      })

    const pollInterval = setInterval(async () => {
      const { data } = await supabase
        .from('messages')
        .select('*, profiles(username, avatar_url)')
        .eq('chat_id', selectedChat.id)
        .order('created_at', { ascending: true })

      if (data) {
        const visible = data.filter(m => !m.deleted_for?.includes(user.id))
        const cleaned = await cleanupExpiredKept(visible)
        setMessages(prev => {
          if (cleaned.length !== prev.length) {
            scrollToBottom()
            return cleaned
          }
          return prev
        })
      }
    }, 3000)

    return () => {
      supabase.removeChannel(channel)
      clearInterval(pollInterval)
    }
  }, [selectedChat])

  const sendMessage = async (e) => {
    e.preventDefault()
    if (!newMessage.trim() || !selectedChat) return
    const msg = newMessage.trim()
    setNewMessage('')
    const tempId = crypto.randomUUID()

    setMessages(prev => [...prev, {
      id: tempId, chat_id: selectedChat.id, sender_id: user.id,
      content: msg, message_type: 'text',
      created_at: new Date().toISOString(),
      profiles: { username: user.user_metadata?.username || 'Me' }
    }])
    scrollToBottom()

    const { error } = await supabase.from('messages').insert({
      chat_id: selectedChat.id,
      sender_id: user.id,
      content: msg,
      message_type: 'text',
      is_read: false
    })

    if (error) {
      alert(t('chat_send_failed', 'Failed to send message: ') + error.message)
      setMessages(prev => prev.filter(m => m.id !== tempId))
    } else {
      await fetchChats()
    }
  }

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })

      const preferredType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '')

      mediaRecorderRef.current = preferredType
        ? new MediaRecorder(stream, { mimeType: preferredType })
        : new MediaRecorder(stream)

      audioChunksRef.current = []

      mediaRecorderRef.current.ondataavailable = event => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data)
      }

      mediaRecorderRef.current.onstop = async () => {
        const mimeType = mediaRecorderRef.current.mimeType || 'audio/webm'
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm'
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType })
        stream.getTracks().forEach(track => track.stop())

        if (audioBlob.size < 1000) {
          alert(t('chat_recording_too_short', 'Recording is too short. Try again.'))
          return
        }
        await uploadVoiceNote(audioBlob, mimeType, ext)
      }

      mediaRecorderRef.current.start()
      setIsRecording(true)
    } catch (err) {
      alert(t('chat_mic_unavailable', 'Microphone permission denied or unavailable.'))
      console.error(err)
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
    }
  }

  const uploadVoiceNote = async (audioBlob, mimeType, ext) => {
    if (!selectedChat) return

    const tempId = crypto.randomUUID()
    setMessages(prev => [...prev, {
      id: tempId, chat_id: selectedChat.id, sender_id: user.id,
      content: t('chat_sending_audio', 'Sending audio...'), message_type: 'audio',
      created_at: new Date().toISOString(),
      profiles: { username: user.user_metadata?.username || 'Me' }
    }])
    scrollToBottom()

    const fileName = `${user.id}/chat_audio_${Date.now()}.${ext}`

    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-r2-upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` },
        body: JSON.stringify({ fileName, fileType: mimeType })
      })
      const { url, error } = await res.json()
      if (error) throw new Error(error)

      const uploadRes = await fetch(url, {
        method: 'PUT',
        body: audioBlob,
        headers: { 'Content-Type': mimeType }
      })
      if (!uploadRes.ok) throw new Error('Upload failed')

      const mediaUrl = `${import.meta.env.VITE_R2_PUBLIC_URL}/${fileName}`

      const { error: dbError } = await supabase.from('messages').insert({
        chat_id: selectedChat.id,
        sender_id: user.id,
        content: t('chat_voice_note', '🎤 Voice Note'),
        media_url: mediaUrl,
        message_type: 'audio',
        is_read: false
      })
      if (dbError) throw new Error(dbError.message)

      setMessages(prev => prev.filter(m => m.id !== tempId))
      await fetchMessages(selectedChat.id)
      await fetchChats()
    } catch (err) {
      alert(t('chat_voice_failed', 'Failed to send voice note: ') + err.message)
      setMessages(prev => prev.filter(m => m.id !== tempId))
    }
  }

  const handleFileSelect = async (e) => {
    const file = e.target.files[0]
    if (!file || !selectedChat) return

    const maxSize = 10 * 1024 * 1024
    if (file.size > maxSize) {
      alert(t('chat_file_too_big', 'File must be under 10 MB.'))
      e.target.value = null
      return
    }

    setUploadingFile(true)
    const tempId = crypto.randomUUID()

    const ext = (file.name.split('.').pop() || '').toLowerCase()
    let messageType = 'document'
    if (file.type.startsWith('image/') || ['jpg','jpeg','png','webp','gif'].includes(ext)) messageType = 'image'
    else if (file.type.startsWith('audio/') || ['mp3','wav','ogg','m4a'].includes(ext)) messageType = 'audio'
    else if (file.type.startsWith('video/') || ['mp4','webm','mov'].includes(ext)) messageType = 'video'

    setMessages(prev => [...prev, {
      id: tempId, chat_id: selectedChat.id, sender_id: user.id,
      content: `📎 ${file.name}`, message_type: messageType,
      created_at: new Date().toISOString(),
      profiles: { username: user.user_metadata?.username || 'Me' }
    }])
    scrollToBottom()

    try {
      const fileName = `${user.id}/chat_file_${Date.now()}.${ext || 'bin'}`

      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-r2-upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` },
        body: JSON.stringify({ fileName, fileType: file.type || 'application/octet-stream' })
      })
      const { url, error } = await res.json()
      if (error) throw new Error(error)

      const uploadRes = await fetch(url, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': file.type || 'application/octet-stream' }
      })
      if (!uploadRes.ok) throw new Error('Upload failed')

      const mediaUrl = `${import.meta.env.VITE_R2_PUBLIC_URL}/${fileName}`

      const { error: dbError } = await supabase.from('messages').insert({
        chat_id: selectedChat.id,
        sender_id: user.id,
        content: file.name,
        media_url: mediaUrl,
        message_type: messageType,
        is_read: false
      })
      if (dbError) throw new Error(dbError.message)

      setMessages(prev => prev.filter(m => m.id !== tempId))
      await fetchMessages(selectedChat.id)
      await fetchChats()
    } catch (err) {
      alert(t('chat_file_failed', 'Failed to send file: ') + err.message)
      setMessages(prev => prev.filter(m => m.id !== tempId))
    } finally {
      setUploadingFile(false)
      e.target.value = null
    }
  }

  const isTempMessage = (msg) =>
    msg.content === t('chat_sending_audio', 'Sending audio...') ||
    (msg.content?.startsWith('📎') && !msg.media_url)

  const cancelLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current)
      longPressTimer.current = null
    }
  }

  const startLongPress = (msg) => {
    if (isTempMessage(msg)) return
    longPressFired.current = false
    cancelLongPress()
    longPressTimer.current = setTimeout(() => {
      longPressFired.current = true
      setActionMsg(msg)
      if (navigator.vibrate) navigator.vibrate(50)
      setTimeout(() => { longPressFired.current = false }, 500)
    }, 500)
  }

  const handleBubbleTouchStart = (msg) => startLongPress(msg)
  const handleBubbleTouchEnd = () => cancelLongPress()
  const handleBubbleTouchMove = () => cancelLongPress()

  const handleBubbleContextMenu = (e, msg) => {
    e.preventDefault()
    if (isTempMessage(msg)) return
    cancelLongPress()
    setActionMsg(msg)
  }

  const handleImageClick = (url, e) => {
    if (longPressFired.current) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    setZoomedImage(url)
    setZoomScale(1)
  }

  const copyMessage = async (msg) => {
    let text = ''
    if (msg.message_type === 'text') {
      text = msg.content || ''
    } else if (msg.media_url) {
      text = msg.media_url
    } else {
      text = msg.content || ''
    }
    try {
      await navigator.clipboard.writeText(text)
      setActionMsg(null)
      alert(t('chat_copy_success', 'Copied ✓'))
    } catch {
      alert(t('chat_copy_failed', 'Failed to copy'))
    }
  }

  const downloadMessage = async (msg) => {
    try {
      if (msg.media_url) {
        const res = await fetch(msg.media_url)
        if (!res.ok) throw new Error('Fetch failed')
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        const ext = msg.media_url.split('?')[0].split('.').pop() || 'bin'
        let name = msg.content || `download_${msg.id}`
        if (!name.includes('.')) name += `.${ext}`
        a.download = name
        document.body.appendChild(a)
        a.click()
        a.remove()
        URL.revokeObjectURL(url)
      } else {
        const blob = new Blob([msg.content || ''], { type: 'text/plain;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `message_${msg.id}.txt`
        document.body.appendChild(a)
        a.click()
        a.remove()
        URL.revokeObjectURL(url)
      }
      setActionMsg(null)
    } catch (err) {
      if (msg.media_url) window.open(msg.media_url, '_blank')
      setActionMsg(null)
    }
  }

  const deleteMessage = async (msg) => {
    const isOwn = msg.sender_id === user.id

    if (isOwn) {
      if (!confirm(t('chat_confirm_delete_everyone', 'Delete this message for everyone?\n(You and others won\'t see it)'))) return
      const { error } = await supabase.from('messages').delete().eq('id', msg.id)
      if (error) {
        alert(t('chat_delete_failed', 'Failed to delete: ') + error.message)
        return
      }
      setMessages(prev => prev.filter(m => m.id !== msg.id))
    } else {
      if (!confirm(t('chat_confirm_delete_me', 'Delete from your view?\n(Others will still see it)'))) return
      const newDeletedFor = [...(msg.deleted_for || []), user.id]
      const { error } = await supabase
        .from('messages')
        .update({ deleted_for: newDeletedFor })
        .eq('id', msg.id)
      if (error) {
        alert(t('chat_delete_failed', 'Failed to delete: ') + error.message)
        return
      }
      setMessages(prev => prev.filter(m => m.id !== msg.id))
    }
    setActionMsg(null)
  }

  const toggleKeep = async (msg) => {
    const newVal = !msg.is_kept
    const now = new Date().toISOString()
    let updates = { is_kept: newVal }

    try {
      if (newVal) updates.kept_at = now
      else updates.kept_at = null

      const { error } = await supabase
        .from('messages')
        .update(updates)
        .eq('id', msg.id)

      if (error) {
        if (error.code === '42703' || error.message?.toLowerCase().includes('kept_at')) {
          const { error: e2 } = await supabase
            .from('messages')
            .update({ is_kept: newVal })
            .eq('id', msg.id)
          if (e2) throw e2
          updates = { is_kept: newVal }
        } else {
          throw error
        }
      }

      setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, ...updates } : m))
      setActionMsg(null)
    } catch (err) {
      alert(t('chat_keep_failed', 'Failed: ') + err.message)
    }
  }

  const exportChat = () => {
    if (!selectedChat || messages.length === 0) return

    const lines = messages.map(m => {
      const timeStr = new Date(m.created_at).toLocaleString()
      const who = m.sender_id === user.id ? 'Me' : (m.profiles?.username || 'User')
      let content = m.content || ''
      if (m.media_url) {
        content += ` [${m.message_type}: ${m.media_url}]`
      }
      const kept = m.is_kept ? ' 📌' : ''
      return `[${timeStr}] ${who}${kept}: ${content}`
    })

    const text = `${t('chat_export_title', 'Chat with')} ${selectedChat.displayName}\n${t('chat_exported', 'Exported')}: ${new Date().toLocaleString()}\n\n${lines.join('\n')}`
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `chat_${selectedChat.displayName || 'chat'}_${Date.now()}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <style>{chatStyles}</style>
      <div className="chat-container">
        <div className={`chat-sidebar ${selectedChat ? 'sidebar-hidden' : ''}`}>
          <div className="chat-header">
            <h3 style={{ margin: 0, flex: 1 }}>{t('chat_title', 'Chats')}</h3>
            <button onClick={() => setShowNewChatModal(true)} style={{ background: '#4CAF50', border: 'none', color: 'white', padding: '8px 12px', borderRadius: 4, cursor: 'pointer', fontWeight: 'bold', marginRight: 10 }}>{t('chat_new', '+ New')}</button>
            <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', fontSize: 16 }}>{t('chat_close', 'Close')}</button>
          </div>
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {loading ? <p style={{ padding: 15, textAlign: 'center' }}>{t('chat_loading', 'Loading...')}</p> : chats.length === 0 ? <p style={{ padding: 15, textAlign: 'center', color: '#666' }}>{t('chat_no_chats', 'No chats yet.')}</p> :
              chats.map(chat => (
                <div
                  key={chat.id}
                  onClick={() => openChat(chat)}
                  style={{ padding: 15, borderBottom: '1px solid #eee', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                >
                  {chat.avatarUrl ? (
                    <img
                      src={chat.avatarUrl}
                      alt={chat.displayName}
                      style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', marginRight: 15 }}
                    />
                  ) : (
                    <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#4CAF50', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', marginRight: 15, fontWeight: 'bold' }}>
                      {(chat.displayName?.[0] || 'U').toUpperCase()}
                    </div>
                  )}
                  <strong style={{ fontSize: 16, flex: 1 }}>{chat.displayName || 'User Chat'}</strong>

                  {unreadCounts[chat.id] > 0 && (
                    <span style={{
                      background: '#25D366', color: 'white',
                      borderRadius: 10, padding: '2px 8px',
                      fontSize: 12, fontWeight: 'bold',
                      minWidth: 20, textAlign: 'center'
                    }}>
                      {unreadCounts[chat.id]}
                    </span>
                  )}
                </div>
              ))
            }
          </div>
        </div>

        <div className={`chat-main ${!selectedChat ? 'main-hidden' : ''}`}>
          {!selectedChat ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>{t('chat_select', 'Select a chat')}</div>
          ) : (
            <>
              <div className="chat-header" style={{ background: '#075E54' }}>
                <button onClick={() => setSelectedChat(null)} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', fontSize: 24, marginRight: 10 }}>←</button>
                {selectedChat.avatarUrl && (
                  <img
                    src={selectedChat.avatarUrl}
                    alt={selectedChat.displayName}
                    style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover', marginRight: 8 }}
                  />
                )}
                <strong style={{ fontSize: 18, flex: 1 }}>{selectedChat.displayName || 'User Chat'}</strong>
                <button
                  onClick={exportChat}
                  title={t('chat_export_btn', 'Export chat as .txt')}
                  style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: 'white', padding: '6px 10px', borderRadius: 4, cursor: 'pointer', fontSize: 14 }}
                >
                  ⬇️
                </button>
              </div>

              <div className="chat-messages">
                {messages.map(msg => {
                  const isMe = msg.sender_id === user.id;
                  return (
                    <div
                      key={msg.id}
                      className={`chat-bubble ${isMe ? 'chat-bubble-me' : 'chat-bubble-other'}`}
                      onTouchStart={() => handleBubbleTouchStart(msg)}
                      onTouchEnd={handleBubbleTouchEnd}
                      onTouchMove={handleBubbleTouchMove}
                      onContextMenu={(e) => handleBubbleContextMenu(e, msg)}
                    >
                      <button
                        className="keep-btn"
                        onClick={() => toggleKeep(msg)}
                        title={msg.is_kept ? 'Kept (30 days left)' : 'Keep this message'}
                      >
                        {msg.is_kept ? '📌' : '📍'}
                      </button>

                      {msg.message_type === 'audio' && msg.media_url ? (
                        <audio controls src={msg.media_url} style={{ width: '220px', height: 40 }} preload="none" />
                      ) : msg.message_type === 'image' && msg.media_url ? (
                        <img
                          src={msg.media_url}
                          alt={msg.content}
                          style={{ maxWidth: '220px', borderRadius: 8, display: 'block', cursor: 'zoom-in' }}
                          onClick={(e) => handleImageClick(msg.media_url, e)}
                          onError={(e) => { e.target.style.display = 'none' }}
                        />
                      ) : msg.message_type === 'video' && msg.media_url ? (
                        <video
                          src={msg.media_url}
                          controls
                          style={{ maxWidth: '220px', borderRadius: 8, display: 'block' }}
                          preload="metadata"
                        />
                      ) : msg.message_type === 'document' && msg.media_url ? (
                        <a
                          href={msg.media_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: '#0066cc', textDecoration: 'underline', wordBreak: 'break-all' }}
                        >
                          📄 {msg.content}
                        </a>
                      ) : (
                        <div style={{ fontSize: 15 }}>{msg.content}</div>
                      )}
                      <div style={{ fontSize: 10, color: '#888', textAlign: 'right', marginTop: 5 }}>
                        {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {msg.is_kept && ' 📌'}
                      </div>
                    </div>
                  )
                })}
                <div ref={messagesEndRef} />
              </div>

              <form onSubmit={sendMessage} className="chat-input-area">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileSelect}
                  accept="image/*,audio/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
                  style={{ display: 'none' }}
                />

                <button
                  type="button"
                  className="file-btn"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingFile || isRecording}
                >
                  {uploadingFile ? '⏳' : '📎'}
                </button>

                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder={t('chat_message_placeholder', 'Message...')}
                  className="chat-input"
                  disabled={uploadingFile}
                />

                {newMessage.trim() ? (
                  <button type="submit" className="chat-send-btn" disabled={uploadingFile}>➤</button>
                ) : (
                  <button
                    type="button"
                    className={`mic-btn ${isRecording ? 'recording' : ''}`}
                    onClick={isRecording ? stopRecording : startRecording}
                    disabled={uploadingFile}
                  >
                    {isRecording ? '⏹️' : '🎤'}
                  </button>
                )}
              </form>
            </>
          )}
        </div>

        {showNewChatModal && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
            <div style={{ background: 'white', width: '90%', maxWidth: 400, borderRadius: 10, padding: 20, maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 15 }}>
                <h3 style={{ margin: 0 }}>
                  {FRIENDSHIP_POLICY.allowNonFriendMessages
                    ? t('chat_new_chat', 'New Chat')
                    : t('chat_new_chat_friends', 'New Chat (Friends)')}
                </h3>
                <button onClick={() => setShowNewChatModal(false)} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer' }}>X</button>
              </div>
              <input type="text" placeholder={t('chat_search_users', 'Search users...')} value={userSearch} onChange={(e) => setUserSearch(e.target.value)} style={{ width: '100%', padding: 12, marginBottom: 15, borderRadius: 8, border: '1px solid #ccc', fontSize: 16, boxSizing: 'border-box' }} />
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {allUsers.length === 0 ? (
                  <div style={{ padding: 20, textAlign: 'center', color: '#888', fontSize: 14 }}>
                    {t('chat_no_friends_yet', 'No friends yet. Go to Friends → Discover to add.')}
                  </div>
                ) : allUsers.filter(u => u.username?.toLowerCase().includes(userSearch.toLowerCase()) || u.full_name?.toLowerCase().includes(userSearch.toLowerCase())).map(u => (
                  <div key={u.id} onClick={() => startNewChat(u)} style={{ padding: 12, borderBottom: '1px solid #eee', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12 }}>
                    {u.avatar_url ? <img src={u.avatar_url} style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover' }} /> : <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#4CAF50', color: 'white', textAlign: 'center', lineHeight: '40px', fontSize: 18, fontWeight: 'bold' }}>{u.username?.[0]?.toUpperCase()}</div>}
                    <div>
                      <div style={{ fontWeight: 'bold', fontSize: 16 }}>{u.full_name || u.username}</div>
                      <div style={{ fontSize: 14, color: '#666' }}>@{u.username}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {actionMsg && (
          <div
            onClick={() => setActionMsg(null)}
            style={{
              position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
              display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
              zIndex: 1500
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: 'white', width: '100%', maxWidth: 420,
                borderTopLeftRadius: 16, borderTopRightRadius: 16,
                paddingBottom: 20, overflow: 'hidden',
                animation: 'slideUp 0.15s ease-out'
              }}
            >
              <style>{`@keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }`}</style>

              <div style={{
                padding: '12px 20px', borderBottom: '1px solid #eee',
                fontSize: 12, color: '#666', background: '#fafafa'
              }}>
                {t('chat_actions', 'Actions')}
              </div>

              {actionMsg.message_type === 'image' && actionMsg.media_url && (
                <button
                  className="action-sheet-btn"
                  onClick={() => {
                    setZoomedImage(actionMsg.media_url)
                    setZoomScale(1)
                    setActionMsg(null)
                  }}
                >
                  {t('chat_zoom', '🔍 Zoom')}
                </button>
              )}

              <button className="action-sheet-btn" onClick={() => copyMessage(actionMsg)}>
                {t('chat_copy', '📋 Copy')}
              </button>

              <button className="action-sheet-btn" onClick={() => downloadMessage(actionMsg)}>
                {t('chat_download', '⬇️ Download')}
              </button>

              <button className="action-sheet-btn" onClick={() => toggleKeep(actionMsg)}>
                {actionMsg.is_kept
                  ? t('chat_unkeep', '📍 Unkeep')
                  : t('chat_keep_30', '📌 Keep (30 days)')}
              </button>

              <button className="action-sheet-btn danger" onClick={() => deleteMessage(actionMsg)}>
                {actionMsg.sender_id === user.id
                  ? t('chat_delete_everyone', '🗑️ Delete for everyone')
                  : t('chat_delete_me', '🗑️ Delete for me')}
              </button>

              <button
                className="action-sheet-btn"
                style={{ background: '#f0f0f0', textAlign: 'center', marginTop: 10, color: '#555' }}
                onClick={() => setActionMsg(null)}
              >
                {t('chat_cancel', 'Cancel')}
              </button>
            </div>
          </div>
        )}

        {zoomedImage && (
          <div
            className="zoom-modal"
            onClick={() => { setZoomedImage(null); setZoomScale(1) }}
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
              src={zoomedImage}
              alt="Zoomed"
              draggable={false}
              style={{
                maxWidth: '100%', maxHeight: '100%', objectFit: 'contain',
                transform: `scale(${zoomScale})`,
                transition: pinchStartDist.current > 0 ? 'none' : 'transform 0.2s ease-out',
                userSelect: 'none', WebkitUserDrag: 'none'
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
              onClick={(e) => { e.stopPropagation(); setZoomedImage(null); setZoomScale(1) }}
              style={{
                position: 'absolute', top: 20, right: 20,
                background: 'rgba(255,255,255,0.2)', border: 'none',
                color: 'white', fontSize: 20, width: 44, height: 44,
                borderRadius: '50%', cursor: 'pointer', display: 'flex',
                alignItems: 'center', justifyContent: 'center'
              }}
            >✕</button>

            <div style={{
              position: 'absolute', bottom: 30, left: 0, right: 0,
              display: 'flex', justifyContent: 'center', gap: 10
            }}>
              <button
                onClick={(e) => { e.stopPropagation(); setZoomScale(prev => Math.max(1, prev - 0.5)) }}
                style={{
                  background: 'rgba(255,255,255,0.2)', border: 'none',
                  color: 'white', fontSize: 22, width: 44, height: 44,
                  borderRadius: '50%', cursor: 'pointer'
                }}
              >−</button>
              <button
                onClick={(e) => { e.stopPropagation(); setZoomScale(prev => Math.min(5, prev + 0.5)) }}
                style={{
                  background: 'rgba(255,255,255,0.2)', border: 'none',
                  color: 'white', fontSize: 22, width: 44, height: 44,
                  borderRadius: '50%', cursor: 'pointer'
                }}
              >+</button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}