import { useState, useEffect } from 'react';

export default function WelcomeSplash({ onFinish }) {
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    // ৬ ছেকেণ্ডৰ পিছত ফেইড আউট আৰম্ভ হ'ব (মেছেজ অলপ ডাঙৰ হোৱাৰ বাবে সময় বঢ়োৱা হ'ল)
    const timer1 = setTimeout(() => setFadeOut(true), 6000);
    // ৭ ছেকেণ্ডৰ পিছত স্ক্ৰীণখন সম্পূৰ্ণ বন্ধ হৈ লগইন বা ফীডলৈ যাব
    const timer2 = setTimeout(() => onFinish(), 7000);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [onFinish]);

  return (
    <div style={{
      position: 'fixed',
      top: 0, left: 0, right: 0, bottom: 0,
      background: 'linear-gradient(135deg, #0D47A1 0%, #4CAF50 100%)', // নীলা আৰু সেউজীয়া গ্ৰেডিয়েন্ট
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
      textAlign: 'center',
      zIndex: 9999,
      transition: 'opacity 1s ease-in-out',
      opacity: fadeOut ? 0 : 1,
      pointerEvents: fadeOut ? 'none' : 'auto'
    }}>
      
      {/* এপ ল'গ' */}
      <img 
        src="/icons/launchericon-192x192.png" 
        alt="Sahoyogita Logo" 
        style={{ 
          width: 80, 
          height: 80, 
          borderRadius: '50%', 
          marginBottom: 15, 
          boxShadow: '0 4px 15px rgba(0,0,0,0.4)',
          border: '2px solid white'
        }} 
      />
      
      <h1 style={{ 
        color: 'white', 
        fontSize: 28, 
        marginBottom: 10, 
        fontWeight: 'bold',
        letterSpacing: '1px'
      }}>
        Sahoyogita
      </h1>
      
      {/* মূল মেছেজ */}
      <div style={{ 
        marginTop: 10,
        padding: '20px 15px',
        background: 'rgba(255, 255, 255, 0.1)', 
        borderRadius: 15,
        backdropFilter: 'blur(5px)', 
        border: '1px solid rgba(255,255,255,0.2)',
        maxWidth: '90%'
      }}>
        <p style={{ 
          color: '#ffffff', 
          fontSize: 16, 
          lineHeight: 1.5,
          margin: 0,
          fontWeight: '500'
        }}>
          <strong style={{ fontSize: 18, display: 'block', marginBottom: 10 }}>
            "Every Human Life Lived with Dignity Is Our Motto."
          </strong>
          
          For that, Power, Knowledge, Resources, Participation, and Dignity must flow among the people, not remain concentrated around fixed individuals.
          <br /><br />
          <span style={{ 
            color: '#FFEB3B', // হালধীয়া ৰঙেৰে SAMATA SOLUTION ক হাইলাইট কৰা হৈছে
            fontWeight: 'bold', 
            fontStyle: 'italic',
            fontSize: 17
          }}>
            SAMATA SOLUTION is our Practical Pathway towards this goal.
          </span>
        </p>
      </div>
    </div>
  );
}