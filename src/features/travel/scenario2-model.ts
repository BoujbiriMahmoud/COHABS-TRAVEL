import type { Booking, DateRange, TravelHouse } from './model';

export type TravelTerms = {
  version: string;
  checksum: string;
  source: string;
  status: 'hackathon-draft';
  effectiveDate: null;
  demoOnly: true;
  text: string;
};

export type TermsAcceptance = { accepted: boolean; version: string; checksum: string };
export type TermsDocument = TravelTerms & {
  demoPolicy: {
    minNights: number;
    maxNights: number;
    cancelMoreThanHoursBeforeCheckIn: number;
    localCheckIn: string;
    localCheckout: string;
    hostPhotoHoursBeforeCheckIn: number;
    arrivalReportHoursAfterCheckIn: number;
    checkoutPhotoHoursAfterCheckout: number;
    lateCheckoutFeeCentsPerStartedHour: number;
  };
};
export type DemoDeposit = {
  currency: 'EUR';
  simulated: true;
  securityHold: number;
  bookingFee: number;
  cleaningFee: number;
  insuranceFee: number;
  total: number;
};
export type BookingReview = DateRange & {
  id: string;
  availabilityId: string;
  house: TravelHouse;
  nights: number;
  status: 'pending_confirmation' | 'confirmed' | 'expired';
  fundingStatus: 'unfunded' | 'declined' | 'funded';
  termsVersion: string;
  termsChecksum: string;
  expiresAt: string;
  checkInAt: string;
  checkoutAt: string;
  deposit: DemoDeposit;
};
export type ConfirmReview = { terms: TermsAcceptance; simulatedFunding: 'succeed' | 'decline' };
export type ReviewConfirmation = { review: BookingReview; booking: Booking | null };
export type DemoSettlement = {
  status: 'refunded' | 'settled';
  refund: number;
  deduction: number;
  currency: 'EUR';
  simulated: true;
};
export type PromotionalCredits = {
  unit: 'promotional';
  balance: number;
  awards: { bookingId: string; credits: number; issuedAt: string; expiresAt: string; available: boolean }[];
};

export type StayAction = 'host_photo' | 'check_in' | 'report_arrival_damage' | 'checkout_photo' |
  'check_out' | 'simulate_inspection' | 'record_no_show';
export type StayActionInput = { action: StayAction; capturedAt?: string };
export type StayOperations = {
  state: 'confirmed' | 'in_stay' | 'inspection_pending' | 'completed' | 'cancelled' | 'no_show';
  checkInAt: string;
  checkoutAt: string;
  secondsUntilCheckIn: number;
  secondsUntilCheckout: number;
  simulatedAccessActive: boolean;
  housekeeping: 'not_requested' | 'inspection_pending' | 'inspected';
  actions: StayAction[];
  evidence: { kind: 'host_pre' | 'arrival_damage' | 'traveler_post'; capturedAt: string; recordedAt: string; sampleUrl: string; synthetic: true }[];
};
