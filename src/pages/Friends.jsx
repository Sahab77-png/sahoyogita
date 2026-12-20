import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useTranslation } from 'react-i18next'
import { FRIENDSHIP_POLICY, getIntent } from '../lib/friendshipPolicy'

export default function Friends({ onClose, onOpenChat, initialAction }) {
  const { user } = useAuth()
  const { t } = useTranslation()

  const [tab, setTab] = useState('friends')
  const [friends, setFriends] = useState([])
  const [incoming, setIncoming] = useState([])
  const [outgoing, setOutgoing] = useState([])
  const [loading, setLoading] = useState(true)
  const [showPolicy, setShowPolicy] = useState(false)

  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)

  const [intentModalFor, setIntentModalFor] = useState(null)
  const [pickedIntent, setPickedIntent] = useState('joy')
  const [note, setNote] = useState('')

  const fetchAll = async () => {
    setLoading(true)
    const { data } = await supabase
      .from('friendships')
      .select('*')
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)

    if (data) {
      const otherIds = data.map(f => f.requester_id === user.id ? f.addressee_id : f.requester_id)
      const uniqueIds = [...new Set(otherIds)]

      const profilesMap = {}
      if (uniqueIds.length > 0) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, username, full_name, avatar_url')
          .in('id', uniqueIds)
        profs?.forEach(p => { profilesMap[p.id] = p })
      }

      const F = [], I = [], O = []
      data.forEach(f => {
        const isReq = f.requester_id === user.id
        const otherId = isReq ? f.addressee_id : f.requester_id
        const other = profilesMap[otherId] || { id: otherId, username: 'unknown', full_name: 'User' }
        const entry = { ...f, other }
        if (f.status === 'accepted') F.push(entry)
        else if (f.status === 'pending' && isReq) O.push(entry)
        else if (f.status === 'pending' && !isReq) I.push(entry)
      })

      setFriends(F.sort((a, b) => new Date(b.accepted_at || b.created_at) - new Date(a.accepted_at || a.created_at)))
      setIncoming(I)
      setOutgoing(O)
    }
    setLoading(false)
  }

  useEffect(() => { fetchAll() }, [])

  // Opened from UserDetailsModal "Add Friend"
  useEffect(() => {
    if (initialAction?.user) {
      setTab('discover')
      setSearch(initialAction.user.username || '')
      // directly open intent picker for that user
      setPickedIntent('joy')
      setNote('')
      setIntentModalFor(initialAction.user)
    }
  }, [initialAction])

  const doSearch = async () => {
    const q = search.trim()
    if (!q) { setSearchResults([]); return }
    setSearching(true)
    const { data } = await supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url')
      .neq('id', user.id)
      .or(`username.ilike.%${q}%,full_name.ilike.%${q}%`)
      .limit(20)
    setSearchResults(data || [])
    setSearching(false)
  }

  useEffect(() => {
    const timer = setTimeout(doSearch, 400)
    return () => clearTimeout(timer)
  }, [search])

  const existingStatus = (otherId) => {
    const f = friends.find(x => x.other.id === otherId)
    if (f) return { kind: 'friend', f }
    const i = incoming.find(x => x.other.id === otherId)
    if (i) return { kind: 'incoming', f: i }
    const o = outgoing.find(x => x.other.id === otherId)
    if (o) return { kind: 'outgoing', f: o }
    return null
  }

  const openIntentPicker = (targetUser) => {
    setPickedIntent('joy')
    setNote('')
    setIntentModalFor(targetUser)
  }

  const sendRequest = async () => {
    if (!intentModalFor) return

    // Enforce max friends limit (only count accepted + outgoing)
    if (friends.length >= FRIENDSHIP_POLICY.maxFriends) {
      alert(t('friend_limit_reached', `You can have at most ${FRIENDSHIP_POLICY.maxFriends} friends.`))
      return
    }

    const { error } = await supabase.from('friendships').insert({
      requester_id: user.id,
      addressee_id: intentModalFor.id,
      intent: pickedIntent,
      note: note.trim() || null,
      requester_pledge: true,
      status: 'pending',
    })
    if (error) {
      if (error.code === '23505') alert(t('friend_already_exists', 'Friendship already exists'))
      else alert(error.message)
      return
    }
    setIntentModalFor(null)
    fetchAll()
  }

  const acceptRequest = async (f) => {
    const intent = getIntent(f.intent)
    const principlesText = FRIENDSHIP_POLICY.principles.map(p => `• ${p.emoji} ${p.en}`).join('\n')
    const ok = confirm(
      `${t('accept_confirm', 'Accept friend request from')} ${f.other.full_name || f.other.username}?\n\n` +
      `${intent.emoji} ${intent.en}\n\n` +
      `${t('pledge_accept', 'By accepting, you agree to the Sahoyogita Friendship Policy:')}\n` +
      principlesText
    )
    if (!ok) return

    const { error } = await supabase
      .from('friendships')
      .update({ status: 'accepted', addressee_pledge: true, accepted_at: new Date().toISOString() })
      .eq('id', f.id)
    if (error) return alert(error.message)
    fetchAll()
  }

  const declineRequest = async (f) => {
    if (!confirm(`${t('confirm_decline', 'Decline friend request from')} ${f.other.full_name || f.other.username}?`)) return
    const { error } = await supabase.from('friendships').delete().eq('id', f.id)
    if (error) return alert(error.message)
    fetchAll()
  }

  const cancelOutgoing = async (f) => {
    if (!confirm(t('confirm_cancel_request', 'Cancel this friend request?'))) return
    const { error } = await supabase.from('friendships').delete().eq('id', f.id)
    if (error) return alert(error.message)
    fetchAll()
  }

  const removeFriend = async (f) => {
    if (!confirm(`${t('confirm_remove_friend', 'Remove')} ${f.other.full_name || f.other.username}?`)) return
    const { error } = await supabase.from('friendships').delete().eq('id', f.id)
    if (error) return alert(error.message)
    fetchAll()
  }

  const openChatWith = (other) => {
    onClose?.()
    onOpenChat?.({
      id: other.id,
      username: other.username,
      full_name: other.full_name,
      avatar_url: other.avatar_url,
    })
  }

  const Avatar = ({ u }) => u?.avatar_url
    ? <img src={u.avatar_url} alt="" style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover' }} />
    : <div style={{ width: 44, height: 44, borderRadius: '50%', background: '#4CAF50', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>{(u?.username?.[0] || 'U').toUpperCase()}</div>

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>{t('friends', 'Friends')}</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setShowPolicy(!showPolicy)} style={{ background: '#f0f0f0', border: 'none', padding: '6px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 13 }}>
            📜 {t('policy', 'Policy')}
          </button>
          <button onClick={onClose} style={{ background: 'none', border: '1px solid #ccc', padding: '6px 12px', borderRadius: 6, cursor: 'pointer' }}>
            {t('close', 'Close')}
          </button>
        </div>
      </div>

      {showPolicy && (
        <div style={{ background: '#f0f7ff', border: '1px solid #b3d9ff', borderRadius: 10, padding: 14, marginBottom: 14 }}>
          <div style={{ fontWeight: 'bold', marginBottom: 8 }}>
            📜 {FRIENDSHIP_POLICY.name} v{FRIENDSHIP_POLICY.version}
          </div>
          {FRIENDSHIP_POLICY.principles.map(p => (
            <div key={p.id} style={{ display: 'flex', gap: 8, padding: '4px 0', fontSize: 13 }}>
              <span>{p.emoji}</span>
              <div>
                <div style={{ fontWeight: 'bold' }}>{p.en}</div>
                <div style={{ color: '#555', fontSize: 12 }}>{p.desc_en}</div>
              </div>
            </div>
          ))}
          <div style={{ marginTop: 8, fontSize: 11, color: '#666' }}>
            {t('max_friends_note', `Max ${FRIENDSHIP_POLICY.maxFriends} friends — meaningful connections, not followers.`)}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', borderBottom: '2px solid #eee', marginBottom: 14 }}>
        {[
          { id: 'friends', label: `👥 ${t('friends', 'Friends')} (${friends.length})` },
          { id: 'requests', label: `📩 ${t('requests', 'Requests')}${incoming.length ? ` (${incoming.length})` : ''}` },
          { id: 'discover', label: `🔎 ${t('discover', 'Discover')}` },
        ].map(x => (
          <button
            key={x.id}
            onClick={() => setTab(x.id)}
            style={{
              flex: 1, padding: '10px 8px', background: 'none', border: 'none',
              borderBottom: tab === x.id ? '2px solid #1976D2' : '2px solid transparent',
              cursor: 'pointer', fontWeight: tab === x.id ? 'bold' : 'normal',
              color: tab === x.id ? '#1976D2' : '#555', marginBottom: -2,
            }}
          >
            {x.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p style={{ textAlign: 'center', color: '#888' }}>{t('loading', 'Loading...')}</p>
      ) : tab === 'friends' ? (
        <div>
          {friends.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 30, color: '#888' }}>
              {t('no_friends', 'No friends yet. Go to Discover to add.')}
            </div>
          ) : friends.map(f => {
            const intent = getIntent(f.intent)
            return (
              <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, borderBottom: '1px solid #f0f0f0' }}>
                <Avatar u={f.other} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 'bold' }}>{f.other.full_name || f.other.username}</div>
                  <div style={{ fontSize: 12, color: '#888' }}>
                    @{f.other.username} · {intent.emoji} {intent.en}
                  </div>
                </div>
                <button onClick={() => openChatWith(f.other)} style={{ background: '#1976D2', color: 'white', border: 'none', padding: '6px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 13 }}>
                  💬 {t('chat', 'Chat')}
                </button>
                <button onClick={() => removeFriend(f)} style={{ background: 'none', border: '1px solid #ddd', color: '#999', padding: '6px 8px', borderRadius: 6, cursor: 'pointer', fontSize: 13 }}>
                  ✕
                </button>
              </div>
            )
          })}
        </div>
      ) : tab === 'requests' ? (
        <div>
          <div style={{ fontWeight: 'bold', marginBottom: 6, marginTop: 6 }}>
            📥 {t('incoming', 'Incoming')} ({incoming.length})
          </div>
          {incoming.length === 0 ? (
            <div style={{ color: '#888', padding: 8, fontSize: 13 }}>{t('no_incoming', 'No incoming requests')}</div>
          ) : incoming.map(f => {
            const intent = getIntent(f.intent)
            return (
              <div key={f.id} style={{ padding: 12, border: '1px solid #eee', borderRadius: 8, marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Avatar u={f.other} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 'bold' }}>{f.other.full_name || f.other.username}</div>
                    <div style={{ fontSize: 12, color: '#888' }}>@{f.other.username}</div>
                    <div style={{ fontSize: 12, color: '#1976D2', marginTop: 2 }}>
                      {intent.emoji} {intent.en}
                    </div>
                  </div>
                </div>
                {f.note && (
                  <div style={{ marginTop: 8, padding: 8, background: '#fafafa', borderRadius: 6, fontSize: 13, color: '#444', fontStyle: 'italic' }}>
                    “{f.note}”
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button onClick={() => acceptRequest(f)} style={{ flex: 1, padding: 8, background: '#4CAF50', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 'bold' }}>
                    ✅ {t('accept', 'Accept')}
                  </button>
                  <button onClick={() => declineRequest(f)} style={{ flex: 1, padding: 8, background: '#f0f0f0', color: '#555', border: '1px solid #ddd', borderRadius: 6, cursor: 'pointer' }}>
                    ❌ {t('decline', 'Decline')}
                  </button>
                </div>
              </div>
            )
          })}

          <div style={{ fontWeight: 'bold', marginBottom: 6, marginTop: 16 }}>
            📤 {t('outgoing', 'Outgoing')} ({outgoing.length})
          </div>
          {outgoing.length === 0 ? (
            <div style={{ color: '#888', padding: 8, fontSize: 13 }}>{t('no_outgoing', 'No outgoing requests')}</div>
          ) : outgoing.map(f => {
            const intent = getIntent(f.intent)
            return (
              <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, border: '1px solid #eee', borderRadius: 8, marginBottom: 8 }}>
                <Avatar u={f.other} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 'bold' }}>{f.other.full_name || f.other.username}</div>
                  <div style={{ fontSize: 12, color: '#888' }}>
                    @{f.other.username} · {intent.emoji} {intent.en}
                  </div>
                </div>
                <button onClick={() => cancelOutgoing(f)} style={{ background: 'none', border: '1px solid #ddd', color: '#999', padding: '6px 10px', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>
                  {t('cancel', 'Cancel')}
                </button>
              </div>
            )
          })}
        </div>
      ) : (
        <div>
          <input
            type="text"
            placeholder={t('search_users_ph', 'Search by username or name...')}
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width: '100%', padding: 12, borderRadius: 8, border: '1px solid #ccc', fontSize: 15, marginBottom: 12 }}
          />
          {searching ? (
            <p style={{ color: '#888', textAlign: 'center' }}>{t('loading', 'Loading...')}</p>
          ) : searchResults.length === 0 && search.trim() ? (
            <p style={{ color: '#888', textAlign: 'center' }}>{t('no_users', 'No users found')}</p>
          ) : searchResults.map(u => {
            const st = existingStatus(u.id)
            return (
              <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, borderBottom: '1px solid #f0f0f0' }}>
                <Avatar u={u} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 'bold' }}>{u.full_name || u.username}</div>
                  <div style={{ fontSize: 12, color: '#888' }}>@{u.username}</div>
                </div>
                {st ? (
                  st.kind === 'friend' ? (
                    <span style={{ fontSize: 12, color: '#4CAF50', fontWeight: 'bold' }}>✅ {t('friends', 'Friends')}</span>
                  ) : st.kind === 'outgoing' ? (
                    <span style={{ fontSize: 12, color: '#888' }}>⏳ {t('sent', 'Sent')}</span>
                  ) : (
                    <button onClick={() => setTab('requests')} style={{ fontSize: 12, padding: '6px 12px', background: '#FF9800', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer' }}>
                      📩 {t('view_request', 'View')}
                    </button>
                  )
                ) : (
                  <button onClick={() => openIntentPicker(u)} style={{ background: '#1976D2', color: 'white', border: 'none', padding: '6px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 13 }}>
                    ➕ {t('add_friend', 'Add Friend')}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      {intentModalFor && (
        <div onClick={() => setIntentModalFor(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1500, padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: 'white', borderRadius: 14, maxWidth: 400, width: '100%', padding: 20, maxHeight: '85vh', overflowY: 'auto' }}>
            <div style={{ fontWeight: 'bold', fontSize: 17, marginBottom: 4 }}>
              {t('send_friend_request', 'Send Friend Request')}
            </div>
            <div style={{ fontSize: 13, color: '#666', marginBottom: 14 }}>
              {intentModalFor.full_name || intentModalFor.username} (@{intentModalFor.username})
            </div>

            <div style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 8 }}>
              {t('purpose', 'Purpose of this connection')}
            </div>
            {FRIENDSHIP_POLICY.intents.map(i => (
              <div
                key={i.id}
                onClick={() => setPickedIntent(i.id)}
                style={{
                  display: 'flex', gap: 10, alignItems: 'center',
                  padding: 12, border: pickedIntent === i.id ? '2px solid #1976D2' : '1px solid #ddd',
                  borderRadius: 8, marginBottom: 6, cursor: 'pointer',
                  background: pickedIntent === i.id ? '#e3f2fd' : 'white',
                }}
              >
                <div style={{ fontSize: 22 }}>{i.emoji}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 'bold', fontSize: 14 }}>{i.en}</div>
                  <div style={{ fontSize: 12, color: '#666' }}>{i.desc_en}</div>
                </div>
              </div>
            ))}

            <textarea
              placeholder={t('note_ph', 'Optional: a short note (why do you want to connect?)')}
              value={note}
              onChange={e => setNote(e.target.value)}
              rows={2}
              style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #ccc', fontSize: 14, marginTop: 10, marginBottom: 6, fontFamily: 'inherit', boxSizing: 'border-box' }}
            />

            <div style={{ fontSize: 11, color: '#888', marginBottom: 12, padding: 8, background: '#f8f8f8', borderRadius: 6 }}>
              🤝 {t('pledge_note', 'By sending, you agree to our Friendship Policy: dignity first, unpolluted info, noiseless knowledge.')}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => setIntentModalFor(null)} style={{ flex: 1, padding: 10, background: '#f0f0f0', border: 'none', borderRadius: 8, cursor: 'pointer' }}>
                {t('cancel', 'Cancel')}
              </button>
              <button onClick={sendRequest} style={{ flex: 1, padding: 10, background: '#1976D2', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 'bold' }}>
                📨 {t('send_request', 'Send Request')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}