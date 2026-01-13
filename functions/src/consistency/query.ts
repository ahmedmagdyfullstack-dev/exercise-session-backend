import { Firestore } from 'firebase-admin/firestore';
import { Session } from '../models/session';
import { getLast28DaysRange } from '../utils/time';

/**
 * Single query with range filter on startTime. Requires an index on sessions.startTime.
 */
export async function getSessionsForLast28Days(db: Firestore, userId: string): Promise<Session[]> {
  const { start, end } = getLast28DaysRange();
  
  const snap = await db
    .collection('users')
    .doc(userId)
    .collection('sessions')
    .where('startTime', '>=', start)
    .where('startTime', '<=', end)
    .get();
  
  return snap.docs.map(doc => doc.data() as Session);
}
