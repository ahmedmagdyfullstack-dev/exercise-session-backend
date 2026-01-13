import { Session } from '../models/session';
import { format, startOfDay, eachDayOfInterval, subDays } from 'date-fns';

export interface ConsistencyScore {
  score: number;
  bullets: string[];
  chart: {
    days: string[];
    sessionsPerDay: number[];
  };
}

function groupByDay(sessions: Session[]): Map<string, number> {
  const counts = new Map<string, number>();
  
  for (const s of sessions) {
    if (!s.startTime) continue;
    const day = format(startOfDay(s.startTime.toDate()), 'yyyy-MM-dd');
    counts.set(day, (counts.get(day) || 0) + 1);
  }
  
  return counts;
}

function getLast28Days(): string[] {
  const today = new Date();
  const start = subDays(startOfDay(today), 27);
  return eachDayOfInterval({ start, end: today }).map(d => format(d, 'yyyy-MM-dd'));
}

function maxStreak(days: string[], trained: Map<string, number>): number {
  let max = 0;
  let cur = 0;
  for (const day of days) {
    cur = trained.has(day) ? cur + 1 : 0;
    max = Math.max(max, cur);
  }
  return max;
}

function longestGap(days: string[], trained: Map<string, number>): number {
  let max = 0;
  let cur = 0;
  for (const day of days) {
    cur = trained.has(day) ? 0 : cur + 1;
    max = Math.max(max, cur);
  }
  return max;
}

function thisWeekCount(days: string[], trained: Map<string, number>): number {
  return days.slice(-7).reduce((sum, day) => sum + (trained.get(day) || 0), 0);
}

function makeBullets(daysTrained: number, streak: number, gap: number, weekCount: number): string[] {
  const bullets = [
    `You trained ${daysTrained} of 28 days`,
    `Longest streak: ${streak} days`,
    `Longest break: ${gap} days`,
  ];
  if (weekCount > 0) bullets.push(`This week: ${weekCount} sessions`);
  return bullets;
}

/**
 * Score formula:
 *   coverage * 70 + min(streak/7, 1) * 20 + (1 - min(gap/14, 1)) * 10
 * Clamped 0-100.
 */
export function calculateConsistencyScore(sessions: Session[]): ConsistencyScore {
  const days = getLast28Days();
  const trained = groupByDay(sessions);
  
  const daysTrained = trained.size;
  const streak = maxStreak(days, trained);
  const gap = longestGap(days, trained);
  const weekCount = thisWeekCount(days, trained);
  
  const coverage = daysTrained / 28;
  const streakBonus = Math.min(streak / 7, 1) * 20;
  const gapPenalty = (1 - Math.min(gap / 14, 1)) * 10;
  
  let score = Math.round(coverage * 70 + streakBonus + gapPenalty);
  score = Math.max(0, Math.min(100, score));
  
  return {
    score,
    bullets: makeBullets(daysTrained, streak, gap, weekCount),
    chart: {
      days,
      sessionsPerDay: days.map(d => trained.get(d) || 0),
    },
  };
}
