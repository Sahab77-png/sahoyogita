import { useState, useEffect } from 'react'
import { supabase } from './lib/supabaseClient'
import { AuthProvider, useAuth } from './context/AuthContext'
import Login from './pages/Login'
import Feed from './pages/Feed'
import Profile from './pages/Profile'
import Chat from './pages/Chat'
import Friends from './pages/Friends'
import WelcomeSplash from './components/WelcomeSplash'
import { useTranslation } from 'react-i18next'

function AppContent() {
  const { user, loading } = useAuth()
  const { t } = useTranslation()
  const [showProfile, setShowProfile] = useState(false)
  const [showChat, setShowChat] = useState(false)
  const [showFriends, setShowFriends] = useState(false)
  const [chatTargetUser, setChatTargetUser] = useState(null)
  const [friendsInitialAction, setFriendsInitialAction] = useState(null)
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

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 50 }}>
        {t('loading', 'Loading...')}
      </div>
    )
  }

  if (isRecovering) {
    return <Login setIsRecovering={setIsRecovering} initialView="forgot_reset" />
  }

  if (!user) {
    return <Login setIsRecovering={setIsRecovering} initialView="login" />
  }

  const handleOpenChat = (targetUser) => {
    setChatTargetUser(targetUser || null)
    setShowChat(true)
  }

  const handleCloseChat = () => {
    setShowChat(false)
    setChatTargetUser(null)
  }

  const handleOpenFriends = (initialAction) => {
    setFriendsInitialAction(initialAction || null)
    setShowFriends(true)
  }

  const handleCloseFriends = () => {
    setShowFriends(false)
    setFriendsInitialAction(null)
  }

  if (showChat) {
    return <Chat onClose={handleCloseChat} targetUser={chatTargetUser} />
  }

  if (showFriends) {
    return (
      <Friends
        onClose={handleCloseFriends}
        onOpenChat={handleOpenChat}
        initialAction={friendsInitialAction}
      />
    )
  }

  if (showProfile) {
    return <Profile onClose={() => setShowProfile(false)} />
  }

  return (
    <Feed
      onOpenProfile={() => setShowProfile(true)}
      onOpenChat={handleOpenChat}
      onOpenFriends={handleOpenFriends}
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