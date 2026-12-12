import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import type { DemoDeposit, TermsAcceptance, TravelTerms } from '../../src/features/travel/scenario2-model.ts';

export const termsVersion = '2026-12-12-hackathon-draft';
const termsChecksum = '13a966aae84a62d0fcc9732b1e16a2fdd4ca1d2c147496a70275dc768ff49544';
const termsSource = 'https://docs.google.com/document/d/1yYcMirrXbL6ZZ6Qd0ZiiX5jBTpvOXUHUuO6DT7ytr8k/edit';
export const reviewExpiryMs = 10 * 60 * 1000;
export const defaultCheckout = '10:00';
export const hostPhotoHours = 24;
export const arrivalReportHours = 12;
export const checkoutPhotoHours = 24;
export const lateFeeCentsPerStartedHour = 5000;

export function loadTerms(): TravelTerms {
  const file = readFileSync('server/travel/terms/' + termsVersion + '.txt');
  if (createHash('sha256').update(file).digest('hex') !== termsChecksum) throw new Error('Terms export checksum mismatch.');
  return {
    version: termsVersion, checksum: termsChecksum, source: termsSource, status: 'hackathon-draft',
    effectiveDate: null, demoOnly: true, text: file.toString('utf8'),
  };
}

export function isCurrentAcceptance(acceptance: TermsAcceptance, terms: TravelTerms) {
  return acceptance.version === terms.version && acceptance.checksum === terms.checksum;
}

export type DepositAmounts = {
  securityHold: number; bookingFee: number; cleaningFee: number; insuranceFee: number;
};

const demoAmounts: DepositAmounts = { securityHold: 10000, bookingFee: 2000, cleaningFee: 3000, insuranceFee: 500 };

export function depositAmounts(overrides: Partial<DepositAmounts> = {}) {
  const amounts = { ...demoAmounts, ...overrides };
  if (Object.values(amounts).some((amount) => !Number.isSafeInteger(amount) || amount < 0 || amount > 1000000)) {
    throw new Error('Configure each simulated amount as integer EUR cents between 0 and 1000000.');
  }
  return amounts;
}

export function quoteDeposit(amounts: DepositAmounts, insurance: boolean): DemoDeposit {
  const insuranceFee = insurance ? amounts.insuranceFee : 0;
  return {
    ...amounts, insuranceFee, currency: 'EUR', simulated: true,
    total: amounts.securityHold + amounts.bookingFee + amounts.cleaningFee + insuranceFee,
  };
}

const syntheticRestrictions = new Map([
  ['demo-brussels-neighbour', 'synthetic_arrears'],
  ['demo-new-york', 'synthetic_damage_balance'],
  ['demo-milan', 'synthetic_suspension'],
]);

export function accessRestriction(member: string) {
  return syntheticRestrictions.get(member);
}
