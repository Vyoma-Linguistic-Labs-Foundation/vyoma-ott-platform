import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPreFixSettlementRepair,
  computeReconItemAmounts,
  normalizeRazorpayFeeAndTax,
  evaluateSettlementReconciliation,
  parseBankStatementCsv,
  matchSettlementToBankRows,
} from '../src/lib/reconciliation.ts';

test('computeReconItemAmounts extracts gross, commission, gst, and net accurately from Razorpay recon items', () => {
  // UPI payment: Razorpay amount=49000, credit=48174 (after fee=826 incl tax=126)
  const upi = computeReconItemAmounts({ amount: 49000, credit: 48174, debit: 0, fee: 826, tax: 126 });
  assert.deepEqual(upi, { grossAmount: 490, commissionFee: 7, gstOnCommission: 1.26, netAmount: 481.74 });

  // Card payment where Razorpay reports tax=0 and combined fee=1947
  const card = computeReconItemAmounts({ amount: 49900, credit: 47953, debit: 0, fee: 1947, tax: 0 });
  assert.deepEqual(card, { grossAmount: 499, commissionFee: 19.47, gstOnCommission: 0, netAmount: 479.53 });

  // International USD payment settled in INR paise
  const usdInInr = computeReconItemAmounts({ amount: 227747, credit: 217266, debit: 0, fee: 10481, tax: 1598 });
  assert.deepEqual(usdInInr, { grossAmount: 2277.47, commissionFee: 88.83, gstOnCommission: 15.98, netAmount: 2172.66 });

  // Refund debit row: Razorpay sets debit=49900, credit=0, amount=49900
  const refund = computeReconItemAmounts({ amount: 49900, credit: 0, debit: 49900, fee: 0, tax: 0 });
  assert.deepEqual(refund, { grossAmount: -499, commissionFee: 0, gstOnCommission: 0, netAmount: -499 });

  // Batch check: payment + refund keeps Gateway Net Math at 0 variance
  const batchGross = upi.grossAmount + refund.grossAmount;
  const batchFee = upi.commissionFee + refund.commissionFee;
  const batchGst = upi.gstOnCommission + refund.gstOnCommission;
  const batchNet = Number((upi.netAmount + refund.netAmount).toFixed(2));
  const batchEval = evaluateSettlementReconciliation({
    grossAmount: batchGross,
    gatewayFee: batchFee,
    gstOnFee: batchGst,
    netDeposit: batchNet,
  });
  assert.equal(batchEval.gatewayMathVariance, 0);
  assert.equal(batchEval.reconciliationStatus, 'PENDING_BANK_MATCH');

  // Synthetic fallback without credit/debit fields
  const fallback = computeReconItemAmounts({ amount: 100000, fee: 2360, tax: 360 });
  assert.deepEqual(fallback, { grossAmount: 1000, commissionFee: 20, gstOnCommission: 3.6, netAmount: 976.4 });
});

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

test('buildPreFixSettlementRepair repairs legacy 2172.66/88.83/15.98 double-deduction rows so Gross - Fee - GST === Net', () => {
  const repair = buildPreFixSettlementRepair({
    grossAmount: 2172.66,
    gatewayFee: 88.83,
    gstOnFee: 15.98,
    netDeposit: 2172.66,
    utr: 'dcdmtp3v095s72t1mnng',
    items: [
      {
        id: 'item_1',
        grossAmount: 2172.66,
        gatewayFee: 88.83,
        gstOnFee: 15.98,
        netAmount: 2067.85,
      },
    ],
  });

  assert.ok(repair);
  assert.equal(repair.grossAmount, 2277.47);
  assert.equal(repair.varianceAmount, 0);
  assert.equal(repair.reconciliationStatus, 'PENDING_BANK_MATCH');
  assert.deepEqual(repair.items, [
    { id: 'item_1', grossAmount: 2277.47, netAmount: 2172.66 },
  ]);

  // Does not alter already-accurate settlements
  const alreadyValid = buildPreFixSettlementRepair({
    grossAmount: 2277.47,
    gatewayFee: 88.83,
    gstOnFee: 15.98,
    netDeposit: 2172.66,
    items: [
      {
        id: 'item_1',
        grossAmount: 2277.47,
        gatewayFee: 88.83,
        gstOnFee: 15.98,
        netAmount: 2172.66,
      },
    ],
  });
  assert.equal(alreadyValid, null);
});
