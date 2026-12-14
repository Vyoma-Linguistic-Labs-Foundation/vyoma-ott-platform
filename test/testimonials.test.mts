import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampTestimonialRating,
  normalizeTestimonialStatus,
  serializeAdminTestimonial,
  validateAdminTestimonialInput,
} from '../src/lib/testimonials.ts';

test('normalizeTestimonialStatus accepts valid statuses case-insensitively and rejects invalid ones', () => {
  assert.equal(normalizeTestimonialStatus('approved'), 'APPROVED');
  assert.equal(normalizeTestimonialStatus(' PENDING '), 'PENDING');
  assert.equal(normalizeTestimonialStatus('Rejected'), 'REJECTED');
  assert.equal(normalizeTestimonialStatus('INVALID'), null);
  assert.equal(normalizeTestimonialStatus(null), null);
});

test('clampTestimonialRating keeps stars safely within 1..5', () => {
  assert.equal(clampTestimonialRating(5), 5);
  assert.equal(clampTestimonialRating('4'), 4);
  assert.equal(clampTestimonialRating(99), 5);
  assert.equal(clampTestimonialRating(-3), 1);
  assert.equal(clampTestimonialRating('not-a-number'), 5);
});

test('validateAdminTestimonialInput validates required fields and normalizes values', () => {
  assert.deepEqual(
    validateAdminTestimonialInput({ name: '   ', content: 'Great!' }),
    { ok: false, error: 'Author name and testimonial content are required.' }
  );

  const valid = validateAdminTestimonialInput({
    name: '  Prarthana ',
    role: '  ',
    content: '  It was good and unique experience ',
    rating: '8',
    status: 'approved',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.data, {
      name: 'Prarthana',
      role: null,
      content: 'It was good and unique experience',
      rating: 5,
      status: 'APPROVED',
    });
  }
});

test('serializeAdminTestimonial produces ISO date, clamps rating, and omits large avatar blobs', () => {
  const createdAt = new Date('2026-12-07T07:58:01.000Z');
  const dto = serializeAdminTestimonial({
    id: 't-1',
    userId: 'u-1',
    name: 'Teena Test',
    role: 'Tester',
    content: 'I am just exploring',
    rating: 10,
    status: 'PENDING',
    createdAt,
    // @ts-expect-error verify extra avatarUrl field is omitted from admin DTO
    avatarUrl: 'data:image/jpeg;base64,/9j/HUGE_BASE64',
  });

  assert.deepEqual(dto, {
    id: 't-1',
    userId: 'u-1',
    name: 'Teena Test',
    role: 'Tester',
    content: 'I am just exploring',
    rating: 5,
    status: 'PENDING',
    createdAt: '2026-12-07T07:58:01.000Z',
  });
  assert.equal('avatarUrl' in dto, false);
});
