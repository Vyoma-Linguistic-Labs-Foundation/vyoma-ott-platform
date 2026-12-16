"use client";

import { createCourse } from '../actions';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { showVyomaAlert } from '@/lib/app-dialog';
import EmojiIcon from '@/app/components/EmojiIcon';

export default function AddCoursePage() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPrivateMode, setIsPrivateMode] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsPending(true);
    setErrorMsg(null);

    try {
      const formData = new FormData(event.currentTarget);
      const res = await createCourse(formData);
      const n = res?.notified;
      if (res?.isPrivate) {
        await showVyomaAlert({
          title: 'Saved in Private Mode',
          message: 'Course saved privately (hidden from learners). Copy its Preview Link from the Course Hub or Editor to test it.',
          variant: 'success',
        });
      } else if (n && n.success) {
        await showVyomaAlert({ title: 'Saved and announced', message: `Learners notified: ${n.count} users${n.pushRecipients ? `, ${n.pushRecipients} browser push` : ''}${n.emailQueued ? `, ${n.emailQueued} subscriber emails` : ''}.`, variant: 'success' });
      } else if (n && !n.success) {
        await showVyomaAlert({ title: 'Saved, but not announced', message: `The title was saved, but the notification failed (${n.error}). Use Broadcast in the course list to try again.`, variant: 'warning' });
      }
      router.push(res?.isPrivate && res?.courseId ? `/admin/courses/${res.courseId}` : '/admin/courses');
      router.refresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to provision course. Please check your inputs and try again.');
      setIsPending(false);
    }
  }

  // Interactive Toggle States for Custom Inputs
  const [showCustomCategory, setShowCustomCategory] = useState(false);
  const [showCustomContentType, setShowCustomContentType] = useState(false);
  const [showCustomAccessLevel, setShowCustomAccessLevel] = useState(false);

  return (
    <div style={{ maxWidth: '850px', fontFamily: 'system-ui, sans-serif', color: '#fff' }}>
      <h1 style={{ fontSize: '2rem', marginBottom: '30px', fontWeight: 900 }}>Provision Single Catalog Asset</h1>
      
      <form onSubmit={onSubmit} style={{ background: 'var(--card-bg, #111)', padding: '35px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)', boxShadow: '0 10px 40px rgba(0,0,0,0.3)' }}>
        <div style={{ marginBottom: '25px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.7rem', color: '#888', fontWeight: 'bold', textTransform: 'uppercase' }}>Asset Main Title</label>
          <input type="text" name="title" required placeholder="Enter global presentation title..." style={{ width: '100%', padding: '14px', background: '#000', border: '1px solid #333', color: 'white', borderRadius: '8px', fontSize: '0.95rem' }} />
        </div>

        <div style={{ marginBottom: '25px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.7rem', color: '#888', fontWeight: 'bold', textTransform: 'uppercase' }}>Curriculum Narrative & Description</label>
          <textarea name="description" required rows={5} placeholder="Establish storyline overview, key learning points, and global synopsis..." style={{ width: '100%', padding: '14px', background: '#000', border: '1px solid #333', color: 'white', borderRadius: '8px', resize: 'vertical', fontSize: '0.95rem', fontFamily: 'inherit' }}></textarea>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '20px', marginBottom: '25px' }}>
          {/* 1. Asset Classification / Genre */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <label style={{ fontSize: '0.7rem', color: '#888', fontWeight: 'bold', textTransform: 'uppercase' }}>Genre</label>
              {showCustomCategory && (
                <button type="button" onClick={() => setShowCustomCategory(false)} style={{ background: 'none', border: 'none', color: '#f26422', fontSize: '0.65rem', cursor: 'pointer', fontWeight: 'bold' }}>← Presets</button>
              )}
            </div>
            {showCustomCategory ? (
              <input type="text" name="category" required placeholder="Type custom genre..." style={{ width: '100%', padding: '14px', background: '#000', border: '1px solid var(--primary)', color: 'white', borderRadius: '8px', fontSize: '0.9rem' }} />
            ) : (
              <select name="category" onChange={(e) => { if (e.target.value === 'ADD_NEW_CUSTOM') { setShowCustomCategory(true); e.target.value = ''; } }} style={{ width: '100%', padding: '14px', background: '#000', border: '1px solid #333', color: 'white', borderRadius: '8px', fontSize: '0.9rem' }}>
                <option value="World of Chants">World of Chants</option>
                <option value="Bhakti Bhava Lahari">Bhakti Bhava Lahari</option>
                <option value="Grammar Simplified">Grammar Simplified</option>
                <option value="Evergreen Epics & Puranas">Evergreen Epics & Puranas</option>
                <option value="Shaastra Studies">Shaastra Studies</option>
                <option value="ADD_NEW_CUSTOM" style={{ color: '#f26422', fontWeight: 'bold' }}>+ Add Custom Genre...</option>
              </select>
            )}
          </div>

          {/* 2. Interactive Content Type */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <label style={{ fontSize: '0.7rem', color: '#888', fontWeight: 'bold', textTransform: 'uppercase' }}>Content Type</label>
              {showCustomContentType && (
                <button type="button" onClick={() => setShowCustomContentType(false)} style={{ background: 'none', border: 'none', color: '#f26422', fontSize: '0.65rem', cursor: 'pointer', fontWeight: 'bold' }}>← Presets</button>
              )}
            </div>
            {showCustomContentType ? (
              <input type="text" name="contentType" required placeholder="Type custom type..." style={{ width: '100%', padding: '14px', background: '#000', border: '1px solid var(--primary)', color: 'white', borderRadius: '8px', fontSize: '0.9rem' }} />
            ) : (
              <select name="contentType" defaultValue="VIDEO" onChange={(e) => { if (e.target.value === 'ADD_NEW_CUSTOM') { setShowCustomContentType(true); e.target.value = 'VIDEO'; } }} style={{ width: '100%', padding: '14px', background: '#000', border: '1px solid #333', color: 'white', borderRadius: '8px', fontSize: '0.9rem' }}>
                <option value="VIDEO">Video Series</option>
                <option value="AUDIOBOOK">Audio Book</option>
                <option value="PODCAST">Podcast Series</option>
                <option value="GAME">Game-Based Module</option>
                <option value="EBOOK">Ebook Document</option>
                <option value="PROGRAM">Extensive Program</option>
                <option value="ADD_NEW_CUSTOM" style={{ color: '#f26422', fontWeight: 'bold' }}>+ Add Custom Type...</option>
              </select>
            )}
          </div>

          {/* 3. Default Lock Level */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <label style={{ fontSize: '0.7rem', color: '#888', fontWeight: 'bold', textTransform: 'uppercase' }}>Default Lock Level</label>
              {showCustomAccessLevel && (
                <button type="button" onClick={() => setShowCustomAccessLevel(false)} style={{ background: 'none', border: 'none', color: '#f26422', fontSize: '0.65rem', cursor: 'pointer', fontWeight: 'bold' }}>← Presets</button>
              )}
            </div>
            {showCustomAccessLevel ? (
              <input type="text" name="accessLevel" required placeholder="Type custom lock..." style={{ width: '100%', padding: '14px', background: '#000', border: '1px solid var(--primary)', color: 'white', borderRadius: '8px', fontSize: '0.9rem' }} />
            ) : (
              <select name="accessLevel" defaultValue="FREE" onChange={(e) => { if (e.target.value === 'ADD_NEW_CUSTOM') { setShowCustomAccessLevel(true); e.target.value = 'FREE'; } }} style={{ width: '100%', padding: '14px', background: '#000', border: '1px solid #333', color: 'white', borderRadius: '8px', fontSize: '0.9rem' }}>
                <option value="FREE">FREE</option>
                <option value="GOLD_MONTHLY">GOLD (MONTHLY)</option>
                <option value="GOLD_YEARLY">GOLD (YEARLY)</option>
                <option value="PLATINUM_MONTHLY">PLATINUM (MONTHLY)</option>
                <option value="PLATINUM_YEARLY">PLATINUM (YEARLY)</option>
                <option value="PAID">PAID (Individual)</option>
                <option value="ADD_NEW_CUSTOM" style={{ color: '#f26422', fontWeight: 'bold' }}>+ Add Custom Level...</option>
              </select>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '25px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.7rem', color: '#888', fontWeight: 'bold', textTransform: 'uppercase' }}>Domestic Individual Price (₹ INR)</label>
            <input type="number" name="price" step="0.01" placeholder="e.g. 299" style={{ width: '100%', padding: '14px', background: '#000', border: '1px solid #333', color: '#46d369', borderRadius: '8px', fontWeight: 'bold' }} />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.7rem', color: '#888', fontWeight: 'bold', textTransform: 'uppercase' }}>Foreign Individual Price ($ USD)</label>
            <input type="number" name="priceUSD" step="0.01" placeholder="e.g. 10.99" style={{ width: '100%', padding: '14px', background: '#000', border: '1px solid #333', color: '#46d369', borderRadius: '8px', fontWeight: 'bold' }} />
          </div>
        </div>

        <div style={{ marginBottom: '25px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.7rem', color: '#888', fontWeight: 'bold', textTransform: 'uppercase' }}>Primary Poster / Thumbnail Artwork URL</label>
          <input type="url" name="thumbnailUrl" required placeholder="https://path-to-cloud-storage.jpg" style={{ width: '100%', padding: '14px', background: '#000', border: '1px solid #333', color: 'white', borderRadius: '8px' }} />
        </div>

        <div style={{ marginBottom: '25px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.7rem', color: '#f26422', fontWeight: 'bold', textTransform: 'uppercase' }}><EmojiIcon char="🎬" /> DEMO URL</label>
          <input type="text" name="trailerUrl" placeholder="e.g. Direct MP4 Link, HTML Demo Page URL, or YouTube Link" style={{ width: '100%', padding: '14px', background: '#000', border: '1px solid #333', color: 'white', borderRadius: '8px', fontSize: '0.95rem' }} />
          <p style={{ fontSize: '0.7rem', color: '#666', marginTop: '4px' }}>Activates interactive "View Demo" cinema preview mode on frontend (supports HTML, MP4, Web, YouTube).</p>
        </div>

        <div style={{ marginBottom: '35px', padding: '25px', background: 'rgba(0,0,0,0.2)', border: '1px dashed #444', borderRadius: '12px' }}>
          <h3 style={{ fontSize: '1.05rem', marginBottom: '15px', color: '#fff', fontWeight: 800, borderBottom: '1px solid #222', paddingBottom: '10px' }}><EmojiIcon char="🔍" /> SEO & Marketing Metadata</h3>
          
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.7rem', color: '#888', fontWeight: 'bold' }}>META TITLE (SEO TITLE)</label>
              <input type="text" name="metaTitle" placeholder="e.g. Learn Sanskrit | Vyoma OTT" style={{ width: '100%', padding: '12px', background: '#000', border: '1px solid #333', color: 'white', borderRadius: '8px' }} />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.7rem', color: '#888', fontWeight: 'bold' }}>IMAGE ALT TAG</label>
              <input type="text" name="imageAlt" placeholder="e.g. Sanskrit Grammar course poster illustration" style={{ width: '100%', padding: '12px', background: '#000', border: '1px solid #333', color: 'white', borderRadius: '8px' }} />
            </div>
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.7rem', color: '#888', fontWeight: 'bold' }}>META DESCRIPTION</label>
            <textarea name="metaDescription" rows={3} placeholder="A short, catchy summary that appears on search engine results..." style={{ width: '100%', padding: '12px', background: '#000', border: '1px solid #333', color: 'white', borderRadius: '8px', fontFamily: 'inherit', resize: 'vertical' }}></textarea>
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.7rem', color: '#888', fontWeight: 'bold' }}>SEO KEYWORDS (COMMA SEPARATED)</label>
            <input type="text" name="seoKeywords" placeholder="e.g. sanskrit, learning, online course, grammar, vyoma" style={{ width: '100%', padding: '12px', background: '#000', border: '1px solid #333', color: 'white', borderRadius: '8px' }} />
          </div>
        </div>

        <div style={{ marginBottom: '35px', padding: '25px', background: 'rgba(0,0,0,0.2)', border: '1px dashed #444', borderRadius: '12px' }}>
          <h3 style={{ fontSize: '1.05rem', marginBottom: '15px', color: '#fff', fontWeight: 800, borderBottom: '1px solid #222', paddingBottom: '10px' }}><EmojiIcon char="🚀" /> Stream Source & Visibility</h3>
          
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.7rem', color: '#888', fontWeight: 'bold' }}>DEFAULT MAIN VIDEO SOURCE URL (MP4 / M3U8)</label>
            <input type="text" name="videoUrl" required placeholder="https://digitalsanskrit.b-cdn.net/Videos/.../Balakanda.mp4" style={{ width: '100%', padding: '12px', background: '#000', border: '1px solid #333', color: 'white', borderRadius: '8px' }} />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '15px', background: 'rgba(242, 100, 34, 0.05)', borderRadius: '8px', border: '1px solid rgba(242, 100, 34, 0.15)', marginBottom: '10px' }}>
            <input type="checkbox" name="featuredInSlider" id="featured" style={{ width: '20px', height: '20px', cursor: 'pointer', accentColor: '#f26422' }} />
            <label htmlFor="featured" style={{ fontWeight: 800, color: '#f26422', cursor: 'pointer', fontSize: '0.9rem' }}><EmojiIcon char="📌" /> Pin Asset to Primary Top Homepage Billboard Slider</label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '15px', background: 'rgba(70, 211, 105, 0.05)', borderRadius: '8px', border: '1px solid rgba(70, 211, 105, 0.15)' }}>
              <input type="checkbox" name="showRibbon" id="showRibbon" style={{ width: '20px', height: '20px', cursor: 'pointer', accentColor: '#46d369' }} />
              <label htmlFor="showRibbon" style={{ fontWeight: 800, color: '#46d369', cursor: 'pointer', fontSize: '0.9rem' }}><EmojiIcon char="🏷" /> Enable "NEWLY ADDED" Ribbon</label>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '15px', background: 'rgba(242, 100, 34, 0.05)', borderRadius: '8px', border: '1px solid rgba(242, 100, 34, 0.15)' }}>
              <input type="checkbox" name="hasFreeTrial" id="hasFreeTrial" style={{ width: '20px', height: '20px', cursor: 'pointer', accentColor: '#f26422' }} />
              <label htmlFor="hasFreeTrial" style={{ fontWeight: 800, color: '#f26422', cursor: 'pointer', fontSize: '0.9rem' }}><EmojiIcon char="🎁" /> Enable Free Trial Access</label>
            </div>
          </div>

          <div style={{ marginTop: '15px', display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '15px', background: isPrivateMode ? 'rgba(251, 191, 36, 0.1)' : 'rgba(255, 255, 255, 0.03)', borderRadius: '8px', border: isPrivateMode ? '1px solid rgba(251, 191, 36, 0.4)' : '1px solid rgba(255, 255, 255, 0.1)' }}>
            <input
              type="checkbox"
              name="isPrivate"
              id="isPrivate"
              checked={isPrivateMode}
              onChange={(e) => setIsPrivateMode(e.target.checked)}
              style={{ width: '20px', height: '20px', cursor: 'pointer', accentColor: '#fbbf24', flexShrink: 0 }}
            />
            <label htmlFor="isPrivate" style={{ cursor: 'pointer', fontSize: '0.9rem' }}>
              <span style={{ fontWeight: 800, color: '#fbbf24' }}><EmojiIcon char="🔒" /> Set Course to Private Mode (Admin &amp; Preview Link Only)</span>
              <span style={{ display: 'block', color: '#94a3b8', fontSize: '0.78rem', marginTop: 4 }}>
                Hidden from the public frontend, homepage, search, and categories until switched back to Public. A private preview link will be generated immediately for testing.
              </span>
            </label>
          </div>

          <div style={{ marginTop: '15px', display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '15px', background: 'rgba(56, 189, 248, 0.05)', borderRadius: '8px', border: '1px solid rgba(56, 189, 248, 0.2)', opacity: isPrivateMode ? 0.5 : 1 }}>
            <input type="checkbox" name="notifyLearners" id="notifyLearners" defaultChecked disabled={isPrivateMode} style={{ width: '20px', height: '20px', cursor: isPrivateMode ? 'not-allowed' : 'pointer', accentColor: '#38bdf8', flexShrink: 0 }} />
            <label htmlFor="notifyLearners" style={{ cursor: isPrivateMode ? 'not-allowed' : 'pointer', fontSize: '0.9rem' }}>
              <span style={{ fontWeight: 800, color: '#38bdf8' }}><EmojiIcon char="🔔" /> Notify learners when saved</span>
              <span style={{ display: 'block', color: '#888', fontSize: '0.78rem', marginTop: 4 }}>
                {isPrivateMode
                  ? 'Disabled while course is Private — learners will not be notified until you publish it.'
                  : 'Bell notification to all users, browser push to users who allow offers, and email to email-form subscribers. Untick if you will add the content later; then use Broadcast in the course list.'}
              </span>
            </label>
          </div>
        </div>

        {errorMsg && (
          <div style={{ marginBottom: '20px', padding: '14px 18px', background: 'rgba(255, 77, 79, 0.12)', border: '1px solid rgba(255, 77, 79, 0.4)', borderRadius: '8px', color: '#ff4d4f', fontWeight: 700, fontSize: '0.9rem' }}>
            {errorMsg}
          </div>
        )}

        <div style={{ display: 'flex', gap: '15px', justifyContent: 'flex-end' }}>
          <button type="button" onClick={() => router.back()} style={{ background: 'transparent', border: '1px solid #444', color: '#aaa', padding: '14px 28px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', transition: 'all 0.2s' }} onMouseEnter={(e)=>e.currentTarget.style.color='#fff'} onMouseLeave={(e)=>e.currentTarget.style.color='#aaa'}>
            Cancel Creation
          </button>
          <button type="submit" disabled={isPending} style={{ background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)', color: '#fff', border: 'none', padding: '14px 35px', borderRadius: '8px', fontWeight: 900, cursor: 'pointer', boxShadow: '0 10px 30px rgba(242,100,34,0.2)', opacity: isPending ? 0.7 : 1, transition: 'transform 0.1s' }}>
            {isPending ? 'INJECTING CORE PAYLOAD...' : 'PUBLISH CORE ASSET'}
          </button>
        </div>
      </form>
    </div>
  );
}
