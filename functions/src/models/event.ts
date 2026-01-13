import { Timestamp } from 'firebase-admin/firestore';

export type EventType = 'START' | 'END' | 'METRIC';

export interface SessionEvent {
  eventId: string;
  type: EventType;
  timestamp: Timestamp;
  durationSec?: number;
  calories?: number;
}

export interface SessionEventInput {
  eventId: string;
  type: EventType;
  timestamp: Date | Timestamp | string | number;
  durationSec?: number;
  calories?: number;
}

