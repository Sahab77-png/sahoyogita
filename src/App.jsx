import { useState, useEffect } from 'react'
import { supabase } from './lib/supabaseClient'
import { AuthProvider, useAuth } from './context/AuthContext'
import Login from './pages/Login'
import Feed from './pages/Feed'
import Profile from './pages/Profile'
import Chat from './pages/Chat' // নতুন ইমপৰ্ট
import WelcomeSplash from './components/WelcomeSplash'

function AppContent() {
  const { user, loading } = useAuth()
  const [showProfile, setShowProfile] = useState(false)
  const [showChat, setShowChat] = useState(false) // নতুন ষ্টেট
  const [isRecovering, setIsRecovering] = useState(false)
  const [showSplash, setShowSplash] = useState(true) 

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecovering(true)
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  if (showSplash) {
    return <WelcomeSplash onFinish={() => setShowSplash(false)} />
  }

  if (loading) return <div style={{ textAlign: 'center', padding: 50 }}>Loading...</div>

  if (isRecovering) {
    return <Login setIsRecovering={setIsRecovering} initialView="forgot_reset" />
  }

  if (!user) {
    return <Login setIsRecovering={setIsRecovering} initialView="login" />
  }

  // ৩টা ষ্টেটৰ ওপৰত ভিত্তি কৰি পেজ দেখুওৱা হ'ব
  if (showChat) {
    return <Chat onClose={() => setShowChat(false)} />
  }

  if (showProfile) {
    return <Profile onClose={() => setShowProfile(false)} />
  }

  return (
    <Feed 
      onOpenProfile={() => setShowProfile(true)} 
      onOpenChat={() => setShowChat(true)} // Feed লৈ Chat ৰ বাবে প্ৰপ পঠোৱা হ'ল
    />
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}