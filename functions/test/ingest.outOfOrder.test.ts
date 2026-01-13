import * as admin from 'firebase-admin';
import { ingestSession } from '../src/ingest/ingestSession';

const db = admin.firestore();

describe('ingest: out-of-order events', () => {
  const userId = 'test-user-ooo';
  const sessionId = 'session-ooo-1';

  beforeEach(async () => {
    const userRef = db.collection('users').doc(userId);
    
    const sessionsSnap = await userRef.collection('sessions').get();
    for (const doc of sessionsSnap.docs) {
      const eventsSnap = await doc.ref.collection('events').get();
      for (const e of eventsSnap.docs) await e.ref.delete();
      await doc.ref.delete();
    }
    
    const idempotencySnap = await userRef.collection('idempotency').get();
    for (const doc of idempotencySnap.docs) await doc.ref.delete();
  });

  test('END arriving before START still orders correctly', async () => {
    // Send END first
    await ingestSession(db, {
      userId,
      sessionId,
      events: [{ eventId: 'event-new', type: 'END', timestamp: new Date('2026-01-10T12:00:00Z'), durationSec: 3600, calories: 500 }],
      idempotencyKey: 'ooo-key-1',
    });

    // Then send START
    await ingestSession(db, {
      userId,
      sessionId,
      events: [{ eventId: 'event-old', type: 'START', timestamp: new Date('2026-01-10T11:00:00Z') }],
      idempotencyKey: 'ooo-key-2',
    });

    const session = await db.collection('users').doc(userId).collection('sessions').doc(sessionId).get();
    const data = session.data();
    
    expect(data?.aggregate.eventCount).toBe(2);
    expect(data?.aggregate.totalDurationSec).toBe(3600);
    expect(data?.aggregate.totalCalories).toBe(500);
    expect(data?.startTime.toDate().getTime()).toBeLessThan(data?.endTime.toDate().getTime());
  });

  test('random insertion order yields correct aggregate', async () => {
    const events = [
      { eventId: 'event-1', timestamp: new Date('2026-01-10T10:00:00Z'), calories: 100 },
      { eventId: 'event-2', timestamp: new Date('2026-01-10T10:15:00Z'), calories: 150 },
      { eventId: 'event-3', timestamp: new Date('2026-01-10T09:45:00Z'), calories: 80 },
      { eventId: 'event-4', timestamp: new Date('2026-01-10T10:30:00Z'), calories: 200 },
    ];

    // Insert in shuffled order: 3, 1, 4, 2
    const order = [2, 0, 3, 1];
    for (let i = 0; i < order.length; i++) {
      const idx = order[i];
      await ingestSession(db, {
        userId,
        sessionId,
        events: [{ ...events[idx], type: 'METRIC' }],
        idempotencyKey: `ooo-multi-key-${i}`,
      });
    }

    const session = await db.collection('users').doc(userId).collection('sessions').doc(sessionId).get();
    expect(session.data()?.aggregate.eventCount).toBe(4);
    expect(session.data()?.aggregate.totalCalories).toBe(530);
  });

  test('late event changes aggregate version', async () => {
    await ingestSession(db, {
      userId,
      sessionId,
      events: [
        { eventId: 'event-a', type: 'START', timestamp: new Date('2026-01-10T10:00:00Z') },
        { eventId: 'event-b', type: 'METRIC', timestamp: new Date('2026-01-10T10:30:00Z'), durationSec: 1800, calories: 300 },
      ],
      idempotencyKey: 'consistency-key-1',
    });

    const v1 = (await db.collection('users').doc(userId).collection('sessions').doc(sessionId).get()).data()?.aggregateVersion;

    // Insert event with earlier timestamp
    await ingestSession(db, {
      userId,
      sessionId,
      events: [{ eventId: 'event-c', type: 'METRIC', timestamp: new Date('2026-01-10T10:15:00Z'), durationSec: 900, calories: 150 }],
      idempotencyKey: 'consistency-key-2',
    });

    const session = await db.collection('users').doc(userId).collection('sessions').doc(sessionId).get();
    const data = session.data();
    
    expect(data?.aggregateVersion).not.toBe(v1);
    expect(data?.aggregate.eventCount).toBe(3);
    expect(data?.aggregate.totalDurationSec).toBe(2700);
    expect(data?.aggregate.totalCalories).toBe(450);
  });
});
