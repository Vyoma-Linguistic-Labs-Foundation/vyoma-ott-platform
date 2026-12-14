/** Site-wide announcement bar settings (pure; no database), shared by the layout, admin and tests. */

export type Announcement = { text: string; linkUrl: string; linkLabel: string; tone: 'offer' | 'news'; endsAt: string | null };

export const ANNOUNCEMENT_KEYS = ['ANNOUNCEMENT_ENABLED', 'ANNOUNCEMENT_TEXT', 'ANNOUNCEMENT_LINK_URL', 'ANNOUNCEMENT_LINK_LABEL', 'ANNOUNCEMENT_TONE', 'ANNOUNCEMENT_ENDS_AT'] as const;

/** The site-wide announcement, or null when it is off, empty or past its end date. */
export function announcementFromSettings(settings: Map<string, string>, now = Date.now()): Announcement | null {
  if (settings.get('ANNOUNCEMENT_ENABLED') !== 'true') return null;
  const text = (settings.get('ANNOUNCEMENT_TEXT') || '').trim();
  if (!text) return null;
  const endsAt = settings.get('ANNOUNCEMENT_ENDS_AT') || null;
  if (endsAt && !Number.isNaN(Date.parse(endsAt)) && Date.parse(endsAt) < now) return null;
  return {
    text,
    linkUrl: (settings.get('ANNOUNCEMENT_LINK_URL') || '').trim(),
    linkLabel: (settings.get('ANNOUNCEMENT_LINK_LABEL') || '').trim() || 'Learn more',
    tone: settings.get('ANNOUNCEMENT_TONE') === 'news' ? 'news' : 'offer',
    endsAt,
  };
}
