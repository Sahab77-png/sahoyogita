// ============================================================
// Sahoyogita Friendship Policy
// "Dignity first · Unpolluted information · Noiseless knowledge · Joy without harm"
// ============================================================

export const FRIENDSHIP_POLICY = {
  version: '1.0',
  name: 'Sahoyogita Friendship Policy',

  // Max accepted friends (meaningful circle, not followers)
  maxFriends: 200,

  // false = only accepted friends can message each other (default, policy-based)
  // true  = anyone can message anyone (soft / open messaging)
  allowNonFriendMessages: false,

  principles: [
    {
      id: 'dignity',
      emoji: '🕊️',
      en: 'Dignity first',
      as: 'প্ৰথমে মৰ্যাদা',
      desc_en: 'No post or message should hurt any person’s dignity.',
      desc_as: 'কোনো পোষ্ট বা মেছেজে যাতে ব্যক্তিৰ মৰ্যাদাৰ ক্ষতি নকৰে।',
    },
    {
      id: 'truth',
      emoji: '🔍',
      en: 'Unpolluted information',
      as: 'প্ৰদূষিত নোহোৱা তথ্য',
      desc_en: 'We share information we can stand behind.',
      desc_as: 'আমি সেই তথ্যহে শেয়াৰ কৰো যি সত্য বুলি থিয় দিব পাৰো।',
    },
    {
      id: 'clarity',
      emoji: '📖',
      en: 'Noiseless knowledge',
      as: 'শব্দহীন জ্ঞান',
      desc_en: 'Knowledge grows when it is clear and respectful.',
      desc_as: 'স্পষ্ট আৰু শ্ৰদ্ধাশীল জ্ঞানেহে জ্ঞান বঢ়ায়।',
    },
    {
      id: 'joy',
      emoji: '😊',
      en: 'Joy without harm',
      as: 'ক্ষতিহীন আনন্দ',
      desc_en: 'Humor is welcome, mockery is not.',
      desc_as: 'হাস্যৰস আদৰণীয়, বিদ্ৰূপ নহয়।',
    },
    {
      id: 'consent',
      emoji: '🤝',
      en: 'Consent-based friendship',
      as: 'সন্মতিভিত্তিক বন্ধুত্ব',
      desc_en: 'Friendship happens only when both say yes.',
      desc_as: 'বন্ধুত্ব তেতিয়াহে হয় যেতিয়া দুয়োজনে সন্মতি দিয়ে।',
    },
  ],

  intents: [
    {
      id: 'joy',
      emoji: '😊',
      en: 'Joy & Fun',
      as: 'আনন্দ আৰু হাঁহি',
      desc_en: 'Humor, entertainment, curiosity',
      desc_as: 'হাস্যৰস, বিনোদন, কৌতূহল',
    },
    {
      id: 'info',
      emoji: '📰',
      en: 'Information',
      as: 'তথ্য',
      desc_en: 'Verified news & updates',
      desc_as: 'সত্যতা পৰীক্ষিত তথ্য',
    },
    {
      id: 'knowledge',
      emoji: '📚',
      en: 'Knowledge',
      as: 'জ্ঞান',
      desc_en: 'Learning & insights',
      desc_as: 'শিক্ষা আৰু অন্তৰ্দৃষ্টি',
    },
    {
      id: 'support',
      emoji: '🤝',
      en: 'Mutual Support',
      as: 'পাৰস্পৰিক সহায়',
      desc_en: 'Encouragement & care',
      desc_as: 'উৎসাহ আৰু যত্ন',
    },
  ],
}

export function getIntent(id) {
  return FRIENDSHIP_POLICY.intents.find(i => i.id === id) || FRIENDSHIP_POLICY.intents[0]
}

export async function getFriendshipStatus(supabase, myId, otherId) {
  if (!myId || !otherId || myId === otherId) return 'none'

  const { data } = await supabase
    .from('friendships')
    .select('id, requester_id, addressee_id, status')
    .or(
      `and(requester_id.eq.${myId},addressee_id.eq.${otherId}),and(requester_id.eq.${otherId},addressee_id.eq.${myId})`
    )

  if (!data || data.length === 0) return 'none'
  const row = data[0]

  if (row.status === 'accepted') return 'friend'
  if (row.status === 'pending') {
    return row.requester_id === myId ? 'outgoing' : 'incoming'
  }
  return 'none'
}

export async function areFriends(supabase, a, b) {
  const st = await getFriendshipStatus(supabase, a, b)
  return st === 'friend'
}