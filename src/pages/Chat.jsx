import { useEffect, useState, useRef } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useTranslation } from 'react-i18next'

const chatStyles = `
  .chat-container { display: flex; height: 100dvh; width: 100vw; background: #fff; overflow: hidden; }
  .chat-sidebar { width: 100%; border-right: 1px solid #eee; display: flex; flex-direction: column; transition: transform 0.3s ease; }
  .chat-main { width: 100%; display: flex; flex-direction: column; background: #e5ddd5; transition: transform 0.3s ease; }
  .chat-header { padding: 15px; background: #0D47A1; color: white; display: flex; align-items: center; gap: 10px; z-index: 10; }
  .chat-messages { flex: 1; padding: 15px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
  .chat-bubble { max-width: 80%; padding: 10px 14px; border-radius: 15px; font-size: 15px; line-height: 1.4; word-wrap: break-word; }
  .chat-bubble-me { background: #dcf8c6; align-self: flex-end; border-bottom-right-radius: 2px; }
  .chat-bubble-other { background: #fff; align-self: flex-start; border-bottom-left-radius: 2px; }
  .chat-input-area { padding: 10px; background: #f0f0f0; display: flex; gap: 8px; align-items: center; }
  .chat-input { flex: 1; padding: 12px 15px; border-radius: 20px; border: 1px solid #ccc; outline: none; font-size: 16px; }
  .chat-send-btn { background: #0D47A1; color: white; border: none; border-radius: 50%; width: 45px; height: 45px; display: flex; justify-content: center; align-items: center; cursor: pointer; }
  .mic-btn { background: #4CAF50; color: white; border: none; border-radius: 50%; width: 45px; height: 45px; display: flex; justify-content: center; align-items: center; cursor: pointer; font-size: 20px; }
  .mic-btn.recording { background: red; animation: pulse 1s infinite; }
  @keyframes pulse { 0% { transform: scale(1); } 50% { transform: scale(1.1); } 100% { transform: scale(1); } }
  
  @media (min-width: 768px) {
    .chat-sidebar { width: 35%; }
    .chat-main { width: 65%; }
    .hide-mobile { display: flex !important; }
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

  // অডিঅ' ৰেকৰ্ডিং ষ্টেট
  const [isRecording, setIsRecording] = useState(false)
  const mediaRecorderRef = useRef(null)
  const audioChunksRef = useRef([])
  const messagesEndRef = useRef(null)

  const fetchChats = async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('chat_participants')
      .select(`
        chat_id,
        chats ( id, name, is_group ),
        profiles:user_id ( id, username, full_name, avatar_url )
      `)
      .eq('user_id', user.id)

    if (!error && data) {
       const formattedChats = await Promise.all(data.map(async (item) => {
          if (item.chats.is_group) return { ...item.chats, displayName: item.chats.name || 'Group Chat' }
          const { data: otherUser } = await supabase.from('chat_participants').select('profiles(username, full_name)').eq('chat_id', item.chat_id).neq('user_id', user.id).single()
          return { ...item.chats, displayName: otherUser?.profiles?.full_name || otherUser?.profiles?.username || 'User Chat' } 
       }))
       setChats(formattedChats)
    }
    setLoading(false)
  }

  useEffect(() => { fetchChats() }, [])

  const loadAllUsers = async () => {
    const { data, error } = await supabase.from('profiles').select('id, username, full_name, avatar_url').neq('id', user.id).limit(50)
    if (!error) setAllUsers(data)
  }

  useEffect(() => { if (showNewChatModal) loadAllUsers() }, [showNewChatModal])

  const startNewChat = async (targetUser) => {
    setShowNewChatModal(false)
    const newChatId = crypto.randomUUID();
    const { error: chatError } = await supabase.from('chats').insert({ id: newChatId, is_group: false })
    if (chatError) { alert("Error: " + chatError.message); return }
    await supabase.from('chat_participants').insert([{ chat_id: newChatId, user_id: user.id }, { chat_id: newChatId, user_id: targetUser.id }])
    await fetchChats()
    setSelectedChat({ id: newChatId, displayName: targetUser.full_name || targetUser.username })
  }

  const fetchMessages = async (chatId) => {
    const { data, error } = await supabase.from('messages').select('*, profiles(username, avatar_url)').eq('chat_id', chatId).order('created_at', { ascending: true })
    if (!error) setMessages(data)
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
  }

  useEffect(() => {
    if (!selectedChat) return;
    fetchMessages(selectedChat.id)
    const channel = supabase.channel(`public:messages:chat_id=eq.${selectedChat.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${selectedChat.id}` }, payload => {
        supabase.from('messages').select('*, profiles(username, avatar_url)').eq('id', payload.new.id).single().then(({ data }) => {
             if (data) setMessages(prev => [...prev, data])
             setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
          })
      }).subscribe()
    return () => supabase.removeChannel(channel)
  }, [selectedChat])

  const sendMessage = async (e) => {
    e.preventDefault()
    if (!newMessage.trim() || !selectedChat) return
    const msg = newMessage.trim()
    setNewMessage('')
    const tempId = crypto.randomUUID()
    setMessages(prev => [...prev, { id: tempId, chat_id: selectedChat.id, sender_id: user.id, content: msg, message_type: 'text', created_at: new Date().toISOString(), profiles: { username: user.user_metadata?.username || 'Me' } }])
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50)
    
    await supabase.from('messages').insert({ chat_id: selectedChat.id, sender_id: user.id, content: msg, message_type: 'text' })
  }

  // 🎙️ অডিঅ' ৰেকৰ্ডিং লজিক
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaRecorderRef.current = new MediaRecorder(stream)
      audioChunksRef.current = []

      mediaRecorderRef.current.ondataavailable = event => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data)
      }

      mediaRecorderRef.current.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
        stream.getTracks().forEach(track => track.stop()) // মাইক বন্ধ কৰা
        await uploadVoiceNote(audioBlob)
      }

      mediaRecorderRef.current.start()
      setIsRecording(true)
    } catch (err) {
      alert("Microphone access denied or not available.")
      console.error(err)
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
    }
  }

  const uploadVoiceNote = async (audioBlob) => {
    if (!selectedChat) return
    
    // অস্থায়ী মেছেজ দেখুওৱা
    const tempId = crypto.randomUUID()
    setMessages(prev => [...prev, { id: tempId, chat_id: selectedChat.id, sender_id: user.id, content: 'Sending audio...', message_type: 'audio', created_at: new Date().toISOString(), profiles: { username: user.user_metadata?.username || 'Me' } }])

    const fileName = `${user.id}/audio_${Date.now()}.webm`

    try {
      // ১. R2 লিংক লোৱা
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-r2-upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` },
        body: JSON.stringify({ fileName, fileType: 'audio/webm' })
      })
      const { url, error } = await res.json()
      if (error) throw new Error(error)

      // ২. R2 লৈ আপলোড
      await fetch(url, { method: 'PUT', body: audioBlob, headers: { 'Content-Type': 'audio/webm' } })

      // ৩. ডাটাবেছত ছেভ
      const mediaUrl = `${import.meta.env.VITE_R2_PUBLIC_URL}/${fileName}`
      await supabase.from('messages').insert({
        chat_id: selectedChat.id,
        sender_id: user.id,
        content: '🎤 Voice Note',
        media_url: mediaUrl,
        message_type: 'audio'
      })
    } catch (err) {
      alert("Failed to upload voice note: " + err.message)
      setMessages(prev => prev.filter(m => m.id !== tempId))
    }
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
                 <div key={chat.id} onClick={() => setSelectedChat(chat)} style={{ padding: 15, borderBottom: '1px solid #eee', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                   <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#4CAF50', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', marginRight: 15, fontWeight: 'bold' }}>{chat.displayName?.[0]?.toUpperCase()}</div>
                   <strong style={{ fontSize: 16 }}>{chat.displayName}</strong>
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
                    <strong style={{ fontSize: 18 }}>{selectedChat.displayName}</strong>
                 </div>

                 <div className="chat-messages">
                    {messages.map(msg => {
                      const isMe = msg.sender_id === user.id;
                      return (
                        <div key={msg.id} className={`chat-bubble ${isMe ? 'chat-bubble-me' : 'chat-bubble-other'}`}>
                           {msg.message_type === 'audio' && msg.media_url ? (
                             <audio controls src={msg.media_url} style={{ width: '200px', height: 40 }} />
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

                 {/* মেছেজ আৰু অডিঅ' ইনপুট */}
                 <form onSubmit={sendMessage} className="chat-input-area">
                    <input type="text" value={newMessage} onChange={(e) => setNewMessage(e.target.value)} placeholder="Message..." className="chat-input" />
                    
                    {newMessage.trim() ? (
                      <button type="submit" className="chat-send-btn">➤</button>
                    ) : (
                      <button 
                        type="button" 
                        className={`mic-btn ${isRecording ? 'recording' : ''}`} 
                        onClick={isRecording ? stopRecording : startRecording}
                      >
                        {isRecording ? '⏹️' : '🎤'}
                      </button>
                    )}
                 </form>
              </>
           )}
        </div>

        {/* নতুন চেট মডেল */}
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
                    {u.avatar_url ? <img src={u.avatar_url} style={{ width: 40, height: 40, borderRadius: '50%' }} /> : <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#4CAF50', color: 'white', textAlign: 'center', lineHeight: '40px', fontSize: 18, fontWeight: 'bold' }}>{u.username?.[0]?.toUpperCase()}</div>}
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