export const VYOMA_COMPANY_INFO = {
  name: 'Vyoma Linguistic Labs Foundation',
  addressLine1: '155, 4th Cross Rd, Govindaraja Nagar Ward,',
  addressLine2: 'GKW Layout, Vijayanagar, Bengaluru, Karnataka 560040',
  gstin: '29AAECV2657F1Z4',
  pan: 'AAECV2657F',
  stateName: 'Karnataka',
  stateCode: '29',
  email: 'support@vyomalabs.in',
} as const;

export interface IndianGstState {
  code: string;
  name: string;
  aliases?: string[];
}

export const INDIAN_GST_STATES: IndianGstState[] = [
  { code: '01', name: 'Jammu and Kashmir', aliases: ['jk', 'jammu & kashmir'] },
  { code: '02', name: 'Himachal Pradesh', aliases: ['hp'] },
  { code: '03', name: 'Punjab', aliases: ['pb'] },
  { code: '04', name: 'Chandigarh', aliases: ['ch'] },
  { code: '05', name: 'Uttarakhand', aliases: ['uk', 'ut', 'ua', 'uttaranchal'] },
  { code: '06', name: 'Haryana', aliases: ['hr'] },
  { code: '07', name: 'Delhi', aliases: ['dl', 'new delhi', 'nct of delhi'] },
  { code: '08', name: 'Rajasthan', aliases: ['rj'] },
  { code: '09', name: 'Uttar Pradesh', aliases: ['up'] },
  { code: '10', name: 'Bihar', aliases: ['br'] },
  { code: '11', name: 'Sikkim', aliases: ['sk'] },
  { code: '12', name: 'Arunachal Pradesh', aliases: ['ar'] },
  { code: '13', name: 'Nagaland', aliases: ['nl'] },
  { code: '14', name: 'Manipur', aliases: ['mn'] },
  { code: '15', name: 'Mizoram', aliases: ['mz'] },
  { code: '16', name: 'Tripura', aliases: ['tr'] },
  { code: '17', name: 'Meghalaya', aliases: ['ml'] },
  { code: '18', name: 'Assam', aliases: ['as'] },
  { code: '19', name: 'West Bengal', aliases: ['wb'] },
  { code: '20', name: 'Jharkhand', aliases: ['jh'] },
  { code: '21', name: 'Odisha', aliases: ['or', 'od', 'odisha', 'orissa'] },
  { code: '22', name: 'Chhattisgarh', aliases: ['cg', 'ct'] },
  { code: '23', name: 'Madhya Pradesh', aliases: ['mp'] },
  { code: '24', name: 'Gujarat', aliases: ['gj'] },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu', aliases: ['dn', 'dd', 'daman and diu'] },
  { code: '27', name: 'Maharashtra', aliases: ['mh', 'mumbai', 'pune'] },
  { code: '29', name: 'Karnataka', aliases: ['ka', 'bengaluru', 'bangalore'] },
  { code: '30', name: 'Goa', aliases: ['ga'] },
  { code: '31', name: 'Lakshadweep', aliases: ['ld'] },
  { code: '32', name: 'Kerala', aliases: ['kl'] },
  { code: '33', name: 'Tamil Nadu', aliases: ['tn', 'chennai'] },
  { code: '34', name: 'Puducherry', aliases: ['py', 'pondicherry'] },
  { code: '35', name: 'Andaman and Nicobar Islands', aliases: ['an'] },
  { code: '36', name: 'Telangana', aliases: ['ts', 'tg', 'hyderabad'] },
  { code: '37', name: 'Andhra Pradesh', aliases: ['ap'] },
  { code: '38', name: 'Ladakh', aliases: ['la'] },
  { code: '96', name: 'Foreign Country (Export)', aliases: ['export', 'international', 'abroad'] },
];

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function normalizeGstin(raw?: string | null): string {
  return (raw || '').trim().toUpperCase();
}

export function isValidIndianGstin(raw?: string | null): boolean {
  const clean = normalizeGstin(raw);
  return clean.length === 15 && GSTIN_REGEX.test(clean);
}

export function extractStateFromGstin(raw?: string | null): IndianGstState | null {
  const clean = normalizeGstin(raw);
  if (!GSTIN_REGEX.test(clean)) return null;
  const code = clean.slice(0, 2);
  return INDIAN_GST_STATES.find((s) => s.code === code) || null;
}

export function findGstState(input?: string | null): IndianGstState | null {
  const raw = (input || '').trim();
  if (!raw) return null;

  // Match leading or parenthesized 2-digit code e.g. "29", "Karnataka (29)", "29 - Karnataka"
  const codeMatch = raw.match(/(?:^|\()([0-9]{2})(?:\)|\b)/);
  if (codeMatch) {
    const byCode = INDIAN_GST_STATES.find((s) => s.code === codeMatch[1]);
    if (byCode) return byCode;
  }

  const lower = raw.toLowerCase().replace(/\s*\([0-9]{2}\)\s*/g, '').trim();
  return (
    INDIAN_GST_STATES.find(
      (s) => s.name.toLowerCase() === lower || s.aliases?.includes(lower)
    ) || null
  );
}

export function resolvePlaceOfSupply(params: {
  placeOfSupply?: string | null;
  userState?: string | null;
  userStateCode?: string | null;
  customerGstin?: string | null;
  country?: string | null;
}): {
  stateName: string;
  stateCode: string;
  placeOfSupplyLabel: string;
  isIntraState: boolean;
  isExport: boolean;
} {
  const country = (params.country || 'IN').trim().toUpperCase();
  const isExport = Boolean(country && country !== 'IN');

  if (isExport) {
    return {
      stateName: `Export (${country})`,
      stateCode: '96',
      placeOfSupplyLabel: `Export Outside India (${country}) - 96`,
      isIntraState: false,
      isExport: true,
    };
  }

  const fromGstin = extractStateFromGstin(params.customerGstin);
  const fromPos = findGstState(params.placeOfSupply);
  const fromCode = params.userStateCode ? findGstState(params.userStateCode) : null;
  const fromUserState = findGstState(params.userState);

  const matched =
    fromGstin ||
    fromPos ||
    fromCode ||
    fromUserState ||
    INDIAN_GST_STATES.find((s) => s.code === '29')!;

  return {
    stateName: matched.name,
    stateCode: matched.code,
    placeOfSupplyLabel: `${matched.name} (${matched.code})`,
    isIntraState: matched.code === VYOMA_COMPANY_INFO.stateCode,
    isExport: false,
  };
}

export function buildInvoiceBillingSnapshot(user: {
  address?: string | null;
  city?: string | null;
  state?: string | null;
  stateCode?: string | null;
  gstin?: string | null;
  zipCode?: string | null;
  country?: string | null;
}) {
  const cleanGstin = normalizeGstin(user.gstin);
  const customerGstin = isValidIndianGstin(cleanGstin) ? cleanGstin : null;
  const pos = resolvePlaceOfSupply({
    userState: user.state,
    userStateCode: user.stateCode,
    customerGstin,
    country: user.country,
  });
  const addressParts = [user.address, user.city, pos.isExport ? user.country : pos.stateName, user.zipCode]
    .map((p) => (p || '').trim())
    .filter(Boolean);

  return {
    placeOfSupply: pos.placeOfSupplyLabel,
    stateCode: pos.stateCode,
    customerGstin,
    billingAddress: addressParts.length > 0 ? addressParts.join(', ') : 'Registered Account Address',
    isIntraState: pos.isIntraState,
    isExport: pos.isExport,
  };
}

export function getIndianFinancialYear(date: Date = new Date()): string {
  const ist = new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const year = ist.getFullYear();
  const month = ist.getMonth() + 1; // 1..12
  const startYear = month >= 4 ? year : year - 1;
  const yy1 = String(startYear).slice(-2);
  const yy2 = String(startYear + 1).slice(-2);
  return `${yy1}-${yy2}`;
}

export function formatInvoiceNumber(financialYear: string, sequenceNumber: number): string {
  return `OTT/${financialYear}/${String(sequenceNumber).padStart(5, '0')}`;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface GstBreakup {
  basePrice: number;
  discount: number;
  taxableAmount: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  totalTax: number;
  totalAmount: number;
}

export function computeGstBreakup(input: {
  paidAmount: number;
  basePriceGross?: number | null;
  discountGross?: number | null;
  isIntraState: boolean;
  isExport: boolean;
}): GstBreakup {
  const paid = Math.max(0, roundCurrency(Number(input.paidAmount) || 0));

  if (input.isExport) {
    const rawBase =
      input.basePriceGross != null && input.basePriceGross > paid
        ? roundCurrency(input.basePriceGross)
        : input.discountGross != null && input.discountGross > 0
          ? roundCurrency(paid + input.discountGross)
          : paid;
    const discount = roundCurrency(Math.max(0, rawBase - paid));
    return {
      basePrice: rawBase,
      discount,
      taxableAmount: paid,
      cgstRate: 0,
      cgstAmount: 0,
      sgstRate: 0,
      sgstAmount: 0,
      igstRate: 0,
      igstAmount: 0,
      totalTax: 0,
      totalAmount: paid,
    };
  }

  const taxableAmount = roundCurrency(paid / 1.18);
  const totalTax = roundCurrency(paid - taxableAmount);

  let basePrice = taxableAmount;
  let discount = 0;

  if (input.basePriceGross != null && input.basePriceGross > paid) {
    basePrice = roundCurrency(input.basePriceGross / 1.18);
    discount = roundCurrency(Math.max(0, basePrice - taxableAmount));
  } else if (input.discountGross != null && input.discountGross > 0) {
    discount = roundCurrency(input.discountGross / 1.18);
    basePrice = roundCurrency(taxableAmount + discount);
  }

  let cgstRate = 0;
  let sgstRate = 0;
  let igstRate = 0;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  if (input.isIntraState) {
    cgstRate = 9;
    sgstRate = 9;
    cgstAmount = roundCurrency(totalTax / 2);
    sgstAmount = roundCurrency(totalTax - cgstAmount);
  } else {
    igstRate = 18;
    igstAmount = totalTax;
  }

  return {
    basePrice,
    discount,
    taxableAmount,
    cgstRate,
    cgstAmount,
    sgstRate,
    sgstAmount,
    igstRate,
    igstAmount,
    totalTax,
    totalAmount: paid,
  };
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return one ? `${TENS[ten]} ${ONES[one]}` : TENS[ten];
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];

  const crore = Math.floor(num / 10000000);
  if (crore > 0) {
    parts.push(`${integerToIndianWords(crore)} Crore`);
    num %= 10000000;
  }

  const lakh = Math.floor(num / 100000);
  if (lakh > 0) {
    parts.push(`${twoDigitsToWords(lakh)} Lakh`);
    num %= 100000;
  }

  const thousand = Math.floor(num / 1000);
  if (thousand > 0) {
    parts.push(`${twoDigitsToWords(thousand)} Thousand`);
    num %= 1000;
  }

  const hundred = Math.floor(num / 100);
  if (hundred > 0) {
    parts.push(`${ONES[hundred]} Hundred`);
    num %= 100;
  }

  if (num > 0) {
    parts.push(twoDigitsToWords(num));
  }

  return parts.join(' ').trim();
}

export function amountToWords(amount: number, currency: 'INR' | 'USD' = 'INR'): string {
  const safe = Math.max(0, roundCurrency(Number(amount) || 0));
  const whole = Math.floor(safe);
  const fraction = Math.round((safe - whole) * 100);

  const majorName = currency === 'USD' ? 'US Dollars' : 'Indian Rupees';
  const minorName = currency === 'USD' ? 'Cents' : 'Paise';

  const wholeWords = integerToIndianWords(whole);
  if (fraction > 0) {
    return `${majorName} ${wholeWords} and ${twoDigitsToWords(fraction)} ${minorName} Only`;
  }
  return `${majorName} ${wholeWords} Only`;
}
