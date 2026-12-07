function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCreditNoteNumber(financialYear: string, sequenceNumber: number): string {
  return `CN/${financialYear}/${String(sequenceNumber).padStart(5, '0')}`;
}

export interface CreditNoteGstReversal {
  refundAmount: number;
  taxableReversed: number;
  cgstRate: number;
  cgstReversed: number;
  sgstRate: number;
  sgstReversed: number;
  igstRate: number;
  igstReversed: number;
  totalTaxReversed: number;
}

/**
 * Computes exact proportional GST reversal for a full or partial refund.
 * Matches domestic Intra-State (9% CGST + 9% SGST), Inter-State (18% IGST), or Export (0%).
 */
export function computeCreditNoteGstReversal(input: {
  refundAmount: number;
  isIntraState: boolean;
  isExport: boolean;
}): CreditNoteGstReversal {
  const refund = Math.max(0, round2(Number(input.refundAmount) || 0));

  if (input.isExport || refund === 0) {
    return {
      refundAmount: refund,
      taxableReversed: refund,
      cgstRate: 0,
      cgstReversed: 0,
      sgstRate: 0,
      sgstReversed: 0,
      igstRate: 0,
      igstReversed: 0,
      totalTaxReversed: 0,
    };
  }

  const taxableReversed = round2(refund / 1.18);
  const totalTaxReversed = round2(refund - taxableReversed);

  if (input.isIntraState) {
    const cgstReversed = round2(totalTaxReversed / 2);
    const sgstReversed = round2(totalTaxReversed - cgstReversed);
    return {
      refundAmount: refund,
      taxableReversed,
      cgstRate: 9,
      cgstReversed,
      sgstRate: 9,
      sgstReversed,
      igstRate: 0,
      igstReversed: 0,
      totalTaxReversed,
    };
  }

  return {
    refundAmount: refund,
    taxableReversed,
    cgstRate: 0,
    cgstReversed: 0,
    sgstRate: 0,
    sgstReversed: 0,
    igstRate: 18,
    igstReversed: totalTaxReversed,
    totalTaxReversed,
  };
}
