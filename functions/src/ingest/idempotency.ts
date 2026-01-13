import { Firestore, Timestamp, Transaction } from 'firebase-admin/firestore';
import { IdempotencyRecord } from '../models/session';
import { generateIdempotencyKey, hashPayload } from '../utils/hashing';

export async function checkIdempotencyKey(
  db: Firestore,
  txn: Transaction,
  userId: string,
  idempotencyKey: string
): Promise<{ exists: boolean; sessionId?: string }> {
  const ref = db.collection('users').doc(userId).collection('idempotency').doc(idempotencyKey);
  const doc = await txn.get(ref);
  
  if (doc.exists) {
    const data = doc.data() as IdempotencyRecord;
    return { exists: true, sessionId: data.sessionId };
  }
  
  return { exists: false };
}

export function createIdempotencyKey(
  db: Firestore,
  txn: Transaction,
  userId: string,
  sessionId: string,
  idempotencyKey: string
): void {
  const ref = db.collection('users').doc(userId).collection('idempotency').doc(idempotencyKey);
  
  const record: IdempotencyRecord = {
    key: idempotencyKey,
    sessionId,
    createdAt: Timestamp.now(),
  };
  
  txn.set(ref, record);
}

/**
 * If client provides a key, use it. Otherwise generate one deterministically
 * from the request so the same payload always gets the same key.
 */
export function getIdempotencyKey(
  providedKey: string | undefined,
  userId: string,
  deviceId: string,
  sessionClientId: string,
  payload: any
): string {
  if (providedKey) return providedKey;
  
  const payloadHash = hashPayload(payload);
  return generateIdempotencyKey(userId, deviceId, sessionClientId, payloadHash);
}
