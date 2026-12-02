"use client";
import { useState } from 'react';
import { FAQ_ITEMS } from '@/lib/faq-data';

export default function FAQClient() {
  const [openIndex, setOpenIndex] = useState<number>(0);

  const toggleAccordion = (index: number) => {
    setOpenIndex(openIndex === index ? -1 : index);
  };

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', width: '100%' }}>
      {FAQ_ITEMS.map((faq, index) => (
        <div key={index} style={{ 
          marginBottom: '20px', 
          background: 'rgba(255, 255, 255, 0.05)', 
          borderRadius: '12px',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          overflow: 'hidden'
        }}>
          <button 
            onClick={() => toggleAccordion(index)}
            style={{ 
              width: '100%', 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center',
              padding: '20px',
              background: 'transparent',
              border: 'none',
              color: 'white',
              fontSize: '1.2rem',
              fontWeight: '600',
              cursor: 'pointer',
              textAlign: 'left'
            }}
          >
            {faq.question}
            <span style={{ fontSize: '1.5rem', transition: 'transform 0.3s', transform: openIndex === index ? 'rotate(45deg)' : 'rotate(0)' }}>
              +
            </span>
          </button>
          
          <div style={{ 
            maxHeight: openIndex === index ? '1000px' : '0', 
            transition: 'max-height 0.3s ease-in-out',
            overflow: 'hidden'
          }}>
            <div style={{ padding: '0 20px 20px', color: '#ccc', lineHeight: '1.6' }}>
              <p>{faq.answer}</p>
              {faq.image && (
                <div style={{ marginTop: '20px', borderRadius: '8px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)' }}>
                  <img src={faq.image} alt={faq.question} style={{ width: '100%', height: 'auto', display: 'block' }} />
                </div>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
