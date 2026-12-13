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
  const messagesEndRef = useRef(null)

  // ১. ইউজাৰৰ চেট লিস্ট লোড কৰক
  const fetchChats = async () => {
    setLoading(true)
    // এখানে chat_participants থেকে chats বের করা হচ্ছে (সহজ রাখার জন্য)
    const { data, error } = await supabase
      .from('chat_participants')
      .select(`
        chat_id,
        chats ( id, name, is_group ),
        profiles:user_id ( id, username, full_name, avatar_url )
      `)
      .eq('user_id', user.id)

    if (!error) {
       // ১-অন-১ চেটে অন্য ইউজারের নাম দেখানোর জন্য লজিক
       const formattedChats = data.map(item => {
          // যদি গ্রুপ চেট হয়
          if (item.chats.is_group) return { ...item.chats, displayName: item.chats.name }
          // যদি ১-অন-১ চেট হয়, তবে অন্য ইউজারের প্রোফাইল বের করি (আপাতত সরলীকরণ)
          return { ...item.chats, displayName: 'User Chat' } 
       })
       setChats(formattedChats)
    }
    setLoading(false)
  }

  useEffect(() => {
    fetchChats()
  }, [])

  // ২. নির্দিষ্ট চেটৰ মেছেজ লোড কৰক
  const fetchMessages = async (chatId) => {
    const { data, error } = await supabase
      .from('messages')
      .select('*, profiles(username, avatar_url)')
      .eq('chat_id', chatId)
      .order('created_at', { ascending: true })
    
    if (!error) setMessages(data)
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
  }

  // ৩. ৰিয়েল-টাইম ছাবস্ক্ৰিপশন (লাইভ মেছেজ)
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
        // নতুন মেছেজ আসলে লিস্টে যোগ করি
        supabase.from('messages').select('*, profiles(username, avatar_url)').eq('id', payload.new.id).single()
          .then(({ data }) => {
             if (data) setMessages(prev => [...prev, data])
             setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
          })
      })
      .subscribe()

    return () => supabase.removeChannel(channel)
  }, [selectedChat])

  // ৪. মেছেজ পাঠানো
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

  // ৫. নতুন চেট শুরু করার ফাংশন (ভবিষ্যতে Profile থেকে কল করা যাবে)
  // window.startNewChat(otherUserId) বানিয়ে রাখছি

  return (
    <div style={{ display: 'flex', height: '100vh', maxWidth: 800, margin: '0 auto', background: '#fff' }}>
      {/* বাম দিকের চেট লিস্ট (Sidebar) */}
      <div style={{ width: '35%', borderRight: '1px solid #eee', display: selectedChat ? 'none' : 'block', md: { display: 'block' } }}>
         <div style={{ padding: 15, background: '#0D47A1', color: 'white', display: 'flex', justifyContent: 'space-between' }}>
            <h3>Chats</h3>
            <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}>Close</button>
         </div>
         {loading ? <p style={{ padding: 10 }}>Loading...</p> : chats.length === 0 ? <p style={{ padding: 10 }}>No chats yet.</p> : 
           chats.map(chat => (
             <div 
               key={chat.id} 
               onClick={() => setSelectedChat(chat)}
               style={{ padding: 15, borderBottom: '1px solid #eee', cursor: 'pointer', background: selectedChat?.id === chat.id ? '#f0f0f0' : 'transparent' }}
             >
               <strong>{chat.displayName}</strong>
             </div>
           ))
         }
      </div>

      {/* ডান দিকের চেট উইন্ডো (Main Window) */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', display: selectedChat ? 'flex' : 'none', md: { display: 'flex' } }}>
         {!selectedChat ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
               Select a chat to start messaging
            </div>
         ) : (
            <>
               {/* চেট হেডার */}
               <div style={{ padding: 15, background: '#f5f5f5', borderBottom: '1px solid #ddd', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button onClick={() => setSelectedChat(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'md:none' }}>←</button>
                  <strong>{selectedChat.displayName}</strong>
               </div>

               {/* মেছেজ এরিয়া */}
               <div style={{ flex: 1, padding: 15, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {messages.map(msg => {
                    const isMe = msg.sender_id === user.id;
                    return (
                      <div key={msg.id} style={{ alignSelf: isMe ? 'flex-end' : 'flex-start', maxWidth: '70%' }}>
                         <div style={{ 
                           background: isMe ? '#4CAF50' : '#f0f0f0', 
                           color: isMe ? 'white' : 'black',
                           padding: '8px 12px',
                           borderRadius: 12,
                           borderBottomRightRadius: isMe ? 0 : 12,
                           borderBottomLeftRadius: !isMe ? 0 : 12
                         }}>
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

               {/* মেছেজ লিখার ঘর */}
               <form onSubmit={sendMessage} style={{ padding: 15, borderTop: '1px solid #ddd', display: 'flex', gap: 10 }}>
                  <input 
                    type="text" 
                    value={newMessage} 
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Type a message..."
                    style={{ flex: 1, padding: 10, borderRadius: 20, border: '1px solid #ccc' }}
                  />
                  <button type="submit" style={{ background: '#0D47A1', color: 'white', border: 'none', borderRadius: 20, padding: '0 20px', cursor: 'pointer' }}>Send</button>
               </form>
            </>
         )}
      </div>
    </div>
  )
}