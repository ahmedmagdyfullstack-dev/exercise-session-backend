import { Timestamp } from 'firebase-admin/firestore';
import { startOfDay, subDays, isAfter, isBefore, addMinutes } from 'date-fns';

export function toTimestamp(input: Date | Timestamp | string | number): Timestamp {
  if (input instanceof Timestamp) return input;
  if (input instanceof Date) return Timestamp.fromDate(input);
  if (typeof input === 'number') return Timestamp.fromMillis(input);
  if (typeof input === 'string') return Timestamp.fromDate(new Date(input));
  throw new Error(`Invalid timestamp input: ${input}`);
}

/** Valid range: 30 days in the past to 5 minutes in the future */
export function validateTimestamp(ts: Timestamp): boolean {
  const now = new Date();
  const date = ts.toDate();
  return !isAfter(date, addMinutes(now, 5)) && !isBefore(date, subDays(now, 30));
}

export function getStartOfDayUTC(date: Date): Date {
  return startOfDay(date);
}

export function getLast28DaysRange(): { start: Timestamp; end: Timestamp } {
  const now = new Date();
  
  const endOfToday = new Date(now);
  endOfToday.setUTCHours(23, 59, 59, 999);
  
  const startDate = subDays(startOfDay(now), 27);
  startDate.setUTCHours(0, 0, 0, 0);
  
  return {
    start: Timestamp.fromDate(startDate),
    end: Timestamp.fromDate(endOfToday),
  };
}
