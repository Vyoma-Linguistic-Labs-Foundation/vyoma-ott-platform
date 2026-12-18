import type { DetailedGeoResolution } from './geo-region';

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
  { code: '01', name: 'Jammu and Kashmir', aliases: ['jk', 'j&k', 'jammu & kashmir', 'jammu kashmir', 'srinagar', 'jammu'] },
  { code: '02', name: 'Himachal Pradesh', aliases: ['hp', 'himachal', 'shimla', 'dharamshala'] },
  { code: '03', name: 'Punjab', aliases: ['pb', 'panjab', 'ludhiana', 'amritsar', 'jalandhar', 'patiala', 'mohali'] },
  { code: '04', name: 'Chandigarh', aliases: ['ch'] },
  { code: '05', name: 'Uttarakhand', aliases: ['uk', 'ut', 'ua', 'uttaranchal', 'uttrakhand', 'dehradun', 'haridwar', 'rishikesh'] },
  { code: '06', name: 'Haryana', aliases: ['hr', 'hariyana', 'gurgaon', 'gurugram', 'faridabad', 'kurukshetra', 'panchkula', 'ambala'] },
  { code: '07', name: 'Delhi', aliases: ['dl', 'new delhi', 'nct of delhi', 'delhi ncr'] },
  { code: '08', name: 'Rajasthan', aliases: ['rj', 'rajastan', 'jaipur', 'udaipur', 'jodhpur', 'kota', 'ajmer'] },
  { code: '09', name: 'Uttar Pradesh', aliases: ['up', 'uttarpradesh', 'noida', 'greater noida', 'ghaziabad', 'lucknow', 'varanasi', 'kanpur', 'agra', 'prayagraj', 'allahabad', 'mathura', 'vrindavan'] },
  { code: '10', name: 'Bihar', aliases: ['br', 'patna', 'gaya'] },
  { code: '11', name: 'Sikkim', aliases: ['sk', 'gangtok'] },
  { code: '12', name: 'Arunachal Pradesh', aliases: ['ar', 'arunachal', 'itanagar'] },
  { code: '13', name: 'Nagaland', aliases: ['nl', 'kohima', 'dimapur'] },
  { code: '14', name: 'Manipur', aliases: ['mn', 'imphal'] },
  { code: '15', name: 'Mizoram', aliases: ['mz', 'aizawl'] },
  { code: '16', name: 'Tripura', aliases: ['tr', 'agartala'] },
  { code: '17', name: 'Meghalaya', aliases: ['ml', 'shillong'] },
  { code: '18', name: 'Assam', aliases: ['as', 'guwahati', 'dispur'] },
  { code: '19', name: 'West Bengal', aliases: ['wb', 'westbengal', 'kolkata', 'calcutta', 'howrah', 'siliguri'] },
  { code: '20', name: 'Jharkhand', aliases: ['jh', 'ranchi', 'jamshedpur', 'dhanbad'] },
  { code: '21', name: 'Odisha', aliases: ['or', 'od', 'odisha', 'orissa', 'bhubaneswar', 'puri', 'cuttack'] },
  { code: '22', name: 'Chhattisgarh', aliases: ['cg', 'ct', 'chattisgarh', 'chhatisgarh', 'raipur', 'bilaspur'] },
  { code: '23', name: 'Madhya Pradesh', aliases: ['mp', 'madhyapradesh', 'bhopal', 'indore', 'ujjain', 'gwalior', 'jabalpur'] },
  { code: '24', name: 'Gujarat', aliases: ['gj', 'gujrat', 'ahmedabad', 'surat', 'vadodara', 'rajkot', 'gandhinagar'] },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu', aliases: ['dn', 'dd', 'daman and diu', 'dadra and nagar haveli', 'daman', 'silvassa'] },
  { code: '27', name: 'Maharashtra', aliases: ['mh', 'maharastra', 'mumbai', 'pune', 'nagpur', 'thane', 'nashik', 'navi mumbai', 'aurangabad'] },
  { code: '29', name: 'Karnataka', aliases: ['ka', 'karnatka', 'bengaluru', 'bangalore', 'banglore', 'banglare', 'mysuru', 'mysore', 'mangaluru', 'mangalore', 'udupi', 'udapi', 'manipal', 'hubli', 'hubballi', 'dharwad', 'belagavi', 'shivamogga', 'tumakuru', 'davangere', 'hassan', 'karwar', 'ballari', 'kalaburagi'] },
  { code: '30', name: 'Goa', aliases: ['ga', 'panaji', 'margao'] },
  { code: '31', name: 'Lakshadweep', aliases: ['ld', 'kavaratti'] },
  { code: '32', name: 'Kerala', aliases: ['kl', 'kochi', 'ernakulam', 'thiruvananthapuram', 'trivandrum', 'kozhikode', 'thrissur', 'pandalam', 'kollam', 'palakkad', 'kannur', 'kottayam'] },
  { code: '33', name: 'Tamil Nadu', aliases: ['tn', 'tamilnadu', 'tamil-nadu', 'chennai', 'coimbatore', 'madurai', 'trichy', 'tiruchirappalli', 'salem', 'thanjavur', 'kanchipuram', 'erode', 'tirunelveli'] },
  { code: '34', name: 'Puducherry', aliases: ['py', 'pondicherry', 'pondichery'] },
  { code: '35', name: 'Andaman and Nicobar Islands', aliases: ['an', 'andaman', 'port blair'] },
  { code: '36', name: 'Telangana', aliases: ['ts', 'tg', 'telengana', 'hyderabad', 'secunderabad', 'warangal'] },
  { code: '37', name: 'Andhra Pradesh', aliases: ['ap', 'andhrapradesh', 'andhra', 'visakhapatnam', 'vijayawada', 'tirupati', 'guntur', 'rajahmundry'] },
  { code: '38', name: 'Ladakh', aliases: ['la', 'leh'] },
  { code: '96', name: 'Foreign Country (Export)', aliases: ['export', 'international', 'abroad', 'overseas', 'foreign country'] },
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

function normalizeStateLookup(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\s*\([0-9]{2}\)\s*/g, ' ')
    .replace(/[-_,.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findGstState(input?: string | null): IndianGstState | null {
  const raw = (input || '').trim();
  if (!raw) return null;

  // Match GST state code formats: "29", "Karnataka (29)", "29 - Karnataka", "Maharashtra - 27"
  const codeMatch = raw.match(/(?:^|\(|-\s*)([0-9]{2})(?:\)|\s*-|$)/);
  if (codeMatch) {
    const byCode = INDIAN_GST_STATES.find((s) => s.code === codeMatch[1]);
    if (byCode) return byCode;
  }

  const normalized = normalizeStateLookup(raw);
  const collapsed = normalized.replace(/\s+/g, '');

  return (
    INDIAN_GST_STATES.find((s) => {
      const stateNorm = normalizeStateLookup(s.name);
      if (stateNorm === normalized || stateNorm.replace(/\s+/g, '') === collapsed) {
        return true;
      }
      return s.aliases?.some((alias) => {
        const aNorm = normalizeStateLookup(alias);
        return aNorm === normalized || aNorm.replace(/\s+/g, '') === collapsed;
      });
    }) || null
  );
}

/**
 * Conservatively infers an Indian GST state from free-form address/city strings
 * using explicit state names or well-known city names (never short 2-letter codes or street numbers).
 */
export function inferGstStateFromText(input?: string | null): IndianGstState | null {
  const raw = (input || '').trim();
  if (!raw) return null;

  const normalized = ` ${normalizeStateLookup(raw)} `;
  for (const state of INDIAN_GST_STATES) {
    if (state.code === '96') continue;
    const stateNorm = normalizeStateLookup(state.name);
    if (stateNorm.length >= 3 && normalized.includes(` ${stateNorm} `)) {
      return state;
    }
    if (state.aliases) {
      for (const alias of state.aliases) {
        const aNorm = normalizeStateLookup(alias);
        if (aNorm.length >= 4 && normalized.includes(` ${aNorm} `)) {
          return state;
        }
      }
    }
  }
  return null;
}

const PLACEHOLDER_LOCATION_VALUES = new Set([
  '',
  'n/a',
  'na',
  'none',
  'null',
  'undefined',
  'not provided',
  'address not provided',
  'registered subscriber',
  'registered account address',
  'registered subscriber account',
]);

const INDIAN_CITY_CANONICAL: Record<string, string> = {
  bengaluru: 'Bengaluru',
  bangalore: 'Bengaluru',
  banglore: 'Bengaluru',
  banglare: 'Bengaluru',
  udupi: 'Udupi',
  udapi: 'Udupi',
  manipal: 'Manipal',
  mysuru: 'Mysuru',
  mysore: 'Mysuru',
  mangaluru: 'Mangaluru',
  mangalore: 'Mangaluru',
  hubli: 'Hubballi',
  hubballi: 'Hubballi',
  dharwad: 'Dharwad',
  belagavi: 'Belagavi',
  belgaum: 'Belagavi',
  shivamogga: 'Shivamogga',
  shimoga: 'Shivamogga',
  tumakuru: 'Tumakuru',
  tumkur: 'Tumakuru',
  davangere: 'Davangere',
  hassan: 'Hassan',
  karwar: 'Karwar',
  ballari: 'Ballari',
  kalaburagi: 'Kalaburagi',
  mumbai: 'Mumbai',
  pune: 'Pune',
  nagpur: 'Nagpur',
  thane: 'Thane',
  nashik: 'Nashik',
  aurangabad: 'Aurangabad',
  chennai: 'Chennai',
  madras: 'Chennai',
  coimbatore: 'Coimbatore',
  madurai: 'Madurai',
  trichy: 'Tiruchirappalli',
  tiruchirappalli: 'Tiruchirappalli',
  salem: 'Salem',
  thanjavur: 'Thanjavur',
  kanchipuram: 'Kanchipuram',
  erode: 'Erode',
  tirunelveli: 'Tirunelveli',
  kochi: 'Kochi',
  cochin: 'Kochi',
  ernakulam: 'Ernakulam',
  thiruvananthapuram: 'Thiruvananthapuram',
  trivandrum: 'Thiruvananthapuram',
  kozhikode: 'Kozhikode',
  thrissur: 'Thrissur',
  pandalam: 'Pandalam',
  kollam: 'Kollam',
  palakkad: 'Palakkad',
  kannur: 'Kannur',
  kottayam: 'Kottayam',
  hyderabad: 'Hyderabad',
  secunderabad: 'Secunderabad',
  warangal: 'Warangal',
  visakhapatnam: 'Visakhapatnam',
  vijayawada: 'Vijayawada',
  tirupati: 'Tirupati',
  guntur: 'Guntur',
  rajahmundry: 'Rajahmundry',
  kolkata: 'Kolkata',
  calcutta: 'Kolkata',
  howrah: 'Howrah',
  siliguri: 'Siliguri',
  'new delhi': 'New Delhi',
  noida: 'Noida',
  'greater noida': 'Greater Noida',
  ghaziabad: 'Ghaziabad',
  lucknow: 'Lucknow',
  varanasi: 'Varanasi',
  kanpur: 'Kanpur',
  agra: 'Agra',
  prayagraj: 'Prayagraj',
  allahabad: 'Prayagraj',
  mathura: 'Mathura',
  vrindavan: 'Vrindavan',
  gurugram: 'Gurugram',
  gurgaon: 'Gurugram',
  faridabad: 'Faridabad',
  kurukshetra: 'Kurukshetra',
  panchkula: 'Panchkula',
  ambala: 'Ambala',
  jaipur: 'Jaipur',
  udaipur: 'Udaipur',
  jodhpur: 'Jodhpur',
  kota: 'Kota',
  ajmer: 'Ajmer',
  ahmedabad: 'Ahmedabad',
  surat: 'Surat',
  vadodara: 'Vadodara',
  rajkot: 'Rajkot',
  gandhinagar: 'Gandhinagar',
  bhopal: 'Bhopal',
  indore: 'Indore',
  ujjain: 'Ujjain',
  gwalior: 'Gwalior',
  jabalpur: 'Jabalpur',
  bhubaneswar: 'Bhubaneswar',
  puri: 'Puri',
  cuttack: 'Cuttack',
  raipur: 'Raipur',
  bilaspur: 'Bilaspur',
  ranchi: 'Ranchi',
  jamshedpur: 'Jamshedpur',
  dhanbad: 'Dhanbad',
  patna: 'Patna',
  gaya: 'Gaya',
  guwahati: 'Guwahati',
  dispur: 'Dispur',
  dehradun: 'Dehradun',
  haridwar: 'Haridwar',
  rishikesh: 'Rishikesh',
  ludhiana: 'Ludhiana',
  amritsar: 'Amritsar',
  jalandhar: 'Jalandhar',
  patiala: 'Patiala',
  mohali: 'Mohali',
  shimla: 'Shimla',
  dharamshala: 'Dharamshala',
  panaji: 'Panaji',
  margao: 'Margao',
  srinagar: 'Srinagar',
  jammu: 'Jammu',
  leh: 'Leh',
  shillong: 'Shillong',
  itanagar: 'Itanagar',
  agartala: 'Agartala',
  imphal: 'Imphal',
  aizawl: 'Aizawl',
  kohima: 'Kohima',
  gangtok: 'Gangtok',
};

function cleanLocationToken(raw?: string | null): string | null {
  const cleaned = (raw || '').replace(/^[,;\s]+|[,;\s]+$/g, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  if (PLACEHOLDER_LOCATION_VALUES.has(cleaned.toLowerCase())) return null;
  return cleaned;
}

function toDisplayCase(raw: string): string {
  if (/^[A-Z]{2,3}$/.test(raw)) return raw;
  return raw
    .split(/\s+/)
    .map((w) => (w.length <= 2 && /^[A-Za-z]+$/.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}

export function inferIndianCityFromText(input?: string | null): string | null {
  const raw = cleanLocationToken(input);
  if (!raw) return null;
  const normalized = ` ${normalizeStateLookup(raw)} `;
  for (const [key, canonical] of Object.entries(INDIAN_CITY_CANONICAL)) {
    if (normalized.includes(` ${key} `)) {
      return canonical;
    }
  }
  return null;
}

export function normalizeIndianCityName(
  rawCity?: string | null,
  billingAddress?: string | null
): string | null {
  const cleanCity = cleanLocationToken(rawCity);
  if (cleanCity) {
    const key = normalizeStateLookup(cleanCity);
    if (INDIAN_CITY_CANONICAL[key]) {
      return INDIAN_CITY_CANONICAL[key];
    }
    return toDisplayCase(cleanCity);
  }
  return inferIndianCityFromText(billingAddress);
}

function formatAbroadCountryLabel(rawCountry?: string | null): string {
  const code = (rawCountry || '').trim().toUpperCase();
  if (!code || code === 'IN' || code === 'INDIA' || code === 'INTL') return 'Export';
  if (code === 'US' || code === 'USA') return 'USA';
  if (code === 'GB' || code === 'UK') return 'UK';
  if (code === 'AE' || code === 'UAE') return 'UAE';
  return code;
}

function inferUsStateCodeFromAddress(billingAddress?: string | null): string | null {
  const raw = cleanLocationToken(billingAddress);
  if (!raw) return null;
  const zipMatch = raw.match(/\b([A-Z]{2})\s+[0-9]{5}(?:-[0-9]{4})?\b/);
  return zipMatch ? zipMatch[1] : null;
}

/**
 * Formats a concise human-readable geographic location label for invoices & Admin Orders.
 * - Local (India): e.g. `Karnataka (Bengaluru)`, `Karnataka (Udupi)`, `Karnataka (Mysuru)`
 * - Abroad: e.g. `USA (MI)`, `USA (MI, Troy)`, `UK (London)`
 */
const INDIAN_STATE_SHORT_CODES: Record<string, string> = {
  karnataka: 'KAR',
  maharashtra: 'MAH',
  'tamil nadu': 'TN',
  delhi: 'DL',
  kerala: 'KER',
  'andhra pradesh': 'AP',
  telangana: 'TS',
  gujarat: 'GUJ',
  'uttar pradesh': 'UP',
  'west bengal': 'WB',
  rajasthan: 'RAJ',
  punjab: 'PB',
  haryana: 'HR',
  'madhya pradesh': 'MP',
  odisha: 'OD',
  bihar: 'BR',
  assam: 'AS',
  jharkhand: 'JH',
  chhattisgarh: 'CG',
  uttarakhand: 'UK',
  'himachal pradesh': 'HP',
  goa: 'GA',
  chandigarh: 'CH',
  puducherry: 'PY',
};

function getIndianStateShortCode(stateName: string): string {
  const key = stateName.trim().toLowerCase();
  return INDIAN_STATE_SHORT_CODES[key] || stateName.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'IN';
}

export function formatCustomerLocationLabel(params: {
  isExport: boolean;
  country?: string | null;
  stateName: string;
  userState?: string | null;
  userCity?: string | null;
  billingAddress?: string | null;
  placeOfSupply?: string | null;
}): string {
  if (!params.isExport) {
    const stateShort = getIndianStateShortCode(params.stateName);
    const city =
      normalizeIndianCityName(params.userCity, params.billingAddress) ||
      inferIndianCityFromText(params.placeOfSupply);
    if (city && city.toLowerCase() !== params.stateName.toLowerCase()) {
      return `IND (${stateShort}) (${city})`;
    }
    return `IND (${stateShort})`;
  }

  const countryLabel = formatAbroadCountryLabel(params.country);
  const rawState = cleanLocationToken(params.userState);
  const isGenericExportState =
    !rawState ||
    /^foreign country/i.test(rawState) ||
    /^export/i.test(rawState);

  const regionPart = !isGenericExportState
    ? toDisplayCase(rawState!)
    : countryLabel === 'USA'
      ? inferUsStateCodeFromAddress(params.billingAddress)
      : null;

  const cityPart = cleanLocationToken(params.userCity);
  const subParts: string[] = [];
  if (regionPart) subParts.push(regionPart);
  if (
    cityPart &&
    cityPart.toLowerCase() !== (regionPart || '').toLowerCase() &&
    cityPart.toLowerCase() !== countryLabel.toLowerCase()
  ) {
    subParts.push(toDisplayCase(cityPart));
  }

  return subParts.length > 0 ? `${countryLabel} (${subParts.join(', ')})` : countryLabel;
}

/**
 * Converts detailed CDN/edge geo headers into User profile location fields,
 * filling only fields that are currently blank when updating an existing user.
 */
export function buildGeoUserFields(
  geo: DetailedGeoResolution,
  existing?: {
    country?: string | null;
    state?: string | null;
    stateCode?: string | null;
    city?: string | null;
  },
  options?: { allowAbroadCountryOverride?: boolean }
): {
  country?: string;
  state?: string;
  stateCode?: string;
  city?: string;
} {
  const out: { country?: string; state?: string; stateCode?: string; city?: string } = {};

  if (!existing) {
    out.country = geo.country;
  } else if (
    !existing.country?.trim() ||
    (options?.allowAbroadCountryOverride &&
      geo.isAbroad &&
      (existing.country.trim().toUpperCase() === 'IN' ||
        existing.country.trim().toUpperCase() === 'INDIA'))
  ) {
    out.country = geo.country;
  }

  const city = geo.isAbroad
    ? cleanLocationToken(geo.city)
    : normalizeIndianCityName(geo.city);
  if (city && !cleanLocationToken(existing?.city)) {
    out.city = city;
  }

  if (geo.isAbroad) {
    const abroadState = cleanLocationToken(geo.regionCode) || cleanLocationToken(geo.regionName);
    if (abroadState && !cleanLocationToken(existing?.state)) {
      out.state = abroadState;
    }
    if (!existing?.stateCode?.trim()) {
      out.stateCode = '96';
    }
  } else {
    const matchedIndian =
      findGstState(geo.regionName) ||
      findGstState(geo.regionCode) ||
      inferGstStateFromText(geo.city);
    if (matchedIndian && !cleanLocationToken(existing?.state)) {
      out.state = matchedIndian.name;
      if (!existing?.stateCode?.trim()) {
        out.stateCode = matchedIndian.code;
      }
    }
  }

  return out;
}

export function resolvePlaceOfSupply(params: {
  placeOfSupply?: string | null;
  userState?: string | null;
  userStateCode?: string | null;
  userCity?: string | null;
  billingAddress?: string | null;
  customerGstin?: string | null;
  country?: string | null;
  currency?: string | null;
  posManuallyUpdated?: boolean;
}): {
  stateName: string;
  stateCode: string;
  placeOfSupplyLabel: string;
  isIntraState: boolean;
  isExport: boolean;
} {
  const rawCountry = (params.country || 'IN').trim().toUpperCase();
  const country = !rawCountry || rawCountry === 'INDIA' ? 'IN' : rawCountry;
  const rawCurrency = (params.currency || '').trim().toUpperCase();
  const posLower = (params.placeOfSupply || '').toLowerCase();
  const fromPos = findGstState(params.placeOfSupply);
  const fromExplicitCode = params.userStateCode ? findGstState(params.userStateCode) : null;
  const fromUserState = findGstState(params.userState);
  const isExport = Boolean(
    (country && country !== 'IN') ||
      rawCurrency === 'USD' ||
      fromPos?.code === '96' ||
      fromExplicitCode?.code === '96' ||
      fromUserState?.code === '96' ||
      posLower.includes('export')
  );

  if (isExport) {
    const labelCountry = country === 'IN' ? 'INTL' : country;
    return {
      stateName: `Export (${labelCountry})`,
      stateCode: '96',
      placeOfSupplyLabel: `Export Outside India (${labelCountry}) - 96`,
      isIntraState: false,
      isExport: true,
    };
  }

  const fromGstin = extractStateFromGstin(params.customerGstin);
  const fromUserCity = findGstState(params.userCity) || inferGstStateFromText(params.userCity);
  const fromAddress = inferGstStateFromText(params.billingAddress);

  // If the order's stored Place of Supply was only auto-defaulted to Karnataka (29)
  // while the customer's explicit profile state/city is in another Indian state, honor
  // the customer's actual state so out-of-state IGST updates automatically.
  const isDefaultedKarnatakaPos =
    !params.posManuallyUpdated &&
    (!fromPos || fromPos.code === VYOMA_COMPANY_INFO.stateCode);
  const explicitOutOfStateCustomer = [fromExplicitCode, fromUserState].find(
    (s) => s && s.code !== VYOMA_COMPANY_INFO.stateCode && s.code !== '96'
  );

  const matched =
    fromGstin ||
    (isDefaultedKarnatakaPos && explicitOutOfStateCustomer ? explicitOutOfStateCustomer : null) ||
    fromPos ||
    fromExplicitCode ||
    fromUserState ||
    fromUserCity ||
    fromAddress ||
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
    userCity: user.city,
    billingAddress: user.address,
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

/**
 * Resolves the display currency for customer-facing & admin tax invoices.
 * Any USD-billed transaction or international/export customer resolves to 'USD'.
 */
export function resolveInvoiceCurrency(input: {
  currency?: string | null;
  country?: string | null;
  isExport?: boolean;
  stateCode?: string | null;
  placeOfSupply?: string | null;
}): 'INR' | 'USD' {
  const rawCur = (input.currency || '').trim().toUpperCase();
  if (rawCur === 'USD') return 'USD';
  if (input.isExport) return 'USD';

  const rawCountry = (input.country || '').trim().toUpperCase();
  if (rawCountry && rawCountry !== 'IN' && rawCountry !== 'INDIA') {
    return 'USD';
  }

  if ((input.stateCode || '').trim() === '96') return 'USD';
  if ((input.placeOfSupply || '').toLowerCase().includes('export')) return 'USD';

  return 'INR';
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
