import { useEffect, useState, useRef } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useTranslation } from 'react-i18next'

const chatStyles = `
  .chat-container { display: flex; height: 100dvh; width: 100vw; background: #fff; overflow: hidden; }
  .chat-sidebar { width: 100%; border-right: 1px solid #eee; display: flex; flex-direction: column; transition: transform 0.3s ease; }
  .chat-main { width: 100%; display: flex; flex-direction: column; background: #e5ddd5; transition: transform 0.3s ease; }
  .chat-header { padding: 15px; background: #0D47A1; color: white; display: flex; align-items: center; gap: 10px; z-index: 10; flex-shrink: 0; position: sticky; top: 0; }
  .chat-messages { flex: 1; padding: 15px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
  .chat-bubble { max-width: 80%; padding: 10px 14px; border-radius: 15px; font-size: 15px; line-height: 1.4; word-wrap: break-word; position: relative; }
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
  
  @media (min-width: 768px) {
    .chat-sidebar { width: 35%; }
    .chat-main { width: 65%; }
  }
  @media (max-width: 767px) {
    .sidebar-hidden { display: none !important; }
    .main-hidden { display: none !important; }
  }
`;

export default function Chat({ onClose }) {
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

  // Dedup + last message time অনুসৰি sort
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

  const loadAllUsers = async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url')
      .neq('id', user.id)
      .limit(50)
    if (!error) setAllUsers(data)
  }

  useEffect(() => { if (showNewChatModal) loadAllUsers() }, [showNewChatModal])

  const startNewChat = async (targetUser) => {
    setShowNewChatModal(false)
    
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

  const fetchMessages = async (chatId) => {
    const { data, error } = await supabase
      .from('messages')
      .select('*, profiles(username, avatar_url)')
      .eq('chat_id', chatId)
      .order('created_at', { ascending: true })
    if (!error && data) {
      setMessages(data)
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
        setMessages(prev => {
          if (data.length !== prev.length) {
            scrollToBottom()
            return data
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
      alert("মেছেজ পঠিয়াবলৈ বিফল: " + error.message)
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
          alert("ৰেকৰ্ডিং অতি সৰু হৈছে। পুনৰ চেষ্টা কৰক।")
          return
        }
        await uploadVoiceNote(audioBlob, mimeType, ext)
      }

      mediaRecorderRef.current.start()
      setIsRecording(true)
    } catch (err) {
      alert("মাইক্ৰ'ফোন অনুমতি নাই বা উপলব্ধ নহয়।")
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
      content: 'Sending audio...', message_type: 'audio', 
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
        content: '🎤 Voice Note',
        media_url: mediaUrl,
        message_type: 'audio',
        is_read: false
      })
      if (dbError) throw new Error(dbError.message)
      
      setMessages(prev => prev.filter(m => m.id !== tempId))
      await fetchMessages(selectedChat.id)
      await fetchChats()
    } catch (err) {
      alert("ভইচ নোট পঠিয়াবলৈ বিফল: " + err.message)
      setMessages(prev => prev.filter(m => m.id !== tempId))
    }
  }

  const handleFileSelect = async (e) => {
    const file = e.target.files[0]
    if (!file || !selectedChat) return

    const maxSize = 10 * 1024 * 1024
    if (file.size > maxSize) {
      alert("ফাইল ১০ MB ৰ ভিতৰত হ'ব লাগিব।")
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
      alert("ফাইল পঠিয়াবলৈ বিফল: " + err.message)
      setMessages(prev => prev.filter(m => m.id !== tempId))
    } finally {
      setUploadingFile(false)
      e.target.value = null
    }
  }

  // ==========================================
  // নতুন: Keep toggle + Export
  // ==========================================

  const toggleKeep = async (msg) => {
    const newVal = !msg.is_kept
    const { error } = await supabase
      .from('messages')
      .update({ is_kept: newVal })
      .eq('id', msg.id)
    if (error) {
      alert("Failed: " + error.message)
      return
    }
    setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, is_kept: newVal } : m))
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

    const text = `Chat with ${selectedChat.displayName}\nExported: ${new Date().toLocaleString()}\n\n${lines.join('\n')}`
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
        {/* চেট লিষ্ট */}
        <div className={`chat-sidebar ${selectedChat ? 'sidebar-hidden' : ''}`}>
           <div className="chat-header">
              <h3 style={{ margin: 0, flex: 1 }}>Chats</h3>
              <button onClick={() => setShowNewChatModal(true)} style={{ background: '#4CAF50', border: 'none', color: 'white', padding: '8px 12px', borderRadius: 4, cursor: 'pointer', fontWeight: 'bold', marginRight: 10 }}>+ New</button>
              <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', fontSize: 16 }}>Close</button>
           </div>
           <div style={{ flex: 1, overflowY: 'auto' }}>
             {loading ? <p style={{ padding: 15, textAlign: 'center' }}>Loading...</p> : chats.length === 0 ? <p style={{ padding: 15, textAlign: 'center', color: '#666' }}>No chats yet.</p> : 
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

        {/* মেইন চেট ৱিণ্ডো */}
        <div className={`chat-main ${!selectedChat ? 'main-hidden' : ''}`}>
           {!selectedChat ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>Select a chat</div>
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
                    {/* নতুন: Export বুটাম */}
                    <button
                      onClick={exportChat}
                      title="Export chat as .txt"
                      style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: 'white', padding: '6px 10px', borderRadius: 4, cursor: 'pointer', fontSize: 14 }}
                    >
                      ⬇️
                    </button>
                 </div>

                 <div className="chat-messages">
                    {messages.map(msg => {
                      const isMe = msg.sender_id === user.id;
                      return (
                        <div key={msg.id} className={`chat-bubble ${isMe ? 'chat-bubble-me' : 'chat-bubble-other'}`}>
                           {/* নতুন: Keep বুটাম */}
                           <button
                             className="keep-btn"
                             onClick={() => toggleKeep(msg)}
                             title={msg.is_kept ? 'Kept forever' : 'Keep this message'}
                           >
                             {msg.is_kept ? '📌' : '📍'}
                           </button>

                           {msg.message_type === 'audio' && msg.media_url ? (
                             <audio controls src={msg.media_url} style={{ width: '220px', height: 40 }} preload="none" />
                           ) : msg.message_type === 'image' && msg.media_url ? (
                             <img 
                              src={msg.media_url} 
                              alt={msg.content} 
                              style={{ maxWidth: '220px', borderRadius: 8, display: 'block' }}
                              onError={(e) => { e.target.style.display = 'none' }}
                            />
                           ) : (msg.message_type === 'document' || msg.message_type === 'video') && msg.media_url ? (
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
                             {new Date(msg.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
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
                      placeholder="Message..." 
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
                <h3 style={{ margin: 0 }}>New Chat</h3>
                <button onClick={() => setShowNewChatModal(false)} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer' }}>X</button>
              </div>
              <input type="text" placeholder="Search users..." value={userSearch} onChange={(e) => setUserSearch(e.target.value)} style={{ width: '100%', padding: 12, marginBottom: 15, borderRadius: 8, border: '1px solid #ccc', fontSize: 16 }} />
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {allUsers.filter(u => u.username?.toLowerCase().includes(userSearch.toLowerCase()) || u.full_name?.toLowerCase().includes(userSearch.toLowerCase())).map(u => (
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
      </div>
    </>
  )
}