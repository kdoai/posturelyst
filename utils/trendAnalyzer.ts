/**
 * Trend Analyzer
 * P2.3: Utilities for long-term trend analysis
 *
 * Examines groups of sessions to surface long-term trends and patterns.
 */

import { PostureSession, LongTermTrend, DetectedPattern, LongTermInsight, TimeOfDay } from '../types';
import { calculateMean, calculateStdDev } from './statisticsUtils';

/**
 * Analyse long-term trends across a range of sessions.
 */
export function analyzeLongTermTrend(
    sessions: PostureSession[],
    period: 'week' | 'month' | '3months'
): LongTermTrend {
    if (sessions.length === 0) {
        throw new Error('No sessions to analyze');
    }

    // Sort sessions chronologically
    const sortedSessions = [...sessions].sort((a, b) => a.startTime - b.startTime);

    const startDate = sortedSessions[0].startTime;
    const endDate = sortedSessions[sortedSessions.length - 1].endTime || Date.now();

    // Compute aggregate statistics
    const aggregateStats = calculateAggregateStats(sortedSessions);

    // Calculate time-of-day statistics
    const timeOfDayStats = calculateTimeOfDayStats(sortedSessions);

    // Calculate day-of-week statistics
    const dayOfWeekStats = calculateDayOfWeekStats(sortedSessions);

    // Detect patterns
    const patterns = detectPatterns(sortedSessions, timeOfDayStats, dayOfWeekStats);

    // Generate human-friendly insights
    const insights = generateLongTermInsights(
        sortedSessions,
        aggregateStats,
        patterns,
        period
    );

    return {
        period,
        startDate,
        endDate,
        sessions: sortedSessions,
        aggregateStats,
        timeOfDayStats,
        dayOfWeekStats,
        patterns,
        insights,
    };
}

/**
 * Calculate aggregate statistics across all sessions.
 */
function calculateAggregateStats(sessions: PostureSession[]) {
    const scores = sessions.map(s => s.stats.avgScore);
    const normalizedScores = sessions.map(s => s.stats.avgNormalizedScore);
    const totalDuration = sessions.reduce((sum, s) => sum + s.duration, 0);

    // Estimate the overall trend using linear regression
    const { slope, direction } = calculateLinearTrend(sessions);

    // Capture best and worst sessions
    const bestSession = sessions.reduce((best, curr) =>
        curr.stats.avgScore > best.stats.avgScore ? curr : best
    );
    const worstSession = sessions.reduce((worst, curr) =>
        curr.stats.avgScore < worst.stats.avgScore ? curr : worst
    );

    // Improvement rate expressed as % per week
    const improvementRate = calculateImprovementRate(sessions);

    return {
        totalSessions: sessions.length,
        totalDuration,
        avgScoreOverall: calculateMean(scores),
        avgNormalizedScore: calculateMean(normalizedScores),
        trendDirection: direction,
        trendSlope: slope,
        bestSession: bestSession.id,
        worstSession: worstSession.id,
        improvementRate,
    };
}

/**
 * Calculate the trend line using linear regression.
 */
function calculateLinearTrend(sessions: PostureSession[]): {
    slope: number;
    direction: 'up' | 'down' | 'flat';
} {
    if (sessions.length < 2) {
        return { slope: 0, direction: 'flat' };
    }

    const n = sessions.length;
    const xValues = sessions.map((_, i) => i);
    const yValues = sessions.map(s => s.stats.avgScore);

    const xMean = calculateMean(xValues);
    const yMean = calculateMean(yValues);

    let numerator = 0;
    let denominator = 0;

    for (let i = 0; i < n; i++) {
        numerator += (xValues[i] - xMean) * (yValues[i] - yMean);
        denominator += Math.pow(xValues[i] - xMean, 2);
    }

    const slope = denominator !== 0 ? numerator / denominator : 0;

    let direction: 'up' | 'down' | 'flat' = 'flat';
    if (slope > 0.5) direction = 'up';
    else if (slope < -0.5) direction = 'down';

    return { slope, direction };
}

/**
 * Compute the improvement rate expressed as percentage per week.
 */
function calculateImprovementRate(sessions: PostureSession[]): number {
    if (sessions.length < 2) return 0;

    const firstSession = sessions[0];
    const lastSession = sessions[sessions.length - 1];

    const scoreImprovement = lastSession.stats.avgScore - firstSession.stats.avgScore;
    const timeDiffWeeks = (lastSession.startTime - firstSession.startTime) / (1000 * 60 * 60 * 24 * 7);

    if (timeDiffWeeks === 0) return 0;

    const percentChange = (scoreImprovement / firstSession.stats.avgScore) * 100;
    return percentChange / timeDiffWeeks;
}

/**
 * Calculate statistics for each time-of-day bucket.
 */
function calculateTimeOfDayStats(sessions: PostureSession[]) {
    const stats: Record<TimeOfDay, {
        avgScore: number;
        sessionCount: number;
        trend: 'up' | 'down' | 'flat';
    }> = {
        [TimeOfDay.MORNING]: { avgScore: 0, sessionCount: 0, trend: 'flat' },
        [TimeOfDay.AFTERNOON]: { avgScore: 0, sessionCount: 0, trend: 'flat' },
        [TimeOfDay.EVENING]: { avgScore: 0, sessionCount: 0, trend: 'flat' },
        [TimeOfDay.NIGHT]: { avgScore: 0, sessionCount: 0, trend: 'flat' },
    };

    // Group sessions by time of day
    const sessionsByTimeOfDay: Record<TimeOfDay, PostureSession[]> = {
        [TimeOfDay.MORNING]: [],
        [TimeOfDay.AFTERNOON]: [],
        [TimeOfDay.EVENING]: [],
        [TimeOfDay.NIGHT]: [],
    };

    sessions.forEach(session => {
        sessionsByTimeOfDay[session.timeOfDay].push(session);
    });

    // Compute averages for each time of day
    Object.keys(sessionsByTimeOfDay).forEach(timeOfDay => {
        const tod = timeOfDay as TimeOfDay;
        const todSessions = sessionsByTimeOfDay[tod];

        if (todSessions.length > 0) {
            const scores = todSessions.map(s => s.stats.avgScore);
            const { direction } = calculateLinearTrend(todSessions);

            stats[tod] = {
                avgScore: calculateMean(scores),
                sessionCount: todSessions.length,
                trend: direction,
            };
        }
    });

    return stats;
}

/**
 * Calculate statistics per day of week.
 */
function calculateDayOfWeekStats(sessions: PostureSession[]) {
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const stats: Record<string, { avgScore: number; sessionCount: number }> = {};

    // Group sessions by day of week
    const sessionsByDay: Record<string, PostureSession[]> = {};
    dayNames.forEach(day => {
        sessionsByDay[day] = [];
    });

    sessions.forEach(session => {
        const dayName = dayNames[new Date(session.startTime).getDay()];
        sessionsByDay[dayName].push(session);
    });

    // Compute averages for each day
    dayNames.forEach(day => {
        const daySessions = sessionsByDay[day];
        if (daySessions.length > 0) {
            const scores = daySessions.map(s => s.stats.avgScore);
            stats[day] = {
                avgScore: calculateMean(scores),
                sessionCount: daySessions.length,
            };
        } else {
            stats[day] = {
                avgScore: 0,
                sessionCount: 0,
            };
        }
    });

    return stats;
}

/**
 * Detect recurring patterns across sessions.
 */
function detectPatterns(
    sessions: PostureSession[],
    timeOfDayStats: Record<TimeOfDay, any>,
    dayOfWeekStats: Record<string, any>
): DetectedPattern[] {
    const patterns: DetectedPattern[] = [];

    // Time-of-day pattern detection
    const timeOfDayPattern = detectTimeOfDayPattern(sessions, timeOfDayStats);
    if (timeOfDayPattern) patterns.push(timeOfDayPattern);

    // Day-of-week pattern detection
    const dayOfWeekPattern = detectDayOfWeekPattern(sessions, dayOfWeekStats);
    if (dayOfWeekPattern) patterns.push(dayOfWeekPattern);

    // Intra-session fatigue pattern detection
    const fatiguePattern = detectFatiguePattern(sessions);
    if (fatiguePattern) patterns.push(fatiguePattern);

    // Session duration pattern detection
    const durationPattern = detectDurationPattern(sessions);
    if (durationPattern) patterns.push(durationPattern);

    return patterns;
}

/**
 * Detect patterns based on time of day.
 */
function detectTimeOfDayPattern(
    sessions: PostureSession[],
    timeOfDayStats: Record<TimeOfDay, any>
): DetectedPattern | null {
    // Identify the best and worst time-of-day windows
    let bestTimeOfDay: TimeOfDay | null = null;
    let worstTimeOfDay: TimeOfDay | null = null;
    let maxScore = -Infinity;
    let minScore = Infinity;

    Object.entries(timeOfDayStats).forEach(([timeOfDay, stats]) => {
        if (stats.sessionCount > 0) {
            if (stats.avgScore > maxScore) {
                maxScore = stats.avgScore;
                bestTimeOfDay = timeOfDay as TimeOfDay;
            }
            if (stats.avgScore < minScore) {
                minScore = stats.avgScore;
                worstTimeOfDay = timeOfDay as TimeOfDay;
            }
        }
    });

    if (!bestTimeOfDay || !worstTimeOfDay || bestTimeOfDay === worstTimeOfDay) {
        return null;
    }

    const scoreDiff = maxScore - minScore;
    if (scoreDiff < 5) return null; // Ignore insignificant differences

    const timeOfDayLabel: Record<TimeOfDay, string> = {
        [TimeOfDay.MORNING]: 'Morning',
        [TimeOfDay.AFTERNOON]: 'Afternoon',
        [TimeOfDay.EVENING]: 'Evening',
        [TimeOfDay.NIGHT]: 'Night',
    };

    const affectedSessions = sessions
        .filter(s => s.timeOfDay === worstTimeOfDay)
        .map(s => s.id);

    return {
        type: 'time_of_day',
        description: `Scores tend to drop by ${scoreDiff.toFixed(1)} points during ${timeOfDayLabel[worstTimeOfDay]} sessions`,
        confidence: Math.min(0.9, 0.5 + (scoreDiff / 20)),
        evidence: `${timeOfDayLabel[bestTimeOfDay]}: ${maxScore.toFixed(1)} pts, ${timeOfDayLabel[worstTimeOfDay]}: ${minScore.toFixed(1)} pts`,
        affectedSessions,
    };
}

/**
 * Detect patterns linked to specific days of the week.
 */
function detectDayOfWeekPattern(
    sessions: PostureSession[],
    dayOfWeekStats: Record<string, any>
): DetectedPattern | null {
    // Compare weekdays and weekends
    const weekdayScores: number[] = [];
    const weekendScores: number[] = [];

    Object.entries(dayOfWeekStats).forEach(([day, stats]) => {
        if (stats.sessionCount > 0) {
            if (day === 'Saturday' || day === 'Sunday') {
                weekendScores.push(stats.avgScore);
            } else {
                weekdayScores.push(stats.avgScore);
            }
        }
    });

    if (weekdayScores.length === 0 || weekendScores.length === 0) {
        return null;
    }

    const weekdayAvg = calculateMean(weekdayScores);
    const weekendAvg = calculateMean(weekendScores);
    const diff = Math.abs(weekdayAvg - weekendAvg);

    if (diff < 5) return null;

    const worseType = weekdayAvg < weekendAvg ? 'Weekdays' : 'Weekends';
    const betterType = weekdayAvg > weekendAvg ? 'Weekdays' : 'Weekends';

    const affectedSessions = sessions
        .filter(s => {
            const day = new Date(s.startTime).getDay();
            const isWeekend = day === 0 || day === 6;
            return worseType === 'Weekends' ? isWeekend : !isWeekend;
        })
        .map(s => s.id);

    return {
        type: 'day_of_week',
        description: `${worseType} show an average drop of ${diff.toFixed(1)} points`,
        confidence: Math.min(0.85, 0.5 + (diff / 20)),
        evidence: `${betterType}: ${Math.max(weekdayAvg, weekendAvg).toFixed(1)} pts, ${worseType}: ${Math.min(weekdayAvg, weekendAvg).toFixed(1)} pts`,
        affectedSessions,
    };
}

/**
 * Detect fatigue patterns (score decline within a session).
 */
function detectFatiguePattern(sessions: PostureSession[]): DetectedPattern | null {
    const fatigueScores: number[] = [];

    sessions.forEach(session => {
        if (session.dataPoints.length > 10) {
            // Compare the first and second half of the session
            const halfPoint = Math.floor(session.dataPoints.length / 2);
            const firstHalf = session.dataPoints.slice(0, halfPoint);
            const secondHalf = session.dataPoints.slice(halfPoint);

            const firstHalfAvg = calculateMean(firstHalf.map(p => p.score));
            const secondHalfAvg = calculateMean(secondHalf.map(p => p.score));

            const degradation = firstHalfAvg - secondHalfAvg;
            fatigueScores.push(degradation);
        }
    });

    if (fatigueScores.length < 3) return null;

    const avgDegradation = calculateMean(fatigueScores);
    if (avgDegradation < 3) return null; // Ignore if the drop is less than 3 points on average

    const affectedCount = fatigueScores.filter(score => score > 3).length;
    const confidence = affectedCount / fatigueScores.length;

    const affectedSessions = sessions
        .filter((_, idx) => fatigueScores[idx] > 3)
        .map(s => s.id);

    return {
        type: 'fatigue',
        description: `Average score drops by ${avgDegradation.toFixed(1)} points in the second half of sessions (fatigue pattern)`,
        confidence: Math.min(0.9, confidence),
        evidence: `Detected fatigue in ${affectedCount}/${sessions.length} sessions`,
        affectedSessions,
    };
}

/**
 * Detect patterns linked to session length.
 */
function detectDurationPattern(sessions: PostureSession[]): DetectedPattern | null {
    if (sessions.length < 5) return null;

    // Check correlation between session length and average score
    const durations = sessions.map(s => s.duration / 60); // Minutes
    const scores = sessions.map(s => s.stats.avgScore);

    // Compare short sessions (<30 min) and long sessions (>60 min)
    const shortSessions = sessions.filter(s => s.duration < 30 * 60);
    const longSessions = sessions.filter(s => s.duration > 60 * 60);

    if (shortSessions.length < 2 || longSessions.length < 2) {
        return null;
    }

    const shortAvg = calculateMean(shortSessions.map(s => s.stats.avgScore));
    const longAvg = calculateMean(longSessions.map(s => s.stats.avgScore));
    const diff = Math.abs(shortAvg - longAvg);

    if (diff < 5) return null;

    const worseType = shortAvg < longAvg ? 'Short-duration' : 'Long-duration';
    const betterType = shortAvg > longAvg ? 'Short-duration' : 'Long-duration';

    const affectedSessions = (worseType === 'Short-duration' ? shortSessions : longSessions).map(s => s.id);

    return {
        type: 'duration',
        description: `${worseType} sessions (${worseType === 'Short-duration' ? '<30 min' : '>60 min'}) drop by ${diff.toFixed(1)} points`,
        confidence: Math.min(0.8, 0.5 + (diff / 20)),
        evidence: `${betterType} sessions: ${Math.max(shortAvg, longAvg).toFixed(1)} pts, ${worseType} sessions: ${Math.min(shortAvg, longAvg).toFixed(1)} pts`,
        affectedSessions,
    };
}

/**
 * Generate long-term insights summarising the analysed period.
 */
function generateLongTermInsights(
    sessions: PostureSession[],
    aggregateStats: any,
    patterns: DetectedPattern[],
    period: 'week' | 'month' | '3months'
): LongTermInsight {
    const periodLabel = {
        week: '1 week',
        month: '1 month',
        '3months': '3 months',
    };

    // Overall message
    let overallMessage = `You completed ${aggregateStats.totalSessions} sessions over ${periodLabel[period]}.`;

    if (aggregateStats.trendDirection === 'up') {
        overallMessage += ` Posture scores are trending upward (${aggregateStats.improvementRate > 0 ? '+' : ''}${aggregateStats.improvementRate.toFixed(1)}% per week).`;
    } else if (aggregateStats.trendDirection === 'down') {
        overallMessage += ` Posture scores are trending downward (${aggregateStats.improvementRate.toFixed(1)}% per week).`;
    } else {
        overallMessage += ' Posture scores remain stable.';
    }

    // Achievements
    const achievements: string[] = [];
    if (aggregateStats.improvementRate > 2) {
        achievements.push(`Improved by ${aggregateStats.improvementRate.toFixed(1)}% across ${periodLabel[period]}`);
    }
    if (aggregateStats.totalSessions >= 20) {
        achievements.push(`Completed ${aggregateStats.totalSessions} analysis sessions`);
    }
    if (aggregateStats.avgScoreOverall >= 85) {
        achievements.push(`Maintained an average score of ${aggregateStats.avgScoreOverall.toFixed(1)} points`);
    }

    // Concerns
    const concerns: string[] = [];
    if (aggregateStats.improvementRate < -2) {
        concerns.push(`Scores are declining by ${Math.abs(aggregateStats.improvementRate).toFixed(1)}% per week`);
    }
    patterns.forEach(pattern => {
        if (pattern.confidence > 0.7 && pattern.type !== 'duration') {
            concerns.push(pattern.description);
        }
    });

    // Predictions
    const predictions: string[] = [];
    if (aggregateStats.improvementRate > 1) {
        const weeksTo90 = (90 - aggregateStats.avgScoreOverall) / (aggregateStats.improvementRate / 100 * aggregateStats.avgScoreOverall);
        if (weeksTo90 > 0 && weeksTo90 < 12) {
            predictions.push(`At this pace you could reach a score of 90 in ${Math.ceil(weeksTo90)} week(s)`);
        }
    }

    // Action items
    const actionItems: string[] = [];
    patterns.forEach(pattern => {
        if (pattern.type === 'time_of_day' && pattern.confidence > 0.6) {
            actionItems.push(`${pattern.description}. Plan focused posture resets during this time window.`);
        }
        if (pattern.type === 'fatigue' && pattern.confidence > 0.7) {
            actionItems.push('Insert stretch breaks every 30 minutes during long sessions.');
        }
    });

    if (actionItems.length === 0) {
        actionItems.push('Stay consistent with your current positive habits.');
    }

    return {
        overallMessage,
        achievements,
        concerns,
        predictions,
        actionItems,
    };
}
