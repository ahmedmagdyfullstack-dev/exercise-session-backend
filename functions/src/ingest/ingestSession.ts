import { Firestore, Timestamp } from 'firebase-admin/firestore';
import { SessionEvent, SessionEventInput } from '../models/event';
import { Session } from '../models/session';
import { validateIngestPayload, validateEvent } from './validators';
import { toTimestamp } from '../utils/time';
import { checkIdempotencyKey, createIdempotencyKey, getIdempotencyKey } from './idempotency';
import { recomputeSessionData } from './aggregates';

export interface IngestRequest {
  userId: string;
  sessionId: string;
  events: SessionEventInput[];
  deviceId?: string;
  sessionClientId?: string;
  idempotencyKey?: string;
}

export interface IngestResponse {
  success: boolean;
  sessionId: string;
  message: string;
  metadata: {
    ingestIdempotentHit: boolean;
    eventsInserted: number;
    aggregateRecomputed: boolean;
  };
}

function normalizeEvent(input: SessionEventInput): SessionEvent {
  validateEvent(input);
  
  const event: SessionEvent = {
    eventId: input.eventId,
    type: input.type,
    timestamp: toTimestamp(input.timestamp),
  };
  
  if (input.durationSec !== undefined) event.durationSec = input.durationSec;
  if (input.calories !== undefined) event.calories = input.calories;
  
  return event;
}

export async function ingestSession(
  db: Firestore,
  request: IngestRequest
): Promise<IngestResponse> {
  validateIngestPayload(request);
  
  const { userId, sessionId, events } = request;
  const deviceId = request.deviceId || 'unknown';
  const sessionClientId = request.sessionClientId || sessionId;
  
  const idempotencyKey = getIdempotencyKey(
    request.idempotencyKey,
    userId,
    deviceId,
    sessionClientId,
    { events }
  );
  
  const normalizedEvents = events.map(normalizeEvent);
  
  let wasAlreadyProcessed = false;
  let eventsInserted = 0;
  let didRecompute = false;
  
  await db.runTransaction(async (txn) => {
    // Firestore requires all reads before any writes, so we batch them up front
    
    const idempotencyCheck = await checkIdempotencyKey(db, txn, userId, idempotencyKey);
    
    if (idempotencyCheck.exists) {
      wasAlreadyProcessed = true;
      return;
    }
    
    const sessionRef = db.collection('users').doc(userId).collection('sessions').doc(sessionId);
    const sessionDoc = await txn.get(sessionRef);
    const existingEventsSnap = await txn.get(sessionRef.collection('events'));
    
    const allEvents: SessionEvent[] = [];
    existingEventsSnap.forEach(doc => allEvents.push(doc.data() as SessionEvent));
    
    // Check which events we're about to insert already exist
    const pendingWrites: { ref: any; event: SessionEvent; alreadyExists: boolean }[] = [];
    for (const event of normalizedEvents) {
      const eventRef = sessionRef.collection('events').doc(event.eventId);
      const eventDoc = await txn.get(eventRef);
      pendingWrites.push({ ref: eventRef, event, alreadyExists: eventDoc.exists });
    }
    
    // Now do all the writes
    createIdempotencyKey(db, txn, userId, sessionId, idempotencyKey);
    
    for (const { ref, event, alreadyExists } of pendingWrites) {
      if (!alreadyExists) {
        txn.set(ref, event);
        eventsInserted++;
        allEvents.push(event);
      }
    }
    
    // Always recompute from all events - avoids double-counting on retries
    const { aggregate, aggregateVersion, startTime, endTime } = recomputeSessionData(allEvents);
    
    const session: Session = {
      sessionId,
      userId,
      startTime,
      endTime,
      aggregate,
      aggregateVersion,
      updatedAt: Timestamp.now(),
    };
    
    if (sessionDoc.exists) {
      txn.update(sessionRef, session as any);
    } else {
      txn.set(sessionRef, session);
    }
    
    didRecompute = true;
  });
  
  // Structured log for monitoring retry rates and debugging
  console.log(JSON.stringify({
    ingestIdempotentHit: wasAlreadyProcessed,
    eventsInserted,
    aggregateRecomputed: didRecompute,
    userId,
    sessionId,
    idempotencyKey,
  }));
  
  return {
    success: true,
    sessionId,
    message: wasAlreadyProcessed ? 'Request already processed (idempotent)' : 'Session ingested successfully',
    metadata: {
      ingestIdempotentHit: wasAlreadyProcessed,
      eventsInserted,
      aggregateRecomputed: didRecompute,
    },
  };
}
