import { useEffect, useState, useRef } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useTranslation } from 'react-i18next'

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

  const messagesEndRef = useRef(null)

  // ১. চেট লিষ্ট লোড কৰা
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
          
          const { data: otherUser } = await supabase
            .from('chat_participants')
            .select('profiles(username, full_name)')
            .eq('chat_id', item.chat_id)
            .neq('user_id', user.id)
            .single()
            
          return { 
            ...item.chats, 
            displayName: otherUser?.profiles?.full_name || otherUser?.profiles?.username || 'User Chat' 
          } 
       }))
       setChats(formattedChats)
    }
    setLoading(false)
  }

  useEffect(() => {
    fetchChats()
  }, [])

  // ২. গোটেই ইউজাৰছক লোড কৰা
  const loadAllUsers = async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url')
      .neq('id', user.id)
      .limit(50)
    if (!error) setAllUsers(data)
  }

  useEffect(() => {
    if (showNewChatModal) loadAllUsers()
  }, [showNewChatModal])

  // ৩. নতুন চেট আৰম্ভ কৰা (সম্পূৰ্ণ ঠিক কৰা হৈছে)
  const startNewChat = async (targetUser) => {
    setShowNewChatModal(false)

    // চেট আইডি ফ্ৰণ্টএণ্ডতে বনাই লোৱা হৈছে, যাতে RLS এ বাধা নিদিয়ে
    const newChatId = crypto.randomUUID();

    // চেট ৰুম বনোৱা
    const { error: chatError } = await supabase
      .from('chats')
      .insert({ id: newChatId, is_group: false })

    if (chatError) {
      console.error("Chat Error:", chatError);
      alert("Error creating chat: " + chatError.message)
      return
    }

    // দুয়োজন ইউজাৰক চেটত যোগ কৰা
    const { error: participantError } = await supabase.from('chat_participants').insert([
      { chat_id: newChatId, user_id: user.id },
      { chat_id: newChatId, user_id: targetUser.id }
    ])

    if (participantError) {
      console.error("Participant Error:", participantError);
      alert("Error adding participants: " + participantError.message)
      return
    }

    // চেট লিষ্ট ৰিফ্ৰেছ কৰি নতুন চেটটো খোলা
    await fetchChats()
    setSelectedChat({ id: newChatId, displayName: targetUser.full_name || targetUser.username })
  }

  // ৪. মেছেজ লোড কৰা
  const fetchMessages = async (chatId) => {
    const { data, error } = await supabase
      .from('messages')
      .select('*, profiles(username, avatar_url)')
      .eq('chat_id', chatId)
      .order('created_at', { ascending: true })
    
    if (!error) setMessages(data)
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
  }

  // ৫. ৰিয়েল-টাইম ছাবস্ক্ৰিপশন
  useEffect(() => {
    if (!selectedChat) return;
    fetchMessages(selectedChat.id)

    const channel = supabase.channel(`public:messages:chat_id=eq.${selectedChat.id}`)
      .on('postgres_changes', { 
        event: 'INSERT', 
        schema: 'public', 
        table: 'messages',
        filter: `chat_id=eq.${selectedChat.id}`
      }, payload => {
        supabase.from('messages').select('*, profiles(username, avatar_url)').eq('id', payload.new.id).single()
          .then(({ data }) => {
             if (data) setMessages(prev => [...prev, data])
             setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
          })
      })
      .subscribe()

    return () => supabase.removeChannel(channel)
  }, [selectedChat])

  // ৬. মেছেজ পঠিওৱা
  const sendMessage = async (e) => {
    e.preventDefault()
    if (!newMessage.trim() || !selectedChat) return
    const msg = newMessage.trim()
    setNewMessage('')
    await supabase.from('messages').insert({
      chat_id: selectedChat.id,
      sender_id: user.id,
      content: msg
    })
  }

  return (
    <div style={{ display: 'flex', height: '100vh', maxWidth: 800, margin: '0 auto', background: '#fff', position: 'relative' }}>
      
      {/* বাওঁফালৰ চেট লিষ্ট */}
      <div style={{ width: '35%', borderRight: '1px solid #eee', display: selectedChat ? 'none' : 'block' }}>
         <div style={{ padding: 15, background: '#0D47A1', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Chats</h3>
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => setShowNewChatModal(true)} style={{ background: '#4CAF50', border: 'none', color: 'white', padding: '5px 10px', borderRadius: 4, cursor: 'pointer', fontWeight: 'bold' }}>+ New</button>
              <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}>Close</button>
            </div>
         </div>
         {loading ? <p style={{ padding: 10 }}>Loading...</p> : chats.length === 0 ? <p style={{ padding: 10 }}>No chats yet. Click "+ New" to start.</p> : 
           chats.map(chat => (
             <div key={chat.id} onClick={() => setSelectedChat(chat)} style={{ padding: 15, borderBottom: '1px solid #eee', cursor: 'pointer', background: selectedChat?.id === chat.id ? '#f0f0f0' : 'transparent' }}>
               <strong>{chat.displayName}</strong>
             </div>
           ))
         }
      </div>

      {/* ডান দিকৰ চেট উইণ্ডো */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', display: selectedChat ? 'flex' : 'none' }}>
         {!selectedChat ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
               Select a chat or start a new one
            </div>
         ) : (
            <>
               <div style={{ padding: 15, background: '#f5f5f5', borderBottom: '1px solid #ddd', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button onClick={() => setSelectedChat(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20 }}>←</button>
                  <strong>{selectedChat.displayName}</strong>
               </div>

               <div style={{ flex: 1, padding: 15, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {messages.map(msg => {
                    const isMe = msg.sender_id === user.id;
                    return (
                      <div key={msg.id} style={{ alignSelf: isMe ? 'flex-end' : 'flex-start', maxWidth: '70%' }}>
                         <div style={{ background: isMe ? '#4CAF50' : '#f0f0f0', color: isMe ? 'white' : 'black', padding: '8px 12px', borderRadius: 12, borderBottomRightRadius: isMe ? 0 : 12, borderBottomLeftRadius: !isMe ? 0 : 12 }}>
                           {msg.content}
                         </div>
                         <div style={{ fontSize: 10, color: '#999', textAlign: isMe ? 'right' : 'left', marginTop: 2 }}>
                           {new Date(msg.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                         </div>
                      </div>
                    )
                  })}
                  <div ref={messagesEndRef} />
               </div>

               <form onSubmit={sendMessage} style={{ padding: 15, borderTop: '1px solid #ddd', display: 'flex', gap: 10 }}>
                  <input type="text" value={newMessage} onChange={(e) => setNewMessage(e.target.value)} placeholder="Type a message..." style={{ flex: 1, padding: 10, borderRadius: 20, border: '1px solid #ccc' }} />
                  <button type="submit" style={{ background: '#0D47A1', color: 'white', border: 'none', borderRadius: 20, padding: '0 20px', cursor: 'pointer' }}>Send</button>
               </form>
            </>
         )}
      </div>

      {/* নতুন চেট বাছনি কৰাৰ মডেল */}
      {showNewChatModal && (
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
          <div style={{ background: 'white', width: '80%', maxWidth: 400, borderRadius: 8, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 15 }}>
              <h3 style={{ margin: 0 }}>New Chat</h3>
              <button onClick={() => setShowNewChatModal(false)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>X</button>
            </div>
            <input type="text" placeholder="Search users..." value={userSearch} onChange={(e) => setUserSearch(e.target.value)} style={{ width: '100%', padding: 10, marginBottom: 10, borderRadius: 4, border: '1px solid #ccc' }} />
            
            <div style={{ maxHeight: 300, overflowY: 'auto' }}>
              {allUsers.filter(u => u.username?.toLowerCase().includes(userSearch.toLowerCase()) || u.full_name?.toLowerCase().includes(userSearch.toLowerCase())).map(u => (
                <div key={u.id} onClick={() => startNewChat(u)} style={{ padding: 10, borderBottom: '1px solid #eee', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}>
                  {u.avatar_url ? <img src={u.avatar_url} style={{ width: 30, height: 30, borderRadius: '50%' }} /> : <div style={{ width: 30, height: 30, borderRadius: '50%', background: '#4CAF50', color: 'white', textAlign: 'center', lineHeight: '30px' }}>{u.username?.[0]?.toUpperCase()}</div>}
                  <div>
                    <div style={{ fontWeight: 'bold' }}>{u.full_name || u.username}</div>
                    <div style={{ fontSize: 12, color: '#666' }}>@{u.username}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}