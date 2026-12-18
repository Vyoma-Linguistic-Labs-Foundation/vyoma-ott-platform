import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  amountToWords,
  buildGeoUserFields,
  computeGstBreakup,
  extractStateFromGstin,
  findGstState,
  formatCustomerLocationLabel,
  formatInvoiceNumber,
  getIndianFinancialYear,
  inferGstStateFromText,
  isValidIndianGstin,
  resolveInvoiceCurrency,
  resolvePlaceOfSupply,
} from '../src/lib/invoice.ts';

test('financial year and sequential invoice formatting', () => {
  assert.equal(getIndianFinancialYear(new Date('2026-04-01T10:00:00Z')), '26-27');
  assert.equal(getIndianFinancialYear(new Date('2027-03-31T10:00:00Z')), '26-27');
  assert.equal(getIndianFinancialYear(new Date('2026-01-29T06:29:35Z')), '25-26');
  assert.equal(formatInvoiceNumber('26-27', 1), 'OTT/26-27/00001');
  assert.equal(formatInvoiceNumber('26-27', 42), 'OTT/26-27/00042');
  assert.equal(formatInvoiceNumber('26-27', 123456), 'OTT/26-27/123456');
});

test('GSTIN validation and state extraction', () => {
  assert.equal(isValidIndianGstin('29AAECV2657F1Z4'), true);
  assert.equal(isValidIndianGstin('27AAPFU0939F1ZV'), true);
  assert.equal(isValidIndianGstin('INVALIDGSTIN'), false);
  const st = extractStateFromGstin('27AAPFU0939F1ZV');
  assert.equal(st?.code, '27');
  assert.equal(st?.name, 'Maharashtra');
});

test('place of supply resolves B2B GSTIN state, intra-state Karnataka, and exports', () => {
  const b2bInter = resolvePlaceOfSupply({
    userState: 'Karnataka',
    customerGstin: '27AAPFU0939F1ZV',
    country: 'IN',
  });
  assert.equal(b2bInter.stateCode, '27');
  assert.equal(b2bInter.isIntraState, false);
  assert.equal(b2bInter.isExport, false);

  const intra = resolvePlaceOfSupply({
    placeOfSupply: 'Karnataka',
    country: 'IN',
  });
  assert.equal(intra.stateCode, '29');
  assert.equal(intra.isIntraState, true);

  const exp = resolvePlaceOfSupply({ country: 'US' });
  assert.equal(exp.stateCode, '96');
  assert.equal(exp.isExport, true);
  assert.equal(exp.isIntraState, false);

  // Spelling variants and city inference
  assert.equal(findGstState('Tamilnadu')?.code, '33');
  assert.equal(findGstState('Maharastra')?.code, '27');
  assert.equal(inferGstStateFromText('PUTHILLAM, CHIRAMUDI NORTH, PANDALAM')?.code, '32');

  // The order's stored (geo-detected) Place of Supply wins over the profile state, so later
  // profile edits never change an existing order's tax (88fb93e)
  const keralaProfileKarnatakaOrder = resolvePlaceOfSupply({
    placeOfSupply: 'Karnataka (29)',
    userState: 'Kerala',
    userStateCode: '32',
    country: 'IN',
  });
  assert.equal(keralaProfileKarnatakaOrder.stateCode, '29');
  assert.equal(keralaProfileKarnatakaOrder.isIntraState, true);

  const manualKarnatakaOverride = resolvePlaceOfSupply({
    placeOfSupply: 'Karnataka (29)',
    userState: 'Kerala',
    userStateCode: '32',
    country: 'IN',
    posManuallyUpdated: true,
  });
  assert.equal(manualKarnatakaOverride.stateCode, '29');
  assert.equal(manualKarnatakaOverride.isIntraState, true);
});

test('GST breakup balances exactly for intra-state, inter-state, discount, and export', () => {
  const intra = computeGstBreakup({ paidAmount: 490, isIntraState: true, isExport: false });
  assert.equal(intra.cgstRate, 9);
  assert.equal(intra.sgstRate, 9);
  assert.equal(intra.igstRate, 0);
  assert.equal(
    Number((intra.taxableAmount + intra.cgstAmount + intra.sgstAmount + intra.igstAmount).toFixed(2)),
    490
  );

  const inter = computeGstBreakup({
    paidAmount: 390,
    basePriceGross: 490,
    isIntraState: false,
    isExport: false,
  });
  assert.equal(inter.cgstAmount, 0);
  assert.equal(inter.sgstAmount, 0);
  assert.equal(inter.igstRate, 18);
  assert.ok(inter.discount > 0);
  assert.equal(Number((inter.basePrice - inter.discount).toFixed(2)), inter.taxableAmount);
  assert.equal(Number((inter.taxableAmount + inter.igstAmount).toFixed(2)), 390);

  const exp = computeGstBreakup({ paidAmount: 50, isIntraState: false, isExport: true });
  assert.equal(exp.totalTax, 0);
  assert.equal(exp.taxableAmount, 50);
});

test('amountToWords formats Indian Rupees and Paise cleanly', () => {
  assert.equal(amountToWords(490, 'INR'), 'Indian Rupees Four Hundred Ninety Only');
  assert.equal(amountToWords(125490.5, 'INR'), 'Indian Rupees One Lakh Twenty Five Thousand Four Hundred Ninety and Fifty Paise Only');
  assert.equal(amountToWords(50, 'USD'), 'US Dollars Fifty Only');
});

test('resolveInvoiceCurrency always returns USD for abroad users, export PoS, or USD transactions', () => {
  assert.equal(resolveInvoiceCurrency({ currency: 'USD', country: 'IN', isExport: false }), 'USD');
  assert.equal(resolveInvoiceCurrency({ currency: 'INR', country: 'US', isExport: true }), 'USD');
  assert.equal(resolveInvoiceCurrency({ currency: 'INR', country: 'US', isExport: false }), 'USD');
  assert.equal(resolveInvoiceCurrency({ stateCode: '96', country: 'IN' }), 'USD');
  assert.equal(resolveInvoiceCurrency({ placeOfSupply: 'Export Outside India (GB) - 96', country: 'IN' }), 'USD');
  assert.equal(resolveInvoiceCurrency({ currency: 'INR', country: 'IN', isExport: false }), 'INR');
  assert.equal(resolveInvoiceCurrency({ currency: 'INR', country: '', isExport: false }), 'INR');
  assert.equal(resolveInvoiceCurrency({ currency: 'INR', country: 'India', isExport: false }), 'INR');

  const exportByStateCode = resolvePlaceOfSupply({ userStateCode: '96', country: 'IN' });
  assert.equal(exportByStateCode.isExport, true);
  assert.equal(exportByStateCode.stateCode, '96');
});

test('formatCustomerLocationLabel formats local orders as IND (STATE) (City) and abroad state/city cleanly', () => {
  assert.equal(
    formatCustomerLocationLabel({
      isExport: false,
      country: 'IN',
      stateName: 'Karnataka',
      userCity: 'Banglare',
    }),
    'IND (KAR) (Bengaluru)'
  );
  assert.equal(
    formatCustomerLocationLabel({
      isExport: false,
      country: 'IN',
      stateName: 'Karnataka',
      userCity: 'udapi',
    }),
    'IND (KAR) (Udupi)'
  );
  assert.equal(
    formatCustomerLocationLabel({
      isExport: false,
      country: 'IN',
      stateName: 'Karnataka',
      billingAddress: 'Vijayanagar, Mysore 570017',
    }),
    'IND (KAR) (Mysuru)'
  );
  assert.equal(
    formatCustomerLocationLabel({
      isExport: true,
      country: 'US',
      stateName: 'Export (US)',
      userState: 'MI',
    }),
    'USA (MI)'
  );
  assert.equal(
    formatCustomerLocationLabel({
      isExport: true,
      country: 'US',
      stateName: 'Export (US)',
      billingAddress: '41 PROSPECT HILL BLVD CHESTER SPRINGS PA 19425',
    }),
    'USA (PA)'
  );
  assert.equal(
    formatCustomerLocationLabel({
      isExport: true,
      country: 'US',
      stateName: 'Export (US)',
      userState: 'MI',
      userCity: 'Ann Arbor',
    }),
    'USA (MI, Ann Arbor)'
  );
});

test('buildGeoUserFields captures local and abroad state/city cleanly without overwriting existing user profile values', () => {
  assert.deepEqual(
    buildGeoUserFields({
      country: 'IN',
      currency: 'INR',
      isAbroad: false,
      regionCode: 'KA',
      regionName: 'Karnataka',
      city: 'Bangalore',
    }),
    {
      country: 'IN',
      state: 'Karnataka',
      stateCode: '29',
      city: 'Bengaluru',
    }
  );

  assert.deepEqual(
    buildGeoUserFields(
      {
        country: 'US',
        currency: 'USD',
        isAbroad: true,
        regionCode: 'MI',
        regionName: 'Michigan',
        city: 'Ann Arbor',
      },
      { country: 'US', state: 'PA', stateCode: '96', city: '' }
    ),
    {
      city: 'Ann Arbor',
    }
  );
});
