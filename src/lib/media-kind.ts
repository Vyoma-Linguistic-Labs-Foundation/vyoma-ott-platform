// How an episode's media is played. Shared by the player (iframe vs <video>) and by
// /api/progress (which completion rule applies), so both always agree.

/** Takes the src out of a pasted <iframe> embed and strips stray escapes and whitespace. */
export function cleanMediaUrl(raw: string | null | undefined): string {
  let url = (raw || '').trim();
  if (url.toLowerCase().includes('<iframe')) {
    const match = url.match(/src=["']([^"']+)["']/i);
    if (match && match[1]) url = match[1];
  }
  return url.replace(/\\"/g, '"').replace(/\\/g, '').replace(/[\r\n]+/g, '').trim();
}

const VIDEO_EXTS = ['.mp4', '.m3u8', '.webm', '.mov', '.ogv', '.m4v', '.mpd', '.avi'];
const AUDIO_EXTS = ['.mp3', '.wav', '.ogg'];

const hasExt = (lowerUrl: string, ext: string) => lowerUrl.endsWith(ext) || lowerUrl.includes(`${ext}?`);

export function detectMediaKind(cleanUrl: string) {
  const lowerUrl = cleanUrl.toLowerCase();
  const isPdf = hasExt(lowerUrl, '.pdf');
  const isAudioFormat = AUDIO_EXTS.some(ext => hasExt(lowerUrl, ext));
  const isYouTube = lowerUrl.includes('youtube.com') || lowerUrl.includes('youtu.be');
  const isVimeo = lowerUrl.includes('vimeo.com');
  const isEmbedVideo = isYouTube || isVimeo;
  const isVideoFormat = VIDEO_EXTS.some(ext => hasExt(lowerUrl, ext));
  const isHtml = lowerUrl.endsWith('.html') || lowerUrl.endsWith('.htm') || lowerUrl.includes('index.html') ||
    lowerUrl.includes('story_html5.html') || lowerUrl.includes('/flipbooks/') || lowerUrl.includes('/flipbook/') ||
    (!isPdf && !isAudioFormat && !isVideoFormat && !isEmbedVideo && (lowerUrl.startsWith('http://') || lowerUrl.startsWith('https://')));
  // Audio is played by the native <video> element; everything else here is shown in an iframe,
  // where the page cannot see real playback progress (games, flipbooks/eBooks, PDFs, YouTube/Vimeo).
  const isNonNativeVideo = isHtml || isPdf || isEmbedVideo;
  return { lowerUrl, isPdf, isAudioFormat, isYouTube, isVimeo, isEmbedVideo, isVideoFormat, isHtml, isNonNativeVideo };
}
