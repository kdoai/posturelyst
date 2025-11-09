/**
 * Statistical helpers shared across analytics features.
 */
import type { ComparisonMetrics } from '../types';

const EFFECT_SIZE_THRESHOLDS = {
    negligible: 0.2,
    small: 0.5,
    medium: 0.8,
};

export function calculateMean(values: number[]): number {
    if (!values.length) return 0;
    const total = values.reduce((sum, value) => sum + value, 0);
    return total / values.length;
}

export function calculateStdDev(values: number[]): number {
    if (values.length < 2) return 0;
    const mean = calculateMean(values);
    const variance =
        values.reduce((sum, value) => sum + Math.pow(value - mean, 2), 0) /
        (values.length - 1);
    return Math.sqrt(variance);
}

/**
 * Produce effect-size and significance heuristics between two score series.
 */
export function calculateComparisonMetrics(
    previous: number[],
    current: number[],
): ComparisonMetrics {
    const prevMean = calculateMean(previous);
    const currentMean = calculateMean(current);
    const difference = currentMean - prevMean;

    const percentDifference =
        prevMean === 0 ? difference : (difference / Math.abs(prevMean)) * 100;

    const prevStd = calculateStdDev(previous);
    const currentStd = calculateStdDev(current);
    const pooledStd = Math.sqrt((Math.pow(prevStd, 2) + Math.pow(currentStd, 2)) / 2);

    const cohensD = pooledStd > 0 ? difference / pooledStd : 0;
    const effectSize = resolveEffectSize(cohensD);

    const isSignificant = evaluateSignificance(
        difference,
        pooledStd,
        previous.length,
        current.length,
    );

    const interpretation = buildInterpretation({
        percentDifference,
        cohensD,
        effectSize,
        isSignificant,
    });

    return {
        percentDifference,
        cohensD,
        effectSize,
        isSignificant,
        interpretation,
    };
}

function resolveEffectSize(cohensD: number): ComparisonMetrics['effectSize'] {
    const absValue = Math.abs(cohensD);

    if (absValue < EFFECT_SIZE_THRESHOLDS.negligible) return 'negligible';
    if (absValue < EFFECT_SIZE_THRESHOLDS.small) return 'small';
    if (absValue < EFFECT_SIZE_THRESHOLDS.medium) return 'medium';
    return 'large';
}

function evaluateSignificance(
    diff: number,
    pooledStd: number,
    previousCount: number,
    currentCount: number,
): boolean {
    if (pooledStd === 0 || previousCount < 2 || currentCount < 2) {
        return false;
    }

    const standardError =
        pooledStd * Math.sqrt(1 / previousCount + 1 / currentCount);

    if (standardError === 0) {
        return false;
    }

    // Two-tailed z-test approximation (95% confidence)
    const zScore = diff / standardError;
    return Math.abs(zScore) >= 1.96;
}

function buildInterpretation({
    percentDifference,
    cohensD,
    effectSize,
    isSignificant,
}: Pick<ComparisonMetrics, 'percentDifference' | 'cohensD' | 'effectSize' | 'isSignificant'>): string {
    const direction = percentDifference > 0 ? 'Improving' : percentDifference < 0 ? 'Declining' : 'No meaningful change';
    const magnitude = `${effectSize} effect (d=${cohensD.toFixed(2)})`;
    const significance = isSignificant ? 'Statistically significant' : 'Indicative only';

    return `${direction} (${percentDifference.toFixed(1)}%), ${magnitude}, ${significance}`;
}
