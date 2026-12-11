import { useEffect, useRef } from 'react';

export default function AdBanner({ adSlot }) {
  const adRef = useRef(null);
  const pushed = useRef(false);

  useEffect(() => {
    try {
      // যদি ইতিমধ্যে এডটো পুশ কৰা হৈছে, তেন্তে পুনৰ নকৰিব (যাতে এৰৰ নাহে)
      if (!pushed.current) {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
        pushed.current = true;
      }
    } catch (e) {
      console.error('AdSense error:', e);
    }
  }, []);

  return (
    <div style={{ margin: '20px 0', textAlign: 'center', overflow: 'hidden' }}>
      <ins 
        ref={adRef}
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client="ca-pub-2606234674913537"  // আপোনাৰ AdSense Client ID
        data-ad-slot={adSlot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      ></ins>
    </div>
  );
}