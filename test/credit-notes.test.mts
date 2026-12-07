import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCreditNoteNumber,
  computeCreditNoteGstReversal,
} from '../src/lib/credit-notes.ts';
import { ownsCourse } from '../src/lib/access.ts';

test('formatCreditNoteNumber formats unbroken FY sequence CN/YY-YY/00001', () => {
  assert.equal(formatCreditNoteNumber('26-27', 1), 'CN/26-27/00001');
  assert.equal(formatCreditNoteNumber('26-27', 42), 'CN/26-27/00042');
});

test('computeCreditNoteGstReversal computes exact GST reversal for local, interstate, and export refunds', () => {
  // Local Karnataka refund: Rs 1180 -> Taxable 1000, CGST 90, SGST 90
  const local = computeCreditNoteGstReversal({
    refundAmount: 1180,
    isIntraState: true,
    isExport: false,
  });
  assert.equal(local.taxableReversed, 1000);
  assert.equal(local.cgstRate, 9);
  assert.equal(local.cgstReversed, 90);
  assert.equal(local.sgstRate, 9);
  assert.equal(local.sgstReversed, 90);
  assert.equal(local.igstReversed, 0);

  // Inter-state partial refund: Rs 590 -> Taxable 500, IGST 90
  const inter = computeCreditNoteGstReversal({
    refundAmount: 590,
    isIntraState: false,
    isExport: false,
  });
  assert.equal(inter.taxableReversed, 500);
  assert.equal(inter.igstRate, 18);
  assert.equal(inter.igstReversed, 90);
  assert.equal(inter.cgstReversed, 0);
  assert.equal(inter.sgstReversed, 0);

  // Overseas Export refund: $50 -> 0 GST reversed
  const exp = computeCreditNoteGstReversal({
    refundAmount: 50,
    isIntraState: false,
    isExport: true,
  });
  assert.equal(exp.taxableReversed, 50);
  assert.equal(exp.totalTaxReversed, 0);
});

test('ownsCourse blocks access on refunded (accessRevoked) purchases while preserving record', () => {
  assert.equal(
    ownsCourse({ purchases: [{ courseId: 'c1', accessRevoked: true }] }, 'c1'),
    false
  );
  assert.equal(
    ownsCourse({ purchases: [{ courseId: 'c1', accessRevoked: false }] }, 'c1'),
    true
  );
});
