import { calculateConsistencyScore } from '../src/consistency/score';
import { Session } from '../src/models/session';
import { Timestamp } from 'firebase-admin/firestore';
import { subDays, startOfDay } from 'date-fns';

describe('Consistency Score - Sparse Data', () => {
  test('should calculate score for 2 sessions on consecutive days', () => {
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
        startTime: Timestamp.fromDate(subDays(today, 4)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v2',
        updatedAt: Timestamp.now(),
      },
    ];

    const result = calculateConsistencyScore(sessions);

    // 2 days trained out of 28
    // coverage = 2/28 = 0.071 → 5.0 points
    // maxStreak = 2 → min(2/7, 1) * 20 = 5.7 points
    // longestGap = 26 → (1 - min(26/14, 1)) * 10 = 0 points
    // Total ≈ 11 points

    expect(result.score).toBeGreaterThanOrEqual(10);
    expect(result.score).toBeLessThanOrEqual(12);
    expect(result.bullets).toContain('You trained 2 of 28 days');
    expect(result.bullets).toContain('Longest streak: 2 days');
    expect(result.chart.days).toHaveLength(28);
    expect(result.chart.sessionsPerDay.reduce((a, b) => a + b, 0)).toBe(2);
  });

  test('should calculate score for 2 sessions on non-consecutive days', () => {
    const today = startOfDay(new Date());
    const sessions: Session[] = [
      {
        sessionId: 's1',
        userId: 'user1',
        startTime: Timestamp.fromDate(subDays(today, 10)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v1',
        updatedAt: Timestamp.now(),
      },
      {
        sessionId: 's2',
        userId: 'user1',
        startTime: Timestamp.fromDate(subDays(today, 3)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v2',
        updatedAt: Timestamp.now(),
      },
    ];

    const result = calculateConsistencyScore(sessions);

    // 2 days trained, max streak = 1, longest gap large
    expect(result.score).toBeGreaterThanOrEqual(5);
    expect(result.score).toBeLessThanOrEqual(10);
    expect(result.bullets).toContain('You trained 2 of 28 days');
    expect(result.bullets).toContain('Longest streak: 1 days');
  });

  test('should handle single session', () => {
    const today = startOfDay(new Date());
    const sessions: Session[] = [
      {
        sessionId: 's1',
        userId: 'user1',
        startTime: Timestamp.fromDate(subDays(today, 7)),
        endTime: null,
        aggregate: { totalDurationSec: 3600, totalCalories: 500, eventCount: 2 },
        aggregateVersion: 'v1',
        updatedAt: Timestamp.now(),
      },
    ];

    const result = calculateConsistencyScore(sessions);

    // 1 day trained out of 28
    // coverage = 1/28 = 0.036 → 2.5 points
    // maxStreak = 1 → min(1/7, 1) * 20 = 2.9 points
    // longestGap = 27 → (1 - min(27/14, 1)) * 10 = 0 points
    // Total ≈ 5 points

    expect(result.score).toBeGreaterThanOrEqual(4);
    expect(result.score).toBeLessThanOrEqual(6);
    expect(result.bullets).toContain('You trained 1 of 28 days');
    expect(result.bullets).toContain('Longest streak: 1 days');
  });

  test('should return 0 score for no sessions', () => {
    const sessions: Session[] = [];

    const result = calculateConsistencyScore(sessions);

    expect(result.score).toBe(0);
    expect(result.bullets).toContain('You trained 0 of 28 days');
    expect(result.bullets).toContain('Longest streak: 0 days');
    expect(result.bullets).toContain('Longest break: 28 days');
    expect(result.chart.days).toHaveLength(28);
    expect(result.chart.sessionsPerDay.every(count => count === 0)).toBe(true);
  });
});

