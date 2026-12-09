import type { Metadata } from 'next';
import GenreShowcase from '../components/GenreShowcase';
import { MEDIA_HUB_CONFIGS } from '@/lib/seo-categories';
import { buildPageMetadata } from '@/lib/seo-schema';

export const revalidate = 60;

const cfg = MEDIA_HUB_CONFIGS.GAME;

export const metadata: Metadata = buildPageMetadata({
  title: cfg.metaTitle,
  description: cfg.metaDescription,
  path: cfg.path,
  keywords: cfg.keywords,
});

export default function GameGenrePage() {
  return (
    <GenreShowcase
      contentType="GAME"
      title={`🎮 ${cfg.heading}`}
      description={cfg.subtitle}
    />
  );
}
