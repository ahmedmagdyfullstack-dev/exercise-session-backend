import { SessionEventInput } from '../models/event';
import { toTimestamp, validateTimestamp } from '../utils/time';

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function validateEvent(event: SessionEventInput): void {
  if (!event.eventId || typeof event.eventId !== 'string') {
    throw new ValidationError('Missing or invalid eventId');
  }
  
  if (!['START', 'END', 'METRIC'].includes(event.type)) {
    throw new ValidationError(`Invalid event type: ${event.type}`);
  }
  
  try {
    const ts = toTimestamp(event.timestamp);
    if (!validateTimestamp(ts)) {
      throw new ValidationError('Timestamp out of range (must be within 30 days past to 5 min future)');
    }
  } catch (err) {
    throw new ValidationError(`Invalid timestamp: ${err}`);
  }
  
  if (event.durationSec !== undefined && (typeof event.durationSec !== 'number' || event.durationSec < 0)) {
    throw new ValidationError('durationSec must be a non-negative number');
  }
  
  if (event.calories !== undefined && (typeof event.calories !== 'number' || event.calories < 0)) {
    throw new ValidationError('calories must be a non-negative number');
  }
}

export function validateIngestPayload(payload: {
  userId?: string;
  sessionId?: string;
  events?: any[];
}): void {
  if (!payload.userId || typeof payload.userId !== 'string') {
    throw new ValidationError('Missing or invalid userId');
  }
  
  if (!payload.sessionId || typeof payload.sessionId !== 'string') {
    throw new ValidationError('Missing or invalid sessionId');
  }
  
  if (!Array.isArray(payload.events) || payload.events.length === 0) {
    throw new ValidationError('events must be a non-empty array');
  }
  
  payload.events.forEach((event, i) => {
    try {
      validateEvent(event);
    } catch (err) {
      throw new ValidationError(`Event[${i}]: ${err}`);
    }
  });
}
