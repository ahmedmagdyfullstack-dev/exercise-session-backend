import * as admin from 'firebase-admin';
import { ingestSession, IngestRequest } from '../src/ingest/ingestSession';

const db = admin.firestore();

describe('Ingest - Partial Update', () => {
  const userId = 'test-user-partial';
  const sessionId = 'session-partial-1';

  beforeEach(async () => {
    // Clean up test data
    const userRef = db.collection('users').doc(userId);
    
    const sessionsSnapshot = await userRef.collection('sessions').get();
    for (const doc of sessionsSnapshot.docs) {
      const eventsSnapshot = await doc.ref.collection('events').get();
      for (const eventDoc of eventsSnapshot.docs) {
        await eventDoc.ref.delete();
      }
      await doc.ref.delete();
    }
    
    const idempotencySnapshot = await userRef.collection('idempotency').get();
    for (const doc of idempotencySnapshot.docs) {
      await doc.ref.delete();
    }
  });

  test('should merge START event followed by END and METRIC events', async () => {
    // First request: START only
    const request1: IngestRequest = {
      userId,
      sessionId,
      events: [
        {
          eventId: 'start-event',
          type: 'START',
          timestamp: new Date('2026-01-10T08:00:00Z'),
        },
      ],
      idempotencyKey: 'partial-key-1',
    };

    const result1 = await ingestSession(db, request1);
    expect(result1.success).toBe(true);

    // Verify initial state
    let sessionDoc = await db
      .collection('users')
      .doc(userId)
      .collection('sessions')
      .doc(sessionId)
      .get();
    
    let sessionData = sessionDoc.data();
    expect(sessionData?.aggregate.eventCount).toBe(1);
    expect(sessionData?.startTime).toBeTruthy();
    expect(sessionData?.endTime).toBeNull();

    // Second request: END + METRIC
    const request2: IngestRequest = {
      userId,
      sessionId,
      events: [
        {
          eventId: 'end-event',
          type: 'END',
          timestamp: new Date('2026-01-10T09:00:00Z'),
        },
        {
          eventId: 'metric-event',
          type: 'METRIC',
          timestamp: new Date('2026-01-10T08:30:00Z'),
          durationSec: 3600,
          calories: 500,
        },
      ],
      idempotencyKey: 'partial-key-2',
    };

    const result2 = await ingestSession(db, request2);
    expect(result2.success).toBe(true);

    // Verify merged state
    sessionDoc = await db
      .collection('users')
      .doc(userId)
      .collection('sessions')
      .doc(sessionId)
      .get();
    
    sessionData = sessionDoc.data();
    expect(sessionData?.aggregate.eventCount).toBe(3);
    expect(sessionData?.aggregate.totalDurationSec).toBe(3600);
    expect(sessionData?.aggregate.totalCalories).toBe(500);
    expect(sessionData?.startTime).toBeTruthy();
    expect(sessionData?.endTime).toBeTruthy();
  });

  test('should handle incremental metric additions', async () => {
    // Request 1: Initial metric
    await ingestSession(db, {
      userId,
      sessionId,
      events: [
        {
          eventId: 'metric-1',
          type: 'METRIC',
          timestamp: new Date('2026-01-10T10:00:00Z'),
          durationSec: 600,
          calories: 100,
        },
      ],
      idempotencyKey: 'incremental-1',
    });

    // Request 2: Add another metric
    await ingestSession(db, {
      userId,
      sessionId,
      events: [
        {
          eventId: 'metric-2',
          type: 'METRIC',
          timestamp: new Date('2026-01-10T10:10:00Z'),
          durationSec: 600,
          calories: 100,
        },
      ],
      idempotencyKey: 'incremental-2',
    });

    // Request 3: Add third metric
    await ingestSession(db, {
      userId,
      sessionId,
      events: [
        {
          eventId: 'metric-3',
          type: 'METRIC',
          timestamp: new Date('2026-01-10T10:20:00Z'),
          durationSec: 600,
          calories: 100,
        },
      ],
      idempotencyKey: 'incremental-3',
    });

    // Verify cumulative aggregates
    const sessionDoc = await db
      .collection('users')
      .doc(userId)
      .collection('sessions')
      .doc(sessionId)
      .get();
    
    const sessionData = sessionDoc.data();
    expect(sessionData?.aggregate.eventCount).toBe(3);
    expect(sessionData?.aggregate.totalDurationSec).toBe(1800);
    expect(sessionData?.aggregate.totalCalories).toBe(300);
  });

  test('should handle empty initial session followed by events', async () => {
    // This simulates a session being created without events first
    // Then events arriving later

    // Request 1: Single event
    await ingestSession(db, {
      userId,
      sessionId,
      events: [
        {
          eventId: 'event-1',
          type: 'START',
          timestamp: new Date('2026-01-11T07:00:00Z'),
        },
      ],
      idempotencyKey: 'empty-to-full-1',
    });

    let sessionDoc = await db
      .collection('users')
      .doc(userId)
      .collection('sessions')
      .doc(sessionId)
      .get();
    
    expect(sessionDoc.exists).toBe(true);
    expect(sessionDoc.data()?.aggregate.eventCount).toBe(1);

    // Request 2: Add more events
    await ingestSession(db, {
      userId,
      sessionId,
      events: [
        {
          eventId: 'event-2',
          type: 'METRIC',
          timestamp: new Date('2026-01-11T07:30:00Z'),
          durationSec: 1800,
          calories: 250,
        },
        {
          eventId: 'event-3',
          type: 'END',
          timestamp: new Date('2026-01-11T08:00:00Z'),
        },
      ],
      idempotencyKey: 'empty-to-full-2',
    });

    sessionDoc = await db
      .collection('users')
      .doc(userId)
      .collection('sessions')
      .doc(sessionId)
      .get();
    
    const sessionData = sessionDoc.data();
    expect(sessionData?.aggregate.eventCount).toBe(3);
    expect(sessionData?.aggregate.totalDurationSec).toBe(1800);
    expect(sessionData?.aggregate.totalCalories).toBe(250);
  });
});

