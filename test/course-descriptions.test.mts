import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCourseDescription,
  getCardDescriptionSnippet,
  isPlaceholderDescription,
  realDescription,
  stripHtmlToText,
  validateBulkCourseRows,
  validateProductDescription,
} from '../src/lib/course-text.ts';
import { resolveEffectiveContentType } from '../src/lib/content-classification.ts';

test('isPlaceholderDescription detects all WordPress migration placeholders', () => {
  assert.equal(isPlaceholderDescription(''), true);
  assert.equal(isPlaceholderDescription('   '), true);
  assert.equal(isPlaceholderDescription(null), true);
  assert.equal(isPlaceholderDescription('Imported premium module.'), true);
  assert.equal(isPlaceholderDescription('Imported premium product'), true);
  assert.equal(isPlaceholderDescription('Interactive Sanskrit learning course and module.'), true);
  assert.equal(isPlaceholderDescription('WordPress Imported Module description placeholder.'), true);
  assert.equal(isPlaceholderDescription('Digital educational flipbook / document.'), true);
  assert.equal(isPlaceholderDescription('Interactive curriculum viewer.'), true);
  assert.equal(
    isPlaceholderDescription('Detailed 23-part English discourse on the Ayodhyakanda of Srimad Valmiki Ramayana.'),
    false
  );
});

test('realDescription and validateProductDescription reject blanks and placeholders', () => {
  assert.equal(realDescription('Interactive Sanskrit learning course and module.'), '');
  assert.equal(realDescription('  Srimad Bhagavatam study module  '), 'Srimad Bhagavatam study module');

  const bad = validateProductDescription('Imported premium module.');
  assert.equal(bad.valid, false);

  const ok = validateProductDescription('  A structured guide to Sanskrit grammar.  ');
  assert.deepEqual(ok, { valid: true, description: 'A structured guide to Sanskrit grammar.' });
});

test('getCardDescriptionSnippet strips HTML, decodes entities, and truncates cleanly', () => {
  assert.equal(getCardDescriptionSnippet('Imported premium module.'), '');
  assert.equal(
    getCardDescriptionSnippet('<p>Learn <strong>Sanskrit &amp; Culture</strong>&nbsp;today.</p>', 80),
    'Learn Sanskrit & Culture today.'
  );
  const longText = 'A'.repeat(150);
  const snippet = getCardDescriptionSnippet(longText, 50);
  assert.equal(snippet.length <= 50, true);
  assert.equal(snippet.endsWith('…'), true);
});

test('formatCourseDescription decodes entities and preserves paragraph breaks without truncation', () => {
  const input = '<p>First &amp; main paragraph&rsquo;s start.</p>\n&nbsp;\n<p>Second paragraph<br />Second line</p>';
  assert.equal(
    formatCourseDescription(input),
    'First & main paragraph’s start.\n\nSecond paragraph\nSecond line'
  );
  assert.equal(formatCourseDescription('Imported premium module.'), '');
});

test('validateBulkCourseRows rejects Untitled Imported or missing descriptions', () => {
  const badUntitled = validateBulkCourseRows([
    { title: '', description: 'Some description', category: 'Video' },
  ]);
  assert.equal(badUntitled.valid, false);

  const badExplicitUntitled = validateBulkCourseRows([
    { title: 'Untitled Imported', description: 'Some description' },
  ]);
  assert.equal(badExplicitUntitled.valid, false);

  const badMissingDesc = validateBulkCourseRows([
    { title: 'Bhagavad Gita Video', description: 'Imported premium module.' },
  ]);
  assert.equal(badMissingDesc.valid, false);

  // Accepts aliased headers, skips trailing blank rows, strips HTML
  const good = validateBulkCourseRows([
    {
      Title: 'Ramayana Companion',
      'Short Description': '<p>Companion e-book &amp; study resource for Valmiki Ramayana.</p>',
      Genre: 'Evergreen Epics & Puranas',
      Type: 'EBOOK',
      Tier: 'FREE',
    },
    { Title: '', 'Short Description': '' },
  ], resolveEffectiveContentType);
  assert.equal(good.valid, true);
  if (good.valid) {
    assert.equal(good.rows.length, 1);
    assert.equal(good.rows[0].title, 'Ramayana Companion');
    assert.equal(
      good.rows[0].description,
      stripHtmlToText('<p>Companion e-book &amp; study resource for Valmiki Ramayana.</p>')
    );
    assert.equal(good.rows[0].category, 'Evergreen Epics & Puranas');
    assert.equal(good.rows[0].contentType, 'EBOOK');
  }
});
