import { useEffect, useRef, useState } from 'react'

export default function AdBanner({ adSlot }) {
  const adRef = useRef(null)
  const pushed = useRef(false)
  const [visible, setVisible] = useState(false)

  const clientId = import.meta.env.VITE_ADSENSE_CLIENT_ID
  const adsEnabled = clientId && !clientId.includes('xxxxxxxx')

  // এড স্ক্ৰীণত দৃশ্যমান হ'লেহে লোড কৰিব (পাৰফৰ্মেন্সৰ বাবে)
  useEffect(() => {
    if (!adsEnabled) return
    const el = adRef.current
    if (!el) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.3, rootMargin: '100px' }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [adsEnabled])

  // এড দৃশ্যমান হ'লেহে AdSense পুশ কৰিব
  useEffect(() => {
    if (!adsEnabled || !visible) return
    try {
      if (!pushed.current) {
        (window.adsbygoogle = window.adsbygoogle || []).push({})
        pushed.current = true
      }
    } catch (e) {
      console.error('AdSense error:', e)
    }
  }, [visible, adsEnabled])

  if (!adsEnabled) return null

  return (
    <div
      style={{
        margin: '12px 0',
        padding: '4px 0',
        textAlign: 'center',
        overflow: 'hidden',
      }}
    >
      {/* সৰু "Sponsored" লেবেল — মানুহক বুজাবলৈ যে এয়া বিজ্ঞাপন */}
      <div
        style={{
          fontSize: 9,
          color: '#bbb',
          letterSpacing: 1,
          textTransform: 'uppercase',
          marginBottom: 2,
        }}
      >
        Sponsored
      </div>

      <ins
        ref={adRef}
        className="adsbygoogle"
        style={{ display: 'block', minHeight: 50 }}
        data-ad-client={clientId}
        data-ad-slot={adSlot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      ></ins>
    </div>
  )
}