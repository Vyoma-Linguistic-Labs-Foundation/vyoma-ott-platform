import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRazorpayFeeAndTax,
  evaluateSettlementReconciliation,
  parseBankStatementCsv,
  matchSettlementToBankRows,
} from '../src/lib/reconciliation.ts';

test('normalizeRazorpayFeeAndTax separates commission fee and GST on commission cleanly', () => {
  // Razorpay reports fee=2360 paise (Rs 23.60 total deducted = Rs 20.00 fee + Rs 3.60 18% GST), tax=360 paise
  const res = normalizeRazorpayFeeAndTax(2360, 360);
  assert.equal(res.commissionFee, 20);
  assert.equal(res.gstOnCommission, 3.6);
  assert.equal(res.totalFeeAndTax, 23.6);
});

test('evaluateSettlementReconciliation validates 100% match and catches variances', () => {
  const ok = evaluateSettlementReconciliation({
    grossAmount: 1000,
    gatewayFee: 20,
    gstOnFee: 3.6,
    netDeposit: 976.4,
    settlementUtr: 'AXISCN0123456789',
    bankStatementUtr: 'axiscn0123456789',
    bankDepositAmount: 976.4,
  });
  assert.equal(ok.reconciliationStatus, 'MATCHED');
  assert.equal(ok.varianceAmount, 0);

  const bankShort = evaluateSettlementReconciliation({
    grossAmount: 1000,
    gatewayFee: 20,
    gstOnFee: 3.6,
    netDeposit: 976.4,
    settlementUtr: 'AXISCN0123456789',
    bankStatementUtr: 'AXISCN0123456789',
    bankDepositAmount: 970,
  });
  assert.equal(bankShort.reconciliationStatus, 'MISMATCH');
  assert.equal(bankShort.varianceAmount, -6.4);

  const gatewayBad = evaluateSettlementReconciliation({
    grossAmount: 1000,
    gatewayFee: 20,
    gstOnFee: 3.6,
    netDeposit: 975,
  });
  assert.equal(gatewayBad.reconciliationStatus, 'MISMATCH');
  assert.equal(gatewayBad.varianceAmount, -1.4);
});

test('parseBankStatementCsv and matchSettlementToBankRows reconcile bank CSV payouts 100%', () => {
  const csv = [
    'Txn Date,Narration,UTR Number,Debit Amount,Credit Amount',
    '05/12/2026,"RAZORPAY PAYOUT NEFT",HDFCR52026120500112233,,9764.00',
    '05/12/2026,"BANK CHARGES",,50.00,',
    '06/12/2026,"RAZORPAY setl_ABC123XYZ",HDFCR52026120600998877,,4882.00',
  ].join('\n');

  const parsed = parseBankStatementCsv(csv);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].utr, 'HDFCR52026120500112233');
  assert.equal(parsed[0].creditAmount, 9764);

  const m1 = matchSettlementToBankRows(
    {
      settlementId: 'setl_999',
      utr: 'HDFCR52026120500112233',
      settlementDate: '2026-12-05T10:00:00Z',
      grossAmount: 10000,
      gatewayFee: 200,
      gstOnFee: 36,
      netDeposit: 9764,
    },
    parsed
  );
  assert.equal(m1.evaluation.reconciliationStatus, 'MATCHED');
  assert.equal(m1.matchedRow?.creditAmount, 9764);

  const m2 = matchSettlementToBankRows(
    {
      settlementId: 'setl_ABC123XYZ',
      utr: null,
      settlementDate: '2026-12-06T10:00:00Z',
      grossAmount: 5000,
      gatewayFee: 100,
      gstOnFee: 18,
      netDeposit: 4882,
    },
    parsed
  );
  assert.equal(m2.evaluation.reconciliationStatus, 'MATCHED');
  assert.equal(m2.matchedRow?.utr, 'HDFCR52026120600998877');
});
