import { calculateConsistencyScore } from '../src/consistency/score';
import { Session } from '../src/models/session';
import { Timestamp } from 'firebase-admin/firestore';
import { subDays, startOfDay } from 'date-fns';

describe('Consistency Score - Dense Data', () => {
  test('should calculate perfect score for 28 consecutive days', () => {
    const today = startOfDay(new Date());
    const sessions: Session[] = [];

    // Create a session for each of the last 28 days
    for (let i = 0; i < 28; i++) {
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

    // 28 days trained
    // coverage = 28/28 = 1.0 → 70 points
    // maxStreak = 28 → min(28/7, 1) * 20 = 20 points
    // longestGap = 0 → (1 - 0) * 10 = 10 points
    // Total = 100 points

    expect(result.score).toBe(100);
    expect(result.bullets).toContain('You trained 28 of 28 days');
    expect(result.bullets).toContain('Longest streak: 28 days');
    expect(result.bullets).toContain('Longest break: 0 days');
    expect(result.chart.days).toHaveLength(28);
    expect(result.chart.sessionsPerDay.every(count => count === 1)).toBe(true);
  });

  test('should handle multiple sessions per day', () => {
    const today = startOfDay(new Date());
    const sessions: Session[] = [];

    // Create 2 sessions per day for the last 14 days
    for (let i = 0; i < 14; i++) {
      const date = subDays(today, i);
      sessions.push({
        sessionId: `s${i}-morning`,
        userId: 'user1',
        startTime: Timestamp.fromDate(new Date(date.getTime() + 8 * 3600 * 1000)), // 8 AM
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: `v${i}-1`,
        updatedAt: Timestamp.now(),
      });
      sessions.push({
        sessionId: `s${i}-evening`,
        userId: 'user1',
        startTime: Timestamp.fromDate(new Date(date.getTime() + 18 * 3600 * 1000)), // 6 PM
        endTime: null,
        aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
        aggregateVersion: `v${i}-2`,
        updatedAt: Timestamp.now(),
      });
    }

    const result = calculateConsistencyScore(sessions);

    // 14 unique days trained
    // coverage = 14/28 = 0.5 → 35 points
    // maxStreak = 14 → min(14/7, 1) * 20 = 20 points (capped at 1)
    // longestGap = 14 → (1 - min(14/14, 1)) * 10 = 0 points
    // Total = 55 points

    expect(result.score).toBe(55);
    expect(result.bullets).toContain('You trained 14 of 28 days');
    expect(result.bullets).toContain('Longest streak: 14 days');
    
    // Total sessions should be 28 (2 per day × 14 days)
    const totalSessions = result.chart.sessionsPerDay.reduce((a, b) => a + b, 0);
    expect(totalSessions).toBe(28);
  });

  test('should calculate score for alternating day pattern', () => {
    const today = startOfDay(new Date());
    const sessions: Session[] = [];

    // Train every other day (14 days total)
    for (let i = 0; i < 28; i += 2) {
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

    // 14 days trained
    // coverage = 14/28 = 0.5 → 35 points
    // maxStreak = 1 (since alternating) → min(1/7, 1) * 20 = 2.9 points
    // longestGap = 1 (one day gaps) → (1 - min(1/14, 1)) * 10 = 9.3 points
    // Total ≈ 47 points

    expect(result.score).toBeGreaterThanOrEqual(46);
    expect(result.score).toBeLessThanOrEqual(48);
    expect(result.bullets).toContain('You trained 14 of 28 days');
    expect(result.bullets).toContain('Longest streak: 1 days');
    expect(result.bullets).toContain('Longest break: 1 days');
  });

  test('should calculate score for 5-day work week pattern', () => {
    const today = startOfDay(new Date());
    const sessions: Session[] = [];

    // Train 5 days, rest 2 days, repeat (simulate work week)
    // This will create roughly 20 training days
    for (let week = 0; week < 4; week++) {
      for (let day = 0; day < 5; day++) {
        const daysAgo = week * 7 + day;
        if (daysAgo < 28) {
          sessions.push({
            sessionId: `s${week}-${day}`,
            userId: 'user1',
            startTime: Timestamp.fromDate(subDays(today, daysAgo)),
            endTime: null,
            aggregate: { totalDurationSec: 1800, totalCalories: 300, eventCount: 1 },
            aggregateVersion: `v${week}-${day}`,
            updatedAt: Timestamp.now(),
          });
        }
      }
    }

    const result = calculateConsistencyScore(sessions);

    // Should have 20 days trained
    // coverage = 20/28 = 0.714 → 50 points
    // maxStreak = 5 → min(5/7, 1) * 20 = 14.3 points
    // longestGap = 2 → (1 - min(2/14, 1)) * 10 = 8.6 points
    // Total ≈ 73 points

    expect(result.score).toBeGreaterThanOrEqual(71);
    expect(result.score).toBeLessThanOrEqual(75);
    expect(result.bullets).toContain('You trained 20 of 28 days');
  });
});

