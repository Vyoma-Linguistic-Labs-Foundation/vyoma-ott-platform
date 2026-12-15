"use client";

import { useRef, useState } from 'react';
import { Camera, Link2, Loader2 } from 'lucide-react';

export default function AvatarUploader({ currentUrl }: { currentUrl?: string }) {
  const [uploading, setUploading] = useState(false);
  const [url, setUrl] = useState(currentUrl || '');
  const [inputMode, setInputMode] = useState<'FILE' | 'URL'>('FILE');
  const [uploadError, setUploadError] = useState<string | null>(null);
  // Always-mounted file input so "Upload Photo File" can open the picker from either mode
  const fileInputRef = useRef<HTMLInputElement>(null);

  const openFilePicker = () => {
    setInputMode('FILE');
    if (!uploading) fileInputRef.current?.click();
  };

  // Compress image on client-side canvas before uploading
  const compressImage = (file: File): Promise<Blob> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxDim = 400; // 400x400 max avatar dimension
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > maxDim) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            }
          } else {
            if (height > maxDim) {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            canvas.toBlob(
              (blob) => resolve(blob || file),
              'image/jpeg',
              0.85
            );
          } else {
            resolve(file);
          }
        };
        img.onerror = () => resolve(file);
        img.src = e.target?.result as string;
      };
      reader.onerror = () => resolve(file);
      reader.readAsDataURL(file);
    });
  };

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    setUploadError(null);
    if (!file.type.startsWith('image/')) {
      setUploadError('Please choose an image file (JPG, PNG, WEBP, etc.).');
      input.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Image is too large. Please choose a photo under 10 MB.');
      input.value = '';
      return;
    }

    setUploading(true);
    try {
      const compressedBlob = await compressImage(file);
      const formData = new FormData();
      formData.append('file', compressedBlob, file.name || 'avatar.jpg');

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      }).then((r) => r.json());

      if (res.success && res.url) {
        setUrl(res.url);
      } else {
        setUploadError(res.error || 'Upload failed. Please try again.');
      }
    } catch (e: any) {
      console.error('Avatar upload error:', e);
      setUploadError('Upload error: ' + (e.message || 'Failed to upload photo.'));
    } finally {
      setUploading(false);
      // Reset so choosing the same file again still triggers onChange
      input.value = '';
    }
  }

  const defaultAvatar = "https://cdn-icons-png.flaticon.com/512/149/149071.png";

  return (
    <div style={{ background: '#000', border: '1px solid #222', borderRadius: '12px', padding: '15px' }}>
      <div style={{ display: 'flex', gap: '15px', alignItems: 'center', flexWrap: 'wrap' }}>
        {/* Avatar Live Preview */}
        <div style={{ position: 'relative' }}>
          <img 
            src={url || defaultAvatar} 
            alt="Personal Identity Photo" 
            style={{ 
              width: '64px', 
              height: '64px', 
              borderRadius: '50%', 
              objectFit: 'cover', 
              border: '2px solid var(--primary, #f26422)',
              boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
              background: '#111'
            }} 
          />
        </div>

        <div style={{ flex: 1, minWidth: '220px' }}>
          <div style={{ display: 'flex', gap: '10px', marginBottom: '8px' }}>
            <button
              type="button"
              onClick={openFilePicker}
              disabled={uploading}
              style={{
                background: inputMode === 'FILE' ? 'rgba(242,100,34,0.2)' : 'transparent',
                border: inputMode === 'FILE' ? '1px solid #f26422' : '1px solid #333',
                color: inputMode === 'FILE' ? '#f26422' : '#aaa',
                padding: '4px 10px',
                borderRadius: '6px',
                fontSize: '0.75rem',
                fontWeight: 'bold',
                cursor: 'pointer'
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}><Camera size={14} aria-hidden="true" /> Upload Photo File</span>
            </button>
            <button
              type="button"
              onClick={() => setInputMode('URL')}
              style={{
                background: inputMode === 'URL' ? 'rgba(242,100,34,0.2)' : 'transparent',
                border: inputMode === 'URL' ? '1px solid #f26422' : '1px solid #333',
                color: inputMode === 'URL' ? '#f26422' : '#aaa',
                padding: '4px 10px',
                borderRadius: '6px',
                fontSize: '0.75rem',
                fontWeight: 'bold',
                cursor: 'pointer'
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}><Link2 size={14} aria-hidden="true" /> Paste Image Link</span>
            </button>
          </div>

          {inputMode === 'FILE' ? (
            <button
              type="button"
              onClick={openFilePicker}
              disabled={uploading}
              style={{ 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '8px', 
              background: '#111', 
              border: '1px dashed #444', 
              color: '#fff', 
              padding: '8px 16px', 
              borderRadius: '6px', 
              cursor: uploading ? 'wait' : 'pointer', 
              fontSize: '0.8rem',
              fontWeight: 'bold',
              transition: 'all 0.2s'
            }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                {uploading ? <><Loader2 size={15} className="spin-icon" aria-hidden="true" /> Compressing & Uploading...</> : <><Camera size={15} aria-hidden="true" /> Select Local Photo File</>}
              </span>
            </button>
          ) : (
            <input 
              type="url" 
              value={url} 
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Paste direct HTTPS image URL..."
              style={{
                width: '100%',
                background: '#111',
                border: '1px solid #333',
                color: '#fff',
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '0.85rem',
                outline: 'none'
              }}
            />
          )}
        </div>
      </div>

      {uploadError && (
        <p role="alert" style={{ color: '#ef4444', fontSize: '0.75rem', fontWeight: 600, margin: '10px 0 0 0' }}>
          {uploadError}
        </p>
      )}

      {/* Native file picker (opened by the buttons above) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        disabled={uploading}
        style={{ display: 'none' }}
      />

      {/* Hidden input passed into FormData when user submits profile form */}
      <input type="hidden" name="avatarUrl" value={url} />
    </div>
  );
}
