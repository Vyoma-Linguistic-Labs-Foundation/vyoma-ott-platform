import { buildPageMetadata } from '@/lib/seo-schema';

export const metadata = buildPageMetadata({
  title: 'About Vyoma Foundation — Digital Sanskrit & Sanskrit From Home',
  description:
    'Discover how Vyoma Linguistic Labs Foundation preserves Samskrita, Samskriti, and Samskara through Digital Sanskrit OTT streaming and Sanskrit From Home courses.',
  path: '/about-us',
  keywords: [
    'Vyoma Linguistic Labs Foundation',
    'Digital Sanskrit OTT',
    'Sanskrit From Home',
    'non-profit Sanskrit education',
  ],
  imageAlt: 'Vyoma Linguistic Labs Foundation — About Us',
});

export default function AboutUsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
