import type { DatabaseSync } from 'node:sqlite';

import { localDate, nightsBetween, type Booking } from '../../src/features/travel/model.ts';
import type { BookingReview, StayAction, StayActionInput, StayOperations } from '../../src/features/travel/scenario2-model.ts';
import { TravelError } from './errors.ts';
import { arrivalReportHours, checkoutPhotoHours, hostPhotoHours, lateFeeCentsPerStartedHour } from './scenario2-policy.ts';

const hour = 3_600_000;
const conditionImage = '/api/travel/bookings/';

type Progress = { checked_in_at: string | null; checked_out_at: string | null; inspected_at: string | null; no_show_at: string | null };
type EvidenceKind = StayOperations['evidence'][number]['kind'];
const evidenceActions = { host_photo: 'host_pre', report_arrival_damage: 'arrival_damage', checkout_photo: 'traveler_post' } as const;

function nextYear(date: Date) {
  const end = new Date(date);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  if (end.getUTCMonth() !== date.getUTCMonth()) end.setUTCDate(0);
  return end.toISOString();
}

function milliseconds(value: string | null | undefined) {
  return value ? Date.parse(value) : NaN;
}

export class DemoStayOperations {
  readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  private progress(id: string) {
    return this.db.prepare('SELECT * FROM travel_stay_progress WHERE booking_id=?').get(id) as Progress | undefined;
  }

  view(booking: Booking, review: BookingReview, now: Date): StayOperations {
    const progress = this.progress(booking.id);
    const evidence = (this.db.prepare(
      'SELECT kind, captured_at, recorded_at FROM travel_condition_evidence WHERE booking_id=? ORDER BY recorded_at, kind',
    ).all(booking.id) as { kind: EvidenceKind; captured_at: string; recorded_at: string }[]).map((row) => ({
      kind: row.kind, capturedAt: row.captured_at, recordedAt: row.recorded_at,
      sampleUrl: conditionImage + booking.id + '/condition-sample',
      synthetic: true as const,
    }));
    const has = (kind: EvidenceKind) => evidence.some((photo) => photo.kind === kind);
    const start = Date.parse(review.checkInAt);
    const end = Date.parse(review.checkoutAt);
    const time = now.getTime();
    const state = booking.status === 'cancelled' ? 'cancelled' : progress?.no_show_at ? 'no_show'
      : progress?.inspected_at ? 'completed' : progress?.checked_out_at ? 'inspection_pending'
      : progress?.checked_in_at ? 'in_stay' : 'confirmed';
    const actions: StayAction[] = [];
    if (booking.role === 'host') {
      if (state === 'confirmed' && !has('host_pre') && time >= start - hostPhotoHours * hour && time < start) actions.push('host_photo');
      if (state === 'confirmed' && time >= end) actions.push('record_no_show');
      if (state === 'inspection_pending' && has('host_pre') && has('traveler_post')) actions.push('simulate_inspection');
    } else {
      if (state === 'confirmed' && has('host_pre') && time >= start && time < end) actions.push('check_in');
      if (state === 'in_stay' && !has('arrival_damage') && time <= milliseconds(progress?.checked_in_at) + arrivalReportHours * hour) {
        actions.push('report_arrival_damage');
      }
      if ((state === 'in_stay' || state === 'inspection_pending') && !has('traveler_post') && time <= end + checkoutPhotoHours * hour) {
        actions.push('checkout_photo');
      }
      if (state === 'in_stay') actions.push('check_out');
    }
    return {
      state, actions, evidence, checkInAt: review.checkInAt, checkoutAt: review.checkoutAt,
      secondsUntilCheckIn: Math.max(0, Math.ceil((start - time) / 1000)),
      secondsUntilCheckout: Math.max(0, Math.ceil((end - time) / 1000)),
      simulatedAccessActive: booking.role === 'traveler' && state === 'in_stay' && time >= start && time < end,
      housekeeping: state === 'completed' ? 'inspected' : state === 'inspection_pending' ? 'inspection_pending' : 'not_requested',
    };
  }

  advance(booking: Booking, review: BookingReview, member: string, host: string, input: StayActionInput, now: Date) {
    const before = this.view(booking, review, now);
    const action = input.action;
    const photo = action in evidenceActions ? evidenceActions[action as keyof typeof evidenceActions] : undefined;
    const needsHost = action === 'host_photo' || action === 'simulate_inspection' || action === 'record_no_show';
    if (booking.role !== (needsHost ? 'host' : 'traveler')) {
      throw new TravelError(403, 'stay_action_forbidden', 'This action belongs to the other booking participant.');
    }
    const progress = this.progress(booking.id);
    if ((photo && before.evidence.some((item) => item.kind === photo)) ||
      (action === 'check_in' && booking.role === 'traveler' && progress?.checked_in_at) ||
      (action === 'check_out' && booking.role === 'traveler' && progress?.checked_out_at) ||
      (action === 'simulate_inspection' && booking.role === 'host' && progress?.inspected_at) ||
      (action === 'record_no_show' && booking.role === 'host' && progress?.no_show_at)) return before;
    if (!before.actions.includes(action)) throw new TravelError(409, 'stay_action_blocked', 'This action is outside the permitted window or role.');
    const at = now.toISOString();
    if (photo) {
      const capture = input.capturedAt ?? at;
      const capturedTime = Date.parse(capture);
      if (!Number.isFinite(capturedTime) || new Date(capturedTime).toISOString() !== capture || capturedTime > now.getTime()) {
        throw new TravelError(422, 'capture_time_invalid', 'Send a valid ISO capture timestamp in UTC.');
      }
      const earliest = photo === 'host_pre' ? Date.parse(review.checkInAt) - hostPhotoHours * hour : milliseconds(progress?.checked_in_at);
      const latest = photo === 'host_pre' ? Date.parse(review.checkInAt)
        : photo === 'arrival_damage' ? earliest + arrivalReportHours * hour
          : Math.min(Date.parse(review.checkoutAt), milliseconds(progress?.checked_out_at) || now.getTime());
      if (capturedTime < earliest || capturedTime > latest) {
        throw new TravelError(422, 'capture_time_invalid', 'The sample capture is outside the allowed window.');
      }
      this.db.prepare('INSERT INTO travel_condition_evidence VALUES (?, ?, ?, ?, ?)').run(booking.id, photo, member, capture, at);
    } else if (action === 'check_in') {
      this.db.prepare('INSERT INTO travel_stay_progress (booking_id, checked_in_at) VALUES (?, ?)').run(booking.id, at);
    } else if (action === 'check_out') {
      this.db.prepare('UPDATE travel_stay_progress SET checked_out_at=? WHERE booking_id=?').run(at, booking.id);
    } else if (action === 'record_no_show') {
      this.db.prepare('INSERT INTO travel_stay_progress (booking_id, no_show_at) VALUES (?, ?)').run(booking.id, at);
    } else if (action === 'simulate_inspection' && progress?.checked_in_at && progress.checked_out_at) {
      const lateHours = Math.max(0, Math.ceil((Date.parse(progress.checked_out_at) - Date.parse(review.checkoutAt)) / hour));
      const deduction = Math.min(review.deposit.securityHold, lateHours * lateFeeCentsPerStartedHour);
      this.db.prepare('UPDATE travel_stay_progress SET inspected_at=? WHERE booking_id=?').run(at, booking.id);
      this.db.prepare('INSERT INTO travel_demo_settlements VALUES (?, ?, ?, ?, ?)')
        .run(booking.id, 'settled', review.deposit.securityHold - deduction, deduction, at);
      const zone = booking.house.timezone;
      const nights = Math.min(booking.nights, nightsBetween(localDate(new Date(progress.checked_in_at), zone),
        localDate(new Date(progress.checked_out_at), zone)));
      if (nights > 0) this.db.prepare('INSERT INTO travel_credit_issuance VALUES (?, ?, ?, ?, ?)')
        .run(booking.id, host, nights, at, nextYear(now));
    }
    return this.view(booking, review, now);
  }
}
