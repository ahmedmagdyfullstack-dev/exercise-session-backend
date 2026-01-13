import * as functions from 'firebase-functions/v2';
import * as admin from 'firebase-admin';
import { ingestSession, IngestRequest } from './ingest/ingestSession';
import { getSessionsForLast28Days } from './consistency/query';
import { calculateConsistencyScore } from './consistency/score';

admin.initializeApp();
const db = admin.firestore();

export const ingest = functions.https.onRequest({ cors: true }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = req.body as IngestRequest;
    
    const headerKey = req.get('Idempotency-Key');
    if (headerKey) body.idempotencyKey = headerKey;
    
    const result = await ingestSession(db, body);
    res.status(200).json(result);
  } catch (err: any) {
    console.error('ingest error:', err);
    
    if (err.name === 'ValidationError') {
      res.status(400).json({ error: err.message, success: false });
    } else {
      res.status(500).json({ error: 'Internal server error', success: false });
    }
  }
});

export const consistencyScore = functions.https.onRequest({ cors: true }, async (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const userId = req.query.userId as string;
    if (!userId) {
      res.status(400).json({ error: 'Missing userId parameter' });
      return;
    }
    
    const sessions = await getSessionsForLast28Days(db, userId);
    const result = calculateConsistencyScore(sessions);
    res.status(200).json(result);
  } catch (err: any) {
    console.error('consistencyScore error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});
