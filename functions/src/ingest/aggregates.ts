import { SessionEvent } from '../models/event';
import { SessionAggregate } from '../models/session';
import { hash } from '../utils/hashing';
import { Timestamp } from 'firebase-admin/firestore';

export function sortEvents(events: SessionEvent[]): SessionEvent[] {
  return [...events].sort((a, b) => a.timestamp.toMillis() - b.timestamp.toMillis());
}

export function computeAggregate(events: SessionEvent[]): SessionAggregate {
  let totalDurationSec = 0;
  let totalCalories = 0;
  
  for (const e of events) {
    if (e.durationSec !== undefined) totalDurationSec += e.durationSec;
    if (e.calories !== undefined) totalCalories += e.calories;
  }
  
  return { totalDurationSec, totalCalories, eventCount: events.length };
}

/**
 * Hash of sorted events - changes when events are added/modified.
 * Useful for detecting aggregate drift.
 */
export function computeAggregateVersion(events: SessionEvent[]): string {
  const sorted = sortEvents(events);
  const sig = sorted
    .map(e => `${e.eventId}:${e.type}:${e.timestamp.toMillis()}:${e.durationSec ?? ''}:${e.calories ?? ''}`)
    .join('|');
  return hash(sig);
}

export function extractTimeRange(events: SessionEvent[]): { startTime: Timestamp | null; endTime: Timestamp | null } {
  if (events.length === 0) {
    return { startTime: null, endTime: null };
  }
  
  const sorted = sortEvents(events);
  const startEvent = sorted.find(e => e.type === 'START');
  const endEvent = sorted.find(e => e.type === 'END');
  
  return {
    startTime: startEvent?.timestamp ?? sorted[0].timestamp,
    endTime: endEvent?.timestamp ?? null,
  };
}

/**
 * Full recompute from all events. We do this instead of incremental updates
 * to avoid double-counting when events arrive out of order or get retried.
 */
export function recomputeSessionData(events: SessionEvent[]) {
  const sorted = sortEvents(events);
  return {
    aggregate: computeAggregate(sorted),
    aggregateVersion: computeAggregateVersion(sorted),
    ...extractTimeRange(sorted),
  };
}
