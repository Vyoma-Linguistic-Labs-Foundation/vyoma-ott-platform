// Visitor email sign-up helpers and the announcement bar.  Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLeadEmail, normalizeLeadName, normalizeLeadSource, addInterest, maskEmail, csvCell } from '../src/lib/leads-shared.ts';
import { announcementFromSettings } from '../src/lib/announcement.ts';

test('emails are trimmed, lower-cased and validated', () => {
  assert.equal(normalizeLeadEmail('  Rama@Example.ORG '), 'rama@example.org');
  for (const bad of ['', 'nope', 'a@b', 'a b@c.com', '<x>@y.com', 'a@b.c', 42, null, 'x'.repeat(250) + '@a.com']) {
    assert.equal(normalizeLeadEmail(bad), null, String(bad));
  }
});

test('names are cleaned and optional', () => {
  assert.equal(normalizeLeadName('  Sita   Devi '), 'Sita Devi');
  assert.equal(normalizeLeadName('<script>'), 'script');
  assert.equal(normalizeLeadName('   '), null);
  assert.equal(normalizeLeadName(undefined), null);
  assert.equal(normalizeLeadName('a'.repeat(200))?.length, 80);
});

test('unknown sources fall back to footer', () => {
  assert.equal(normalizeLeadSource('upcoming'), 'upcoming');
  assert.equal(normalizeLeadSource('evil'), 'footer');
});

test('interests are added once', () => {
  const base = ['a'];
  assert.equal(addInterest(base, 'a'), base);
  assert.equal(addInterest(base, null), base);
  assert.deepEqual(addInterest(base, 'b'), ['a', 'b']);
});

test('logs and CSV are safe', () => {
  assert.equal(maskEmail('rama@example.org'), 'ra***@example.org');
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell(null), '""');
  assert.equal(csvCell(new Date('2026-12-14T00:00:00Z')), '"2026-12-14T00:00:00.000Z"');
});

test('announcement shows only when on, non-empty and not ended', () => {
  const s = (o: Record<string, string>) => new Map(Object.entries(o));
  const now = Date.parse('2026-12-14T10:00:00Z');
  assert.equal(announcementFromSettings(s({ ANNOUNCEMENT_TEXT: 'Hi' }), now), null);
  assert.equal(announcementFromSettings(s({ ANNOUNCEMENT_ENABLED: 'true', ANNOUNCEMENT_TEXT: '  ' }), now), null);
  assert.equal(announcementFromSettings(s({ ANNOUNCEMENT_ENABLED: 'true', ANNOUNCEMENT_TEXT: 'Sale', ANNOUNCEMENT_ENDS_AT: '2026-12-13T00:00:00Z' }), now), null);
  assert.deepEqual(announcementFromSettings(s({ ANNOUNCEMENT_ENABLED: 'true', ANNOUNCEMENT_TEXT: 'Sale', ANNOUNCEMENT_LINK_URL: '/subscribe', ANNOUNCEMENT_ENDS_AT: '2026-12-31T18:29:00Z' }), now), {
    text: 'Sale', linkUrl: '/subscribe', linkLabel: 'Learn more', tone: 'offer', endsAt: '2026-12-31T18:29:00Z',
  });
  assert.equal(announcementFromSettings(s({ ANNOUNCEMENT_ENABLED: 'true', ANNOUNCEMENT_TEXT: 'New', ANNOUNCEMENT_TONE: 'news' }), now)?.tone, 'news');
});

import { contentLabel, newContentMessage } from '../src/lib/content-label.ts';

test('new-content wording names the content type', () => {
  assert.equal(contentLabel('EBOOK'), 'e-book');
  assert.equal(contentLabel('audiobook'), 'audiobook');
  assert.equal(contentLabel(null), 'course');
  assert.equal(contentLabel('SOMETHING'), 'course');
  const m = newContentMessage({ title: 'Raghuvamsham &amp; Notes ', contentType: 'EBOOK' });
  assert.equal(m.heading, 'New e-book added 🎉');
  assert.equal(m.body, '"Raghuvamsham & Notes" is now available on Vyoma. Tap to open it.');
  assert.equal(m.emailSubject, 'New on Vyoma: Raghuvamsham & Notes');
});
