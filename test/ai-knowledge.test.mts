import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanCourseSummary, resolveBuiltInBotReply } from '../src/lib/ai-knowledge.ts';

const sampleCourses = [
  {
    id: 'srimadvalmikiramayanam_balakandah',
    title: 'Srimad-Valmiki-Ramayanam Balakandah',
    category: 'Evergreen Epics & Puranas, Ramayana-E-book',
    contentType: 'EBOOK',
    accessLevel: 'PLATINUM',
    description: '<p>Roots of Ramayana &amp; childhood stories of Sri Rama.</p>',
    _count: { episodes: 1 },
  },
  {
    id: 'sanskrit_grammar_101',
    title: 'Foundations of Sanskrit Grammar',
    category: 'Grammar & Vyakarana',
    contentType: 'VIDEO',
    accessLevel: 'FREE',
    description: 'Learn Sandhi, Vibhakti, and Dhatu fundamentals step by step.',
    _count: { episodes: 12 },
  },
];

test('resolveBuiltInBotReply answers child policy with Children Privacy Policy instead of unrelated Ramayana courses', () => {
  const reply = resolveBuiltInBotReply('I want to see child policy', sampleCourses, [], '');
  assert.match(reply, /Children's Privacy Policy/i);
  assert.match(reply, /\/privacy-policy#section-14/);
  assert.doesNotMatch(reply, /Srimad-Valmiki-Ramayanam/);
});

test('resolveBuiltInBotReply handles refund, privacy, terms, certificate verification, and grammar tools cleanly', () => {
  const refundReply = resolveBuiltInBotReply('what is your refund policy?', sampleCourses, [], '');
  assert.match(refundReply, /30-Day Full Refund/i);
  assert.match(refundReply, /\/shipping-and-cancellation-and-refund-policy/);

  const verifyReply = resolveBuiltInBotReply('how do I verify certificate', sampleCourses, [], '');
  assert.match(verifyReply, /\/certificate\/verify/);

  const courseListReply = resolveBuiltInBotReply('What Sanskrit courses do you have?', sampleCourses, [], '');
  assert.match(courseListReply, /\(1 lesson\)/); // singular grammar, not "1 lessons"
  assert.match(courseListReply, /\/explore/);

  const ramayanaReply = resolveBuiltInBotReply('Recommend Ramayana Balakandah ebook', sampleCourses, [], '');
  assert.match(ramayanaReply, /Srimad-Valmiki-Ramayanam Balakandah/);
  assert.equal(cleanCourseSummary('<p>A &amp; B</p>'), 'A & B');
});
