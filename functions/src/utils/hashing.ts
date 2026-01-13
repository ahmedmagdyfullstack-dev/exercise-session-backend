import { createHash } from 'crypto';

export function hash(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

export function generateIdempotencyKey(
  userId: string,
  deviceId: string,
  sessionClientId: string,
  payloadHash: string
): string {
  return hash(`${userId}:${deviceId}:${sessionClientId}:${payloadHash}`);
}

/** Sort keys before stringify to ensure same object always hashes the same */
export function hashPayload(payload: any): string {
  const normalized = JSON.stringify(payload, Object.keys(payload).sort());
  return hash(normalized);
}
