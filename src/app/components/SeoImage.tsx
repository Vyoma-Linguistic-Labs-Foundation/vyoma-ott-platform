import Image, { type ImageProps } from 'next/image';

type SeoImageProps = Omit<ImageProps, 'src' | 'alt'> & {
  src?: string | null;
  alt: string;
  fallbackSrc?: string;
};

function shouldSkipOptimizer(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('http://')) {
    return true;
  }
  const lower = url.toLowerCase();
  if (lower.includes('placehold.co') || lower.endsWith('.svg') || lower.includes('.svg?')) {
    return true;
  }
  return false;
}

export default function SeoImage({
  src,
  alt,
  fallbackSrc = '/assets/Balakanda.jpg',
  unoptimized,
  ...rest
}: SeoImageProps) {
  const resolvedSrc = (src || '').trim() || fallbackSrc;
  const computedUnoptimized = unoptimized ?? shouldSkipOptimizer(resolvedSrc);

  return (
    <Image
      src={resolvedSrc}
      alt={alt || 'Vyoma Digital Sanskrit artwork'}
      unoptimized={computedUnoptimized}
      {...rest}
    />
  );
}
