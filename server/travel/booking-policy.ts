import type { DateRange } from '../../src/features/travel/model.ts';

export const DEFAULT_CHECK_IN = '18:00';
export const cancellationWindowHours = 48;

export function checkInInstant(date: string, time: string, timezone: string) {
  const wallTime = date + 'T' + time;
  const nominal = Date.parse(wallTime + ':00Z');
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const offsets = new Set<number>();
  for (const hours of [-24, 0, 24]) {
    const sample = nominal + hours * 3_600_000;
    offsets.add(Date.parse(formatter.format(sample).replace(' ', 'T') + ':00Z') - sample);
  }
  const matches = [...offsets].map((offset) => nominal - offset)
    .filter((instant) => formatter.format(instant).replace(' ', 'T') === wallTime);
  return matches.length ? Math.min(...matches) : null;
}

export function cancellationTimes(checkIn: number) {
  return {
    checkInAt: new Date(checkIn).toISOString(),
    cancellationDeadline: new Date(checkIn - cancellationWindowHours * 3_600_000).toISOString(),
  };
}

export function remainingRanges(listing: DateRange, blocks: DateRange[], today: string): DateRange[] {
  let start = listing.startDate < today ? today : listing.startDate;
  const result: DateRange[] = [];
  for (const block of [...blocks].sort((a, b) => a.startDate.localeCompare(b.startDate))) {
    if (block.checkoutDate <= start) continue;
    if (block.startDate >= listing.checkoutDate) break;
    if (start < block.startDate) result.push({ startDate: start, checkoutDate: block.startDate });
    start = block.checkoutDate;
  }
  if (start < listing.checkoutDate) result.push({ startDate: start, checkoutDate: listing.checkoutDate });
  return result;
}

export function clippedRanges(listing: DateRange, ranges: DateRange[]) {
  return ranges.map((range) => ({
    startDate: range.startDate < listing.startDate ? listing.startDate : range.startDate,
    checkoutDate: range.checkoutDate > listing.checkoutDate ? listing.checkoutDate : range.checkoutDate,
  })).filter((range) => range.checkoutDate > range.startDate);
}
