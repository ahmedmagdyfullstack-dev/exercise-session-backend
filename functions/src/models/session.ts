import { Timestamp } from 'firebase-admin/firestore';

export interface SessionAggregate {
  totalDurationSec: number;
  totalCalories: number;
  eventCount: number;
}

export interface Session {
  sessionId: string;
  userId: string;
  startTime: Timestamp | null;
  endTime: Timestamp | null;
  aggregate: SessionAggregate;
  aggregateVersion: string;
  updatedAt: Timestamp;
}

export interface IdempotencyRecord {
  key: string;
  sessionId: string;
  createdAt: Timestamp;
}

