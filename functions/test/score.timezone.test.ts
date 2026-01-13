import { calculateConsistencyScore } from '../src/consistency/score';
import { Session } from '../src/models/session';
import { Timestamp } from 'firebase-admin/firestore';
import { subDays, startOfDay } from 'date-fns';

describe('Consistency Score - Timezone Boundaries', () => {
  test('should handle sessions at UTC midnight boundary', () => {
    const today = startOfDay(new Date());
    const sessions: Session[] = [
      {
        sessionId: 's1',
        userId: 'user1',
        // Just before midnight
        startTime: Timestamp.fromDate(new Date(subDays(today, 5).getTime() + 23 * 3600 * 1000 + 59 * 60 * 1000)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v1',
        updatedAt: Timestamp.now(),
      },
      {
        sessionId: 's2',
        userId: 'user1',
        // Just after midnight (next day)
        startTime: Timestamp.fromDate(new Date(subDays(today, 4).getTime() + 1 * 60 * 1000)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v2',
        updatedAt: Timestamp.now(),
      },
    ];

    const result = calculateConsistencyScore(sessions);

    // Should count as 2 different days
    expect(result.bullets).toContain('You trained 2 of 28 days');
    expect(result.chart.sessionsPerDay.filter(count => count > 0).length).toBe(2);
  });

  test('should group multiple sessions on same UTC day', () => {
    const today = startOfDay(new Date());
    const targetDay = subDays(today, 3);
    
    const sessions: Session[] = [
      {
        sessionId: 's1',
        userId: 'user1',
        // Morning session
        startTime: Timestamp.fromDate(new Date(targetDay.getTime() + 8 * 3600 * 1000)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v1',
        updatedAt: Timestamp.now(),
      },
      {
        sessionId: 's2',
        userId: 'user1',
        // Afternoon session
        startTime: Timestamp.fromDate(new Date(targetDay.getTime() + 14 * 3600 * 1000)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v2',
        updatedAt: Timestamp.now(),
      },
      {
        sessionId: 's3',
        userId: 'user1',
        // Evening session
        startTime: Timestamp.fromDate(new Date(targetDay.getTime() + 20 * 3600 * 1000)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: 'v3',
        updatedAt: Timestamp.now(),
      },
    ];

    const result = calculateConsistencyScore(sessions);

    // Should count as only 1 training day with 3 sessions
    expect(result.bullets).toContain('You trained 1 of 28 days');
    
    // Find the day with 3 sessions
    const sessionsOnTargetDay = result.chart.sessionsPerDay.filter(count => count === 3);
    expect(sessionsOnTargetDay.length).toBe(1);
  });

  test('should handle sessions spanning date line correctly', () => {
    const today = startOfDay(new Date());
    
    const sessions: Session[] = [
      {
        sessionId: 's1',
        userId: 'user1',
        // Session starts late in the day
        startTime: Timestamp.fromDate(new Date(subDays(today, 10).getTime() + 23 * 3600 * 1000)),
        // Even if it ends the next day, startTime determines the day
        endTime: Timestamp.fromDate(new Date(subDays(today, 9).getTime() + 1 * 3600 * 1000)),
        aggregate: { totalDurationSec: 7200, totalCalories: 600, eventCount: 1 },
        aggregateVersion: 'v1',
        updatedAt: Timestamp.now(),
      },
    ];

    const result = calculateConsistencyScore(sessions);

    // Should be attributed to the start day
    expect(result.bullets).toContain('You trained 1 of 28 days');
  });

  test('should correctly count days across month boundaries', () => {
    // Create sessions that span across a month boundary
    const today = startOfDay(new Date('2026-01-12T00:00:00Z'));
    const sessions: Session[] = [];

    // Sessions from Dec 15 to Jan 12 (would be 29 days)
    // But we only look at last 28 days
    for (let i = 0; i < 15; i++) {
      sessions.push({
        sessionId: `s${i}`,
        userId: 'user1',
        startTime: Timestamp.fromDate(subDays(today, i)),
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: `v${i}`,
        updatedAt: Timestamp.now(),
      });
    }

    const result = calculateConsistencyScore(sessions);

    expect(result.bullets).toContain('You trained 15 of 28 days');
    expect(result.chart.days).toHaveLength(28);
  });
});

