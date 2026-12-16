"use client";

import { useState, useEffect } from 'react';
import { 
  EBOOK_CACHE_NAME,
  findStoredOfflineByEpisodeId,
  getOfflineEbookBaseUrl,
  saveOfflineDownloadMeta, 
  getOfflineDownloads, 
  removeOfflineDownload,
  getRemainingDays,
  cacheOfflineCover,
} from '@/lib/offlineStorage';
import {
  detectOfflineMediaKind,
  extractClientMediaUrl,
  isEbookContent,
  isFlipbookHtmlUrl,
  isNonDownloadableMedia,
  resolveOfflineMimeType,
  withoutSignature,
} from '@/lib/mediaTypes';
import OfflineClearModal, { singleClearMessage } from '@/app/components/OfflineClearModal';
import { Download, CheckCircle2, Trash2, Loader2, AlertTriangle } from 'lucide-react';
import { showVyomaAlert } from '@/lib/app-dialog';
import { canonicalizeOfflineMediaKey } from '@/lib/offline-title-heal';

interface DownloadButtonProps {
  videoUrl: string | null | undefined;
  courseTitle: string;
  episodeTitle?: string;
  courseId?: string;
  episodeId?: string;
  thumbnailUrl?: string;
  contentType?: string | null;
  category?: string | null;
  compact?: boolean;
  isLoggedIn?: boolean;
}

export default function DownloadButton({
  videoUrl,
  courseTitle,
  episodeTitle,
  courseId,
  episodeId,
  thumbnailUrl,
  contentType,
  category,
  compact = false,
  isLoggedIn = true,
}: DownloadButtonProps) {
  const [status, setStatus] = useState<'IDLE' | 'DOWNLOADING' | 'CACHED' | 'ERROR'>('IDLE');
  const [progress, setProgress] = useState(0);
  const [remainingDays, setRemainingDays] = useState<number | null>(null);
  const [cachedMetaUrl, setCachedMetaUrl] = useState<string | null>(null);
  const [showClearModal, setShowClearModal] = useState(false);

  const cleanMediaUrl = extractClientMediaUrl(videoUrl);
  const blockedMedia = !cleanMediaUrl || isNonDownloadableMedia(videoUrl, contentType, category);

  useEffect(() => {
    if (blockedMedia || typeof window === 'undefined' || !('caches' in window) || isLoggedIn === false) return;

    // Check if cached and valid (matches single-file URL OR packaged flipbook episodeId)
    Promise.all([
      getOfflineDownloads(),
      findStoredOfflineByEpisodeId(episodeId),
    ]).then(([downloads, epMatch]) => {
      const targetCanonical = canonicalizeOfflineMediaKey(cleanMediaUrl, window.location.origin);
      const urlMatch = downloads.find(
        (d) =>
          withoutSignature(d.url) === withoutSignature(cleanMediaUrl) ||
          (!!targetCanonical &&
            canonicalizeOfflineMediaKey(d.url, window.location.origin) === targetCanonical)
      );
      const match = urlMatch || epMatch;
      if (match) {
        setStatus('CACHED');
        setRemainingDays(getRemainingDays(match.expiresAt));
        setCachedMetaUrl(match.url);
      } else {
        setStatus('IDLE');
        setCachedMetaUrl(null);
      }
    });
  }, [cleanMediaUrl, blockedMedia, episodeId, isLoggedIn]);

  // NEVER show or render download button if user is not authenticated OR media is an interactive game/embed
  if (isLoggedIn === false || blockedMedia) {
    return null;
  }

  const handleDownload = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!cleanMediaUrl || blockedMedia) {
      showVyomaAlert({
        title: 'Online Only Module',
        message: 'Interactive games and live web modules are played online in the browser and cannot be downloaded.',
        variant: 'info',
      });
      return;
    }

    if (status === 'DOWNLOADING') return;

    setStatus('DOWNLOADING');
    setProgress(5);

    try {
      const isFlipbook = isFlipbookHtmlUrl(videoUrl, contentType, category);

      if (isFlipbook) {
        if (!episodeId) {
          throw new Error('Missing episode ID for offline E-Book package.');
        }
        if ('serviceWorker' in navigator) {
          try {
            await navigator.serviceWorker.register('/sw.js');
            await Promise.race([
              navigator.serviceWorker.ready,
              new Promise((resolve) => setTimeout(resolve, 1500)),
            ]);
          } catch {}
        }

        const manifestRes = await fetch(`/api/offline-ebook-manifest?episodeId=${encodeURIComponent(episodeId)}`);
        if (manifestRes.status === 401) {
          showVyomaAlert({
            title: 'Authentication Required',
            message: 'Please log in to download E-Books for offline viewing.',
            variant: 'warning',
          });
          window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
          setStatus('IDLE');
          setProgress(0);
          return;
        }
        const manifestData = await manifestRes.json().catch(() => null);
        if (!manifestRes.ok || !manifestData) {
          const msg = manifestData?.error || `E-Book manifest failed (HTTP ${manifestRes.status})`;
          if (manifestRes.status === 403 || manifestRes.status === 400) {
            await showVyomaAlert({
              title: 'Offline E-Book Unavailable',
              message: msg,
              variant: 'info',
            });
            setStatus('IDLE');
            setProgress(0);
            return;
          }
          throw new Error(msg);
        }

        if (manifestData.kind === 'flipbook' && Array.isArray(manifestData.assets)) {
          const ebookCache = await caches.open(EBOOK_CACHE_NAME);
          const offlineBase = getOfflineEbookBaseUrl(episodeId, window.location.origin);
          const assets: Array<{ path: string; upstreamUrl: string }> = manifestData.assets;
          const entryPath: string = manifestData.entryPath || 'index.html';
          const entryCacheUrl = `${offlineBase}${entryPath}`;
          const totalAssets = Math.max(1, assets.length);
          let completed = 0;

          const BATCH_SIZE = 6;
          for (let i = 0; i < assets.length; i += BATCH_SIZE) {
            const batch = assets.slice(i, i + BATCH_SIZE);
            await Promise.all(
              batch.map(async (asset) => {
                const proxyParams = new URLSearchParams({
                  url: asset.upstreamUrl,
                  courseId: courseId || '',
                  episodeId,
                  audit: '0',
                });
                const assetRes = await fetch(`/api/offline-proxy?${proxyParams.toString()}`);
                if (!assetRes.ok) {
                  if (asset.path === entryPath) {
                    throw new Error(`Failed to fetch E-Book page (HTTP ${assetRes.status})`);
                  }
                  completed += 1;
                  return;
                }
                const assetBlob = await assetRes.blob();
                const headers = new Headers();
                const ct = assetRes.headers.get('content-type');
                if (ct) headers.set('Content-Type', ct);
                headers.set('Content-Length', String(assetBlob.size));
                await ebookCache.put(
                  `${offlineBase}${asset.path}`,
                  new Response(assetBlob, { status: 200, statusText: 'OK', headers })
                );
                completed += 1;
                setProgress(Math.min(97, 10 + Math.round((completed / totalAssets) * 87)));
              })
            );
          }

          const cachedEntry = await ebookCache.match(entryCacheUrl);
          if (!cachedEntry) {
            throw new Error('Could not verify saved offline E-Book package.');
          }

          await ebookCache.put(
            `${offlineBase}__manifest.json`,
            new Response(
              JSON.stringify({
                episodeId,
                entryPath,
                totalPageCount: manifestData.totalPageCount || 0,
                pagePaths: Array.isArray(manifestData.pagePaths) ? manifestData.pagePaths : [],
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            )
          );

          const meta = await saveOfflineDownloadMeta({
            url: entryCacheUrl,
            courseTitle,
            episodeTitle,
            courseId,
            episodeId,
            thumbnailUrl: await cacheOfflineCover(episodeId, thumbnailUrl),
            mediaKind: 'flipbook',
            mimeType: 'text/html; charset=utf-8',
            pageCount: manifestData.totalPageCount || undefined,
          });

          setCachedMetaUrl(entryCacheUrl);
          setProgress(100);
          setStatus('CACHED');
          setRemainingDays(getRemainingDays(meta.expiresAt));
          return;
        }
      }

      const cache = await caches.open('vyoma-offline-video-v1');

      // 1. Audit telemetry in background via lightweight JSON POST
      fetch('/api/offline-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: cleanMediaUrl,
          courseId: courseId || '',
          episodeId: episodeId || '',
          courseTitle: courseTitle || '',
          episodeTitle: episodeTitle || '',
        })
      }).catch((e) => console.warn('Telemetry audit warning:', e));

      setProgress(15);

      // 2. High-speed Direct CDN download (avoids Vercel's 4.5MB serverless response limit and enables full streaming)
      let response: Response;
      try {
        response = await fetch(cleanMediaUrl);
        if (!response.ok) throw new Error(`Direct CDN fetch status ${response.status}`);
      } catch (directErr) {
        console.warn('Direct fetch failed, falling back to offline proxy:', directErr);
        const queryParams = new URLSearchParams({
          url: cleanMediaUrl,
          courseId: courseId || '',
          episodeId: episodeId || '',
          courseTitle: courseTitle || '',
          episodeTitle: episodeTitle || '',
        });
        response = await fetch(`/api/offline-proxy?${queryParams.toString()}`);
      }
      
      if (response.status === 401) {
        showVyomaAlert({
          title: 'Authentication Required',
          message: 'Please log in to download content for offline viewing.',
          variant: 'warning',
        });
        window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
        setStatus('IDLE');
        setProgress(0);
        return;
      }

      if (!response.ok) throw new Error('Download request failed: HTTP ' + response.status);

      const contentLength = response.headers.get('content-length');
      const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;
      const responseMime = response.headers.get('content-type');
      const resolvedKind = detectOfflineMediaKind(cleanMediaUrl, responseMime, contentType, category);
      const resolvedMime = resolveOfflineMimeType(cleanMediaUrl, responseMime, contentType, category);

      if (resolvedKind === 'pdf' && (responseMime || '').toLowerCase().includes('text/html')) {
        throw new Error('Could not download E-Book PDF cleanly. Please try again.');
      }

      let blob: Blob;

      if (response.body && totalBytes > 0) {
        const reader = response.body.getReader();
        let loadedBytes = 0;
        const chunks: BlobPart[] = [];

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            loadedBytes += value.length;
            const pct = Math.min(98, Math.round((loadedBytes / totalBytes) * 100));
            setProgress(pct);
          }
        }

        blob = new Blob(chunks, { type: resolvedMime });
      } else {
        // Fallback progress for unannounced content length
        setProgress(35);
        await new Promise(r => setTimeout(r, 200));
        setProgress(70);
        const rawBlob = await response.blob();
        blob = new Blob([rawBlob], { type: resolvedMime || rawBlob.type });
        setProgress(95);
      }

      // Verify that the downloaded file is a valid non-empty media/e-book file
      const minBytes = resolvedKind === 'pdf' ? 512 : 50000;
      if (blob.size < minBytes) {
        throw new Error(`Downloaded file is incomplete (${blob.size} bytes). Please verify your connection.`);
      }

      const cacheHeaders = new Headers(response.headers);
      cacheHeaders.set('Content-Type', resolvedMime);
      cacheHeaders.set('Content-Length', String(blob.size));
      cacheHeaders.set('Accept-Ranges', 'bytes');

      const responseToCache = new Response(blob, {
        status: 200,
        statusText: 'OK',
        headers: cacheHeaders,
      });

      // Save under multiple key representations (raw, decoded, encoded) so matching is 100% resilient
      const decodedUrl = decodeURIComponent(cleanMediaUrl);
      const encodedUrl = encodeURI(decodedUrl);

      await cache.put(cleanMediaUrl, responseToCache.clone());
      if (decodedUrl !== cleanMediaUrl) {
        await cache.put(decodedUrl, responseToCache.clone());
      }
      if (encodedUrl !== cleanMediaUrl && encodedUrl !== decodedUrl) {
        await cache.put(encodedUrl, responseToCache);
      }

      // Save metadata with 30-day expiration
      const meta = await saveOfflineDownloadMeta({
        url: cleanMediaUrl,
        courseTitle,
        episodeTitle,
        courseId,
        episodeId,
        thumbnailUrl: episodeId ? await cacheOfflineCover(episodeId, thumbnailUrl) : thumbnailUrl,
        mediaKind: resolvedKind,
        mimeType: resolvedMime,
      });

      setCachedMetaUrl(cleanMediaUrl);
      setProgress(100);
      setStatus('CACHED');
      setRemainingDays(getRemainingDays(meta.expiresAt));
    } catch (err) {
      console.error('Download error:', err);
      setStatus('ERROR');
      setProgress(0);
      setTimeout(() => setStatus('IDLE'), 3000);
    }
  };

  const handleClearClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setShowClearModal(true);
  };

  const confirmClear = async () => {
    const keyToDelete = cachedMetaUrl || cleanMediaUrl;
    if (keyToDelete) {
      await removeOfflineDownload(keyToDelete);
      setStatus('IDLE');
      setProgress(0);
      setRemainingDays(null);
      setCachedMetaUrl(null);
    }
    setShowClearModal(false);
  };

  const cancelClear = () => {
    setShowClearModal(false);
  };

  if (!cleanMediaUrl) return null;

  const isEbookDoc = isEbookContent(videoUrl, contentType, category);
  const titleForModal = episodeTitle || courseTitle;

  return (
    <>
      {/* CLEAR OFFLINE DOWNLOAD CONFIRMATION MODAL */}
      <OfflineClearModal
        open={showClearModal}
        title="Clear Offline Download?"
        message={singleClearMessage(titleForModal)}
        onConfirm={confirmClear}
        onCancel={cancelClear}
      />

      {/* COMPACT MODE BUTTON */}
      {compact ? (
        status === 'CACHED' ? (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span
              style={{
                background: 'rgba(70,211,105,0.15)',
                border: '1px solid rgba(70,211,105,0.4)',
                color: '#46d369',
                padding: '6px 12px',
                borderRadius: '20px',
                fontSize: '0.75rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <CheckCircle2 size={12} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 4 }} />Downloaded · {remainingDays ?? 30}d
            </span>
            <button
              onClick={handleClearClick}
              title="Clear offline download"
              style={{
                background: 'rgba(229,9,20,0.15)',
                border: '1px solid rgba(229,9,20,0.4)',
                color: '#e50914',
                padding: '5px 10px',
                borderRadius: '16px',
                fontSize: '0.7rem',
                fontWeight: 'bold',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                transition: 'background 0.2s'
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(229,9,20,0.3)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(229,9,20,0.15)')}
            >
              <Trash2 size={15} aria-hidden="true" /> Remove
            </button>
          </div>
        ) : (
          <button
            onClick={handleDownload}
            disabled={status === 'DOWNLOADING'}
            style={{
              position: 'relative',
              overflow: 'hidden',
              background: 'rgba(255,255,255,0.06)',
              border: status === 'DOWNLOADING' ? '1px solid var(--primary, #f26422)' : '1px solid rgba(255,255,255,0.15)',
              color: '#ddd',
              padding: '6px 14px',
              borderRadius: '20px',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: status === 'DOWNLOADING' ? 'wait' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s ease',
              zIndex: 10,
            }}
          >
            {status === 'DOWNLOADING' && (
              <div 
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  bottom: 0,
                  width: `${progress}%`,
                  background: 'rgba(242, 100, 34, 0.4)',
                  transition: 'width 0.2s ease-out',
                  zIndex: 0
                }}
              />
            )}
            <span style={{ position: 'relative', zIndex: 1 }}>
              {status === 'DOWNLOADING' && <><Loader2 size={12} className="spin-icon" aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />{progress}%</>}
              {status === 'IDLE' && <><Download size={12} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />Download</>}
              {status === 'ERROR' && <span style={{ color: '#ff4d4f' }}><AlertTriangle size={12} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />Try again</span>}
            </span>
          </button>
        )
      ) : (
        /* STANDARD MODE BUTTON */
        status === 'CACHED' ? (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                background: 'rgba(34,197,94,0.12)',
                border: '1px solid rgba(34,197,94,0.5)',
                color: '#86efac',
                minHeight: '44px',
                padding: '0 16px',
                borderRadius: '999px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.9rem',
              }}
            >
              <CheckCircle2 size={17} aria-hidden="true" /> Downloaded · {remainingDays ?? 30} days left
            </div>

            <button
              onClick={handleClearClick}
              title="Remove download"
              aria-label="Remove download"
              style={{
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                color: '#fca5a5',
                minHeight: '44px',
                padding: '0 14px',
                borderRadius: '999px',
                fontWeight: 600,
                fontSize: '0.9rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(229, 9, 20, 0.3)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(229, 9, 20, 0.15)')}
            >
              <Trash2 size={15} aria-hidden="true" /> Remove
            </button>
          </div>
        ) : (
          <button
            onClick={handleDownload}
            disabled={status === 'DOWNLOADING'}
            style={{
              position: 'relative',
              overflow: 'hidden',
              background: 'rgba(255,255,255,0.06)',
              border: status === 'DOWNLOADING' ? '1px solid var(--primary, #f26422)' : '1px solid rgba(255,255,255,0.12)',
              color: '#f3f4f6',
              minHeight: '44px',
              padding: '0 18px',
              borderRadius: '999px',
              fontWeight: 600,
              cursor: status === 'DOWNLOADING' ? 'wait' : 'pointer',
              transition: 'all 0.2s',
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            {status === 'DOWNLOADING' && (
              <div 
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  bottom: 0,
                  width: `${progress}%`,
                  background: 'linear-gradient(90deg, rgba(242,100,34,0.6), rgba(255,140,83,0.8))',
                  transition: 'width 0.2s ease-out',
                  zIndex: 0
                }}
              />
            )}
            <span style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: '8px' }}>
              {status === 'DOWNLOADING' ? (
                <><Loader2 size={17} className="spin-icon" aria-hidden="true" /> Downloading {progress}%</>
              ) : (
                <><Download size={17} aria-hidden="true" /> Download</>
              )}
            </span>
          </button>
        )
      )}
    </>
  );
}
