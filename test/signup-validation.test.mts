import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePhone } from '../src/lib/phoneValidation.ts';
import { checkEmailBasics } from '../src/lib/email-check.ts';

test('phone: real numbers for the chosen country pass and are saved in one format (A)', () => {
  assert.deepEqual(validatePhone('+91 98450 12345'), { isValid: true, normalized: '+919845012345' });
  assert.equal(validatePhone('9845012345').normalized, '+919845012345'); // no "+" = India
  assert.equal(validatePhone('+44 7911 123456').isValid, true);           // UK mobile
  assert.equal(validatePhone('+44 7700 900123').isValid, false);          // UK fictional (TV/film) range
  assert.equal(validatePhone('+971 50 123 4567').isValid, true);          // UAE mobile
  assert.equal(validatePhone('+1 415 555 2671').isValid, true);           // US
  assert.equal(validatePhone('+44 12345').isValid, false);                // too short for UK
  assert.equal(validatePhone('+91 98450 1234').isValid, false);           // 9-digit Indian
  assert.equal(validatePhone('+971 1234567890123').isValid, false);       // too long for UAE
  assert.equal(validatePhone('+91 9999999999').isValid, false);           // dummy
  assert.equal(validatePhone('').isValid, true);                          // optional field stays optional
});

test('email basics: typos suggested, throwaway inboxes blocked (B)', () => {
  assert.equal(checkEmailBasics('ravi@gmail.com').ok, true);
  const typo = checkEmailBasics('ravi@gmial.com');
  assert.equal(typo.ok, false); assert.equal(typo.suggestion, 'ravi@gmail.com');
  assert.equal(checkEmailBasics('x@mailinator.com').ok, false);
  assert.equal(checkEmailBasics('not-an-email').ok, false);
  assert.equal(checkEmailBasics('a@b.c').ok, false);
});

test('profile phone: saved numbers split back into country + local part', async () => {
  const { splitPhoneNumber, composePhoneNumber } = await import('../src/lib/country-codes.ts');
  assert.deepEqual(splitPhoneNumber('+919845012345'), { iso: 'IN', local: '9845012345' });
  assert.deepEqual(splitPhoneNumber('9845012345'), { iso: 'IN', local: '9845012345' });      // old, no code
  assert.deepEqual(splitPhoneNumber('919845012345'), { iso: 'IN', local: '9845012345' });
  assert.deepEqual(splitPhoneNumber('+971501234567'), { iso: 'AE', local: '501234567' });   // longest code wins
  assert.deepEqual(splitPhoneNumber('+447911123456'), { iso: 'GB', local: '7911123456' });
  assert.equal(splitPhoneNumber('+14155552671').iso, 'US');
  assert.deepEqual(splitPhoneNumber(null), { iso: 'IN', local: '' });
  // Round trip: what the form sends back equals what was saved
  for (const n of ['+919845012345', '+971501234567', '+447911123456']) {
    const { iso, local } = splitPhoneNumber(n);
    const dial = { IN: '+91', AE: '+971', GB: '+44' }[iso as 'IN' | 'AE' | 'GB'];
    assert.equal(composePhoneNumber(dial, local), n);
  }
});
