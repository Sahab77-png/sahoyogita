import { useState, useEffect } from 'react'
import { supabase } from './lib/supabaseClient'
import { AuthProvider, useAuth } from './context/AuthContext'
import Login from './pages/Login'
import Feed from './pages/Feed'
import Profile from './pages/Profile'
import WelcomeSplash from './components/WelcomeSplash' // নতুন ইমপৰ্ট

function AppContent() {
  const { user, loading } = useAuth()
  const [showProfile, setShowProfile] = useState(false)
  const [isRecovering, setIsRecovering] = useState(false)
  
  // নতুন: Splash Screen দেখুৱাবলৈ ষ্টেট
  const [showSplash, setShowSplash] = useState(true) 

  useEffect(() => {
    // যদি Supabase য়ে ৰিকভাৰী ইভেণ্ট দিয়ে, তেন্তে ষ্টেট ট্ৰু কৰক
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecovering(true)
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  // ১. যদি Splash Screen চলি আছে, তেন্তে সেয়া দেখুৱাওক (আগতে এপৰ লোডিং নোহোৱাকৈ)
  if (showSplash) {
    return <WelcomeSplash onFinish={() => setShowSplash(false)} />
  }

  // ২. ইয়াৰ পিছত এপৰ প্ৰকৃত লোডিং চেক কৰক
  if (loading) return <div style={{ textAlign: 'center', padding: 50 }}>Loading...</div>

  // ৩. যদি পাছৱৰ্ড ৰিছেট কৰি আছে, তেন্তে Login পেজতে ৰাখক
  if (isRecovering) {
    return <Login setIsRecovering={setIsRecovering} initialView="forgot_reset" />
  }

  // ৪. যদি লগইন কৰা নাই
  if (!user) {
    return <Login setIsRecovering={setIsRecovering} initialView="login" />
  }

  // ৫. নহ'লে Feed বা Profile দেখুৱাওক
  return showProfile ? (
    <Profile onClose={() => setShowProfile(false)} />
  ) : (
    <Feed onOpenProfile={() => setShowProfile(true)} />
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}