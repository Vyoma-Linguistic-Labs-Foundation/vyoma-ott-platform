import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCertificateRecipient,
  maskEmailForPublicCertificate,
  normalizeCertificateCode,
} from '../src/lib/certificate-verify.ts';

test('normalizeCertificateCode trims whitespace and decodes URI sequences safely', () => {
  assert.equal(normalizeCertificateCode('  VYOMA-CERT-1A2B3C4D  '), 'VYOMA-CERT-1A2B3C4D');
  assert.equal(normalizeCertificateCode('VYOMA%2DCERT%2D99'), 'VYOMA-CERT-99');
  assert.equal(normalizeCertificateCode('100%bad'), '100%bad');
  assert.equal(normalizeCertificateCode(null), '');
});

test('formatCertificateRecipient shows full learner name or masks raw email publicly', () => {
  assert.equal(
    formatCertificateRecipient({ name: 'Arjuna Pandava', email: 'arjuna@example.com' }),
    'Arjuna Pandava'
  );
  assert.equal(
    formatCertificateRecipient({ name: '', email: 'prasanna@vyoma.org' }),
    'pr***@vyoma.org'
  );
  assert.equal(maskEmailForPublicCertificate('a@b.in'), 'a***@b.in');
  assert.equal(formatCertificateRecipient(null), 'Verified Scholar');
});
