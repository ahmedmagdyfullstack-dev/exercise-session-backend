import { calculateConsistencyScore } from '../src/consistency/score';
import { Session } from '../src/models/session';
import { Timestamp } from 'firebase-admin/firestore';
import { subDays, startOfDay, addDays } from 'date-fns';

describe('Consistency Score - Weird Timestamps', () => {
  test('should handle sessions with future timestamps', () => {
    const today = startOfDay(new Date());
    const sessions: Session[] = [
      {
        sessionId: 's1',
        userId: 'user1',
        startTime: Timestamp.fromDate(subDays(today, 5)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v1',
        updatedAt: Timestamp.now(),
      },
      {
        sessionId: 's2',
        userId: 'user1',
        // Future timestamp (query layer should filter, but scoring handles gracefully)
        startTime: Timestamp.fromDate(addDays(today, 10)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v2',
        updatedAt: Timestamp.now(),
      },
    ];

    const result = calculateConsistencyScore(sessions);

    // Scoring function processes what it receives (query filters in practice)
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.bullets.length).toBeGreaterThanOrEqual(3);
  });

  test('should handle sessions older than 28 days', () => {
    const today = startOfDay(new Date());
    const sessions: Session[] = [
      {
        sessionId: 's1',
        userId: 'user1',
        startTime: Timestamp.fromDate(subDays(today, 5)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v1',
        updatedAt: Timestamp.now(),
      },
      {
        sessionId: 's2',
        userId: 'user1',
        // 30 days ago (query layer filters in practice)
        startTime: Timestamp.fromDate(subDays(today, 30)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v2',
        updatedAt: Timestamp.now(),
      },
    ];

    const result = calculateConsistencyScore(sessions);

    // Scoring function processes what it receives
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.bullets.length).toBeGreaterThanOrEqual(3);
  });

  test('should handle sessions with null startTime', () => {
    const today = startOfDay(new Date());
    const sessions: Session[] = [
      {
        sessionId: 's1',
        userId: 'user1',
        startTime: Timestamp.fromDate(subDays(today, 5)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v1',
        updatedAt: Timestamp.now(),
      },
      {
        sessionId: 's2',
        userId: 'user1',
        startTime: null, // Invalid startTime
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v2',
        updatedAt: Timestamp.now(),
      },
    ];

    const result = calculateConsistencyScore(sessions);

    // Only the session with valid startTime should count
    expect(result.bullets).toContain('You trained 1 of 28 days');
  });

  test('should handle sessions at exact 28-day boundary', () => {
    const today = startOfDay(new Date());
    const sessions: Session[] = [
      {
        sessionId: 's1',
        userId: 'user1',
        // Exactly 27 days ago (inclusive in 28-day window)
        startTime: Timestamp.fromDate(subDays(today, 27)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v1',
        updatedAt: Timestamp.now(),
      },
      {
        sessionId: 's2',
        userId: 'user1',
        // Today
        startTime: Timestamp.fromDate(today),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v2',
        updatedAt: Timestamp.now(),
      },
    ];

    const result = calculateConsistencyScore(sessions);

    // Both should count (boundary inclusive)
    expect(result.bullets).toContain('You trained 2 of 28 days');
    
    // Chart should show sessions at first and last day
    expect(result.chart.sessionsPerDay[0]).toBeGreaterThan(0);
    expect(result.chart.sessionsPerDay[27]).toBeGreaterThan(0);
  });

  test('should handle very old sessions correctly', () => {
    const sessions: Session[] = [
      {
        sessionId: 's1',
        userId: 'user1',
        // 1 year ago (would be filtered by query in practice)
        startTime: Timestamp.fromDate(new Date('2025-01-12T10:00:00Z')),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v1',
        updatedAt: Timestamp.now(),
      },
    ];

    const result = calculateConsistencyScore(sessions);

    // Old session outside 28-day window won't match any day in chart
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.chart.days).toHaveLength(28);
  });

  test('should handle sessions with millisecond precision', () => {
    const today = startOfDay(new Date());
    const targetDay = subDays(today, 3);
    
    const sessions: Session[] = [
      {
        sessionId: 's1',
        userId: 'user1',
        // Session with specific milliseconds
        startTime: Timestamp.fromMillis(targetDay.getTime() + 123),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v1',
        updatedAt: Timestamp.now(),
      },
      {
        sessionId: 's2',
        userId: 'user1',
        // Another session same day, different milliseconds
        startTime: Timestamp.fromMillis(targetDay.getTime() + 456789),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v2',
        updatedAt: Timestamp.now(),
      },
    ];

    const result = calculateConsistencyScore(sessions);

    // Both sessions should be grouped to same day
    expect(result.bullets).toContain('You trained 1 of 28 days');
    const sessionsOnDay = result.chart.sessionsPerDay.filter(count => count === 2);
    expect(sessionsOnDay.length).toBe(1);
  });
});

