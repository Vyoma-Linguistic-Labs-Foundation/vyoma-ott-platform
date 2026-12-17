export function roundCurrency2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Razorpay API reports `fee` in subunits (paise) inclusive of `tax` (GST on commission).
 * Normalizes both into major currency units (e.g. INR): commissionFee (excl. GST), gstOnCommission, totalFeeAndTax.
 */
export function normalizeRazorpayFeeAndTax(
  feeSubunits?: number | null,
  taxSubunits?: number | null
): {
  commissionFee: number;
  gstOnCommission: number;
  totalFeeAndTax: number;
} {
  const totalFeePaise = Math.max(0, Number(feeSubunits) || 0);
  const taxPaise = Math.max(0, Number(taxSubunits) || 0);
  const commissionPaise = totalFeePaise >= taxPaise ? totalFeePaise - taxPaise : totalFeePaise;

  const commissionFee = roundCurrency2(commissionPaise / 100);
  const gstOnCommission = roundCurrency2(taxPaise / 100);
  return {
    commissionFee,
    gstOnCommission,
    totalFeeAndTax: roundCurrency2(commissionFee + gstOnCommission),
  };
}

/**
 * Computes exact major-currency (e.g. INR) Gross, Commission Fee, GST on Fee, and Net Settled
 * from a Razorpay `/v1/settlements/recon/combined` transaction item.
 *
 * In Razorpay Recon items:
 * - `credit` - `debit` is the NET balance movement in paise AFTER deducting `fee` (which includes `tax`).
 * - `amount` is the gross transaction amount in settlement currency paise (always positive even on refunds).
 * Therefore for payments: `credit = amount - fee` and `gross = credit - debit + fee = amount`.
 * For refunds (`debit > 0`), `net = credit - debit < 0` and `gross = net + fee` preserves exact batch totals
 * so `grossAmount - gatewayFee - gstOnFee === netDeposit`.
 */
export function computeReconItemAmounts(item: {
  credit?: number | null;
  debit?: number | null;
  amount?: number | string | null;
  fee?: number | null;
  tax?: number | null;
}): {
  grossAmount: number;
  commissionFee: number;
  gstOnCommission: number;
  netAmount: number;
} {
  const feePaise = Math.max(0, Number(item.fee) || 0);
  const feeInfo = normalizeRazorpayFeeAndTax(feePaise, item.tax);
  const hasCreditOrDebit = item.credit != null || item.debit != null;

  if (hasCreditOrDebit) {
    const netPaise = (Number(item.credit) || 0) - (Number(item.debit) || 0);
    const grossPaise = netPaise + feePaise;
    return {
      grossAmount: roundCurrency2(grossPaise / 100),
      commissionFee: feeInfo.commissionFee,
      gstOnCommission: feeInfo.gstOnCommission,
      netAmount: roundCurrency2(netPaise / 100),
    };
  }

  const grossPaise = Number(item.amount) || 0;
  const netPaise = grossPaise - feePaise;
  return {
    grossAmount: roundCurrency2(grossPaise / 100),
    commissionFee: feeInfo.commissionFee,
    gstOnCommission: feeInfo.gstOnCommission,
    netAmount: roundCurrency2(netPaise / 100),
  };
}

export interface SettlementReconciliationResult {
  expectedNet: number;
  gatewayMathVariance: number;
  bankVariance: number | null;
  varianceAmount: number;
  reconciliationStatus: 'MATCHED' | 'MISMATCH' | 'PENDING_BANK_MATCH';
  reason: string;
}

export function evaluateSettlementReconciliation(input: {
  grossAmount: number;
  gatewayFee: number;
  gstOnFee: number;
  netDeposit: number;
  settlementUtr?: string | null;
  bankStatementUtr?: string | null;
  bankDepositAmount?: number | null;
}): SettlementReconciliationResult {
  const expectedNet = roundCurrency2(input.grossAmount - input.gatewayFee - input.gstOnFee);
  const gatewayMathVariance = roundCurrency2(input.netDeposit - expectedNet);

  if (Math.abs(gatewayMathVariance) > 0.01) {
    return {
      expectedNet,
      gatewayMathVariance,
      bankVariance:
        input.bankDepositAmount != null ? roundCurrency2(input.bankDepositAmount - input.netDeposit) : null,
      varianceAmount: gatewayMathVariance,
      reconciliationStatus: 'MISMATCH',
      reason: `Gateway net mismatch of ₹${gatewayMathVariance.toFixed(2)} (Gross - Fee - GST = ₹${expectedNet.toFixed(2)}, reported Net = ₹${input.netDeposit.toFixed(2)})`,
    };
  }

  if (input.bankDepositAmount == null) {
    return {
      expectedNet,
      gatewayMathVariance: 0,
      bankVariance: null,
      varianceAmount: 0,
      reconciliationStatus: 'PENDING_BANK_MATCH',
      reason: 'Awaiting bank statement credit confirmation',
    };
  }

  const bankVariance = roundCurrency2(input.bankDepositAmount - input.netDeposit);
  const cleanSetlUtr = normalizeUtr(input.settlementUtr);
  const cleanBankUtr = normalizeUtr(input.bankStatementUtr);
  const utrConflict = Boolean(cleanSetlUtr && cleanBankUtr && cleanSetlUtr !== cleanBankUtr);

  if (Math.abs(bankVariance) <= 0.01 && !utrConflict) {
    return {
      expectedNet,
      gatewayMathVariance: 0,
      bankVariance: 0,
      varianceAmount: 0,
      reconciliationStatus: 'MATCHED',
      reason: '100% matched across gateway gross, commission + GST, UTR, and bank deposit',
    };
  }

  const reasons: string[] = [];
  if (Math.abs(bankVariance) > 0.01) {
    reasons.push(`Bank deposit variance of ₹${bankVariance.toFixed(2)}`);
  }
  if (utrConflict) {
    reasons.push(`UTR mismatch (${cleanSetlUtr} vs ${cleanBankUtr})`);
  }

  return {
    expectedNet,
    gatewayMathVariance: 0,
    bankVariance,
    varianceAmount: bankVariance,
    reconciliationStatus: 'MISMATCH',
    reason: reasons.join('; '),
  };
}

export interface PreFixSettlementRepairItemInput {
  id: string;
  grossAmount: number;
  gatewayFee: number;
  gstOnFee: number;
  netAmount: number;
}

export interface PreFixSettlementRepairInput {
  grossAmount: number;
  gatewayFee: number;
  gstOnFee: number;
  netDeposit: number;
  utr?: string | null;
  bankStatementUtr?: string | null;
  bankDepositAmount?: number | null;
  items: PreFixSettlementRepairItemInput[];
}

export interface PreFixSettlementRepairPlan {
  grossAmount: number;
  reconciliationStatus: 'MATCHED' | 'MISMATCH' | 'PENDING_BANK_MATCH';
  varianceAmount: number;
  reconciliationNotes: string;
  items: Array<{ id: string; grossAmount: number; netAmount: number }>;
}

/**
 * Detects legacy settlement rows saved before `computeReconItemAmounts`, where Razorpay's net
 * `credit` (`netDeposit`) was mistakenly stored as `grossAmount` and fees/GST were subtracted a second time.
 * Returns repaired parent & item amounts so `Gross - Gateway Fee - GST on Fee === Net Deposit`.
 */
export function buildPreFixSettlementRepair(
  settlement: PreFixSettlementRepairInput
): PreFixSettlementRepairPlan | null {
  const totalFeeAndTax = roundCurrency2(settlement.gatewayFee + settlement.gstOnFee);
  if (settlement.items.length === 0 || totalFeeAndTax <= 0) {
    return null;
  }

  // Only target rows where Gross was saved as Net (`grossAmount ≈ netDeposit`) despite positive fees.
  if (Math.abs(settlement.grossAmount - settlement.netDeposit) > 0.02) {
    return null;
  }

  const oldItemGrossSum = roundCurrency2(
    settlement.items.reduce((sum, item) => sum + item.grossAmount, 0)
  );
  if (Math.abs(oldItemGrossSum - settlement.netDeposit) > 0.02) {
    return null;
  }

  const everyItemUsedDoubleSubtractedNet = settlement.items.every(
    (item) =>
      Math.abs(
        item.netAmount - roundCurrency2(item.grossAmount - item.gatewayFee - item.gstOnFee)
      ) <= 0.02
  );
  if (!everyItemUsedDoubleSubtractedNet) {
    return null;
  }

  const repairedItems = settlement.items.map((item) => {
    const itemNet = roundCurrency2(item.grossAmount);
    const itemGross = roundCurrency2(itemNet + item.gatewayFee + item.gstOnFee);
    return { id: item.id, grossAmount: itemGross, netAmount: itemNet };
  });

  const repairedGross = roundCurrency2(settlement.netDeposit + totalFeeAndTax);
  const evaluation = evaluateSettlementReconciliation({
    grossAmount: repairedGross,
    gatewayFee: settlement.gatewayFee,
    gstOnFee: settlement.gstOnFee,
    netDeposit: settlement.netDeposit,
    settlementUtr: settlement.utr,
    bankStatementUtr: settlement.bankStatementUtr,
    bankDepositAmount: settlement.bankDepositAmount,
  });

  return {
    grossAmount: repairedGross,
    reconciliationStatus: evaluation.reconciliationStatus,
    varianceAmount: evaluation.varianceAmount,
    reconciliationNotes: evaluation.reason,
    items: repairedItems,
  };
}

export function normalizeUtr(raw?: string | null): string {
  return (raw || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
}

export interface ParsedBankRow {
  utr: string;
  creditAmount: number;
  creditDate: Date | null;
  narration: string;
  rawLine: number;
}

export function parseCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseAmount(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[₹$,\s]/g, '').replace(/^\((.*)\)$/, '-$1');
  const num = Number(cleaned);
  return Number.isFinite(num) ? roundCurrency2(num) : 0;
}

function parseFlexibleDate(raw?: string): Date | null {
  const s = (raw || '').trim();
  if (!s) return null;

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]) - 1;
    const year = Number(dmy[3]);
    const dt = new Date(Date.UTC(year, month, day));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function extractUtrFromNarration(narration: string): string {
  const setlMatch = narration.match(/setl_[A-Za-z0-9]+/i);
  if (setlMatch) return setlMatch[0];

  const tokens = narration.toUpperCase().match(/[A-Z0-9]{10,24}/g) || [];
  // Prefer alphanumeric UTRs or 12+ digit bank UTRs
  const withDigits = tokens.find((t) => /\d{4,}/.test(t));
  return withDigits || '';
}

/**
 * Parses uploaded Indian bank statement CSVs (`UTR/Ref`, `Date`, `Credit/Deposit Amount`, `Narration`)
 * into normalized credit rows for payout matching.
 */
export function parseBankStatementCsv(csvText: string): ParsedBankRow[] {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) return [];

  const headers = parseCsvRow(lines[0]).map((h) => h.toLowerCase());
  const findCol = (patterns: RegExp[], exclude?: RegExp) => {
    for (const rx of patterns) {
      const idx = headers.findIndex((h) => rx.test(h) && !(exclude && exclude.test(h)));
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const utrIdx = findCol([/\butr\b/, /utr/, /\bref/, /txn.*id/, /transaction.*id/, /cheque/]);
  const creditIdx = findCol([/credit/, /deposit/, /\bcr\b/, /amount/], /\bdebit\b|\bdr\b/);
  const debitIdx = findCol([/\bdebit\b/, /\bdr\b/]);
  const dateIdx = findCol([/credit.*date/, /value.*date/, /txn.*date/, /date/]);
  const narrationIdx = findCol([/narration/, /description/, /particulars/, /remark/]);

  const rows: ParsedBankRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvRow(lines[i]);
    if (cells.length === 0) continue;

    let creditAmount = creditIdx >= 0 ? parseAmount(cells[creditIdx]) : 0;
    const debitAmount = debitIdx >= 0 && debitIdx !== creditIdx ? parseAmount(cells[debitIdx]) : 0;
    if (creditAmount <= 0 || (debitAmount > 0 && creditIdx === debitIdx)) {
      continue;
    }

    const narration = narrationIdx >= 0 ? cells[narrationIdx] || '' : cells.join(' ');
    const explicitUtr = utrIdx >= 0 ? (cells[utrIdx] || '').trim() : '';
    const utr = explicitUtr || extractUtrFromNarration(narration);
    const creditDate = dateIdx >= 0 ? parseFlexibleDate(cells[dateIdx]) : null;

    rows.push({
      utr: utr.trim(),
      creditAmount,
      creditDate,
      narration,
      rawLine: i + 1,
    });
  }

  return rows;
}

export function matchSettlementToBankRows(
  settlement: {
    settlementId: string;
    utr?: string | null;
    settlementDate: Date | string;
    grossAmount: number;
    gatewayFee: number;
    gstOnFee: number;
    netDeposit: number;
  },
  bankRows: ParsedBankRow[]
): {
  matchedRow: ParsedBankRow | null;
  evaluation: SettlementReconciliationResult;
} {
  const cleanSetlId = settlement.settlementId.trim().toUpperCase();
  const cleanSetlUtr = normalizeUtr(settlement.utr);

  // 1. Primary Match: UTR or Settlement ID in bank row
  let matchedRow: ParsedBankRow | null =
    bankRows.find((row) => {
      const rowUtr = normalizeUtr(row.utr);
      const rowNarr = row.narration.toUpperCase();
      if (cleanSetlUtr && rowUtr && rowUtr === cleanSetlUtr) return true;
      if (cleanSetlUtr && rowNarr.includes(cleanSetlUtr)) return true;
      if (cleanSetlId && rowNarr.includes(cleanSetlId)) return true;
      return false;
    }) || null;

  // 2. Fallback Match: Unique credit row within ±3 days matching exact Net Deposit Amount
  if (!matchedRow) {
    const setlTime = new Date(settlement.settlementDate).getTime();
    const candidates = bankRows.filter((row) => {
      if (Math.abs(row.creditAmount - settlement.netDeposit) > 0.01) return false;
      if (!row.creditDate) return true;
      const daysDiff = Math.abs(row.creditDate.getTime() - setlTime) / (1000 * 60 * 60 * 24);
      return daysDiff <= 3;
    });
    if (candidates.length === 1) {
      matchedRow = candidates[0];
    }
  }

  const evaluation = evaluateSettlementReconciliation({
    grossAmount: settlement.grossAmount,
    gatewayFee: settlement.gatewayFee,
    gstOnFee: settlement.gstOnFee,
    netDeposit: settlement.netDeposit,
    settlementUtr: settlement.utr,
    bankStatementUtr: matchedRow?.utr || null,
    bankDepositAmount: matchedRow ? matchedRow.creditAmount : null,
  });

  return { matchedRow, evaluation };
}
