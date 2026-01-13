import * as admin from 'firebase-admin';
import { ingestSession, IngestRequest } from '../src/ingest/ingestSession';

const db = admin.firestore();

describe('Ingest - Retry & Duplicate Handling', () => {
  const userId = 'test-user-retry';
  const sessionId = 'session-retry-1';

  beforeEach(async () => {
    // Clean up test data
    const userRef = db.collection('users').doc(userId);
    
    // Delete sessions
    const sessionsSnapshot = await userRef.collection('sessions').get();
    for (const doc of sessionsSnapshot.docs) {
      const eventsSnapshot = await doc.ref.collection('events').get();
      for (const eventDoc of eventsSnapshot.docs) {
        await eventDoc.ref.delete();
      }
      await doc.ref.delete();
    }
    
    // Delete idempotency keys
    const idempotencySnapshot = await userRef.collection('idempotency').get();
    for (const doc of idempotencySnapshot.docs) {
      await doc.ref.delete();
    }
  });

  test('should handle exact duplicate with same idempotency key', async () => {
    const request: IngestRequest = {
      userId,
      sessionId,
      events: [
        {
          eventId: 'event-1',
          type: 'START',
          timestamp: new Date('2026-01-10T10:00:00Z'),
        },
        {
          eventId: 'event-2',
          type: 'METRIC',
          timestamp: new Date('2026-01-10T10:30:00Z'),
          durationSec: 1800,
          calories: 300,
        },
      ],
      idempotencyKey: 'test-idempotency-key-1',
    };

    // First request
    const result1 = await ingestSession(db, request);
    expect(result1.success).toBe(true);
    expect(result1.metadata.ingestIdempotentHit).toBe(false);
    expect(result1.metadata.eventsInserted).toBe(2);
    expect(result1.metadata.aggregateRecomputed).toBe(true);

    // Second request (duplicate)
    const result2 = await ingestSession(db, request);
    expect(result2.success).toBe(true);
    expect(result2.metadata.ingestIdempotentHit).toBe(true);
    expect(result2.metadata.eventsInserted).toBe(0);
    expect(result2.metadata.aggregateRecomputed).toBe(false);

    // Verify only one session exists
    const sessionDoc = await db
      .collection('users')
      .doc(userId)
      .collection('sessions')
      .doc(sessionId)
      .get();
    
    expect(sessionDoc.exists).toBe(true);
    const sessionData = sessionDoc.data();
    expect(sessionData?.aggregate.eventCount).toBe(2);
    expect(sessionData?.aggregate.totalDurationSec).toBe(1800);
    expect(sessionData?.aggregate.totalCalories).toBe(300);

    // Verify only two events exist
    const eventsSnapshot = await sessionDoc.ref.collection('events').get();
    expect(eventsSnapshot.size).toBe(2);
  });

  test('should handle multiple retries without duplication', async () => {
    const request: IngestRequest = {
      userId,
      sessionId,
      events: [
        {
          eventId: 'event-3',
          type: 'START',
          timestamp: new Date('2026-01-11T08:00:00Z'),
          durationSec: 3600,
          calories: 500,
        },
      ],
      idempotencyKey: 'test-idempotency-key-2',
    };

    // Multiple retries
    for (let i = 0; i < 5; i++) {
      const result = await ingestSession(db, request);
      expect(result.success).toBe(true);
      
      if (i === 0) {
        expect(result.metadata.ingestIdempotentHit).toBe(false);
      } else {
        expect(result.metadata.ingestIdempotentHit).toBe(true);
      }
    }

    // Verify only one event
    const eventsSnapshot = await db
      .collection('users')
      .doc(userId)
      .collection('sessions')
      .doc(sessionId)
      .collection('events')
      .get();
    
    expect(eventsSnapshot.size).toBe(1);
  });

  test('should auto-generate idempotency key when not provided', async () => {
    const request: IngestRequest = {
      userId,
      sessionId,
      deviceId: 'device-123',
      sessionClientId: 'client-session-456',
      events: [
        {
          eventId: 'event-4',
          type: 'METRIC',
          timestamp: new Date('2026-01-11T09:00:00Z'),
          calories: 100,
        },
      ],
    };

    // First request without explicit idempotency key
    const result1 = await ingestSession(db, request);
    expect(result1.success).toBe(true);
    expect(result1.metadata.ingestIdempotentHit).toBe(false);

    // Second request with same payload should be idempotent
    const result2 = await ingestSession(db, request);
    expect(result2.success).toBe(true);
    expect(result2.metadata.ingestIdempotentHit).toBe(true);
  });
});

