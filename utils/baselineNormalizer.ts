/**
 * Baseline normalization helpers
 * Provides utilities to categorise timestamps into time-of-day buckets and
 * produce lightweight baseline data for score normalisation.
 */
import type { NormalizedBaseline, TimeOfDay } from '../types';

const BASELINE_STORAGE_KEY = 'postureBaseline';

const DEFAULT_BASELINE: NormalizedBaseline = {
    globalP10: 75,
    byTimeOfDay: {
        morning: { avgScore: 82, stdDev: 6, sampleSize: 30 },
        afternoon: { avgScore: 78, stdDev: 7, sampleSize: 30 },
        evening: { avgScore: 76, stdDev: 6, sampleSize: 30 },
        night: { avgScore: 74, stdDev: 5, sampleSize: 30 },
    },
    sessionStartBaseline: null,
    lastUpdated: Date.now(),
};

/**
 * Return the time-of-day bucket for a timestamp.
 */
export function getTimeOfDay(timestamp: number = Date.now()): TimeOfDay {
    const date = new Date(timestamp);
    const hour = date.getHours();

    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 18) return 'afternoon';
    if (hour >= 18 && hour < 22) return 'evening';
    return 'night';
}

/**
 * Load the persisted baseline from localStorage. Falls back to sensible defaults
 * when the user has no historic data yet or if JSON parsing fails.
 */
export function loadBaseline(): NormalizedBaseline {
    if (typeof window === 'undefined' || !window.localStorage) {
        return { ...DEFAULT_BASELINE, lastUpdated: Date.now() };
    }

    try {
        const stored = window.localStorage.getItem(BASELINE_STORAGE_KEY);
        if (!stored) {
            return { ...DEFAULT_BASELINE, lastUpdated: Date.now() };
        }

        const parsed = JSON.parse(stored) as NormalizedBaseline;

        // Ensure newer deployments that add fields still have defaults
        return {
            ...DEFAULT_BASELINE,
            ...parsed,
            byTimeOfDay: {
                ...DEFAULT_BASELINE.byTimeOfDay,
                ...parsed.byTimeOfDay,
            },
        };
    } catch (error) {
        console.warn('[baselineNormalizer] Failed to parse stored baseline', error);
        return { ...DEFAULT_BASELINE, lastUpdated: Date.now() };
    }
}

/**
 * Persist the latest baseline back to storage. This is optional and can be used
 * by features that update user-specific baselines over time.
 */
export function saveBaseline(baseline: NormalizedBaseline): void {
    if (typeof window === 'undefined' || !window.localStorage) {
        return;
    }

    try {
        window.localStorage.setItem(
            BASELINE_STORAGE_KEY,
            JSON.stringify({ ...baseline, lastUpdated: Date.now() }),
        );
    } catch (error) {
        console.warn('[baselineNormalizer] Failed to persist baseline', error);
    }
}

/**
 * Convert a raw score into a time-of-day adjusted score. This keeps the user's
 * relative change intact while compensating for natural drops throughout the day.
 */
export function getNormalizedScore(
    score: number,
    timeOfDay: TimeOfDay,
    baseline: NormalizedBaseline,
): number {
    const reference =
        baseline.byTimeOfDay[timeOfDay]?.avgScore ?? baseline.globalP10 ?? score;

    // Offset against the time-of-day reference so an 80 during a “naturally low”
    // period is comparable to the same effort in a fresher period.
    const adjusted = baseline.globalP10 + (score - reference);

    // Keep the value within a meaningful range
    return Math.max(0, Math.min(100, Math.round(adjusted)));
}

