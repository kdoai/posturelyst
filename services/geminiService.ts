/**
 * Backend-powered AI Advice Service
 * Uses the backend API for secure, multi-agent posture analysis
 */
import type { Advice, PostureStatus } from '../types';
import { sendDegradationEvent, getAlert, type DegradationEventPayload } from './apiService';
import { getCurrentUser } from './authService';
import type { DegradationEvent, ScoreDataPoint } from '../utils/degradationDetector';

/**
 * Get AI-powered posture advice from backend
 * Now uses period data for trend analysis
 */
export async function getAIAdvice(event: DegradationEvent): Promise<Advice | null> {
    const trend = calculateTrend(event.dataPoints);
    const statusBreakdown = calculateStatusBreakdown(event.dataPoints);
    const mostFrequentStatus = getMostFrequentStatus(event.dataPoints);
    const recentStatus = (event.dataPoints.at(-1)?.status ?? 'NOT_DETECTED') as PostureStatus | 'NOT_DETECTED';
    const sittingMinutes = event.sittingMinutes ?? 0;
    const previousSittingMinutes = Math.max(0, sittingMinutes - event.config.durationMinutes);
    try {
        console.log("🤖 Requesting AI advice for degradation event...", {
            config: event.config,
            avgScore: event.avgScore,
            dataPointsCount: event.dataPoints.length
        });

        // Get authenticated user
        const user = getCurrentUser();
        if (!user) {
            console.warn("User not authenticated, cannot get AI advice");
            return getFallbackAdvice(event, trend);
        }

        // Get current and previous metrics for comparison
        const recentPoints = event.dataPoints.slice(-10);
        const earlierPoints = event.dataPoints.slice(0, 10);

        const currentMetrics = averageMetrics(recentPoints);
        const previousMetrics = averageMetrics(earlierPoints);

        // Build degradation event payload with period data
        const payload: DegradationEventPayload = {
            event_id: crypto.randomUUID(),
            ts: event.triggeredAt,
            user_id: user.uid,
            score: {
                now: event.avgScore,
                drop5min: Math.abs(event.avgScore - event.minScore),
                baselineP10: event.minScore,
            },
            metrics_now: {
                neckAngle: currentMetrics.neckAngle,
                shoulderDiff: currentMetrics.shoulderTilt,
                sittingMins: sittingMinutes,
            },
            metrics_prev: {
                neckAngle: previousMetrics.neckAngle,
                shoulderDiff: previousMetrics.shoulderTilt,
                sittingMins: previousSittingMinutes,
            },
            // Add period data for trend analysis
            period_data: {
                durationMinutes: event.config.durationMinutes,
                threshold: event.config.threshold,
                avgScore: event.avgScore,
                minScore: event.minScore,
                dataPointsCount: event.dataPoints.length,
                trend: trend,
                scoreDistribution: calculateScoreDistribution(event.dataPoints)
            },
            context: {
                timeOfDay: getTimeOfDay(),
                meeting: false,
                device: 'laptop' as const,
                lighting: 'ok' as const,
                statusBreakdown,
                mostFrequentStatus,
                recentStatus,
            },
            prefs: {
                quietHours: '22:00-08:00',
                channelPref: ['notification', 'audio'],
                locale: 'en',
            },
        };

        // Send degradation event (backend processes SYNCHRONOUSLY)
        // POST will take 10-20 seconds as it runs the full AI workflow before responding
        console.log("📤 Sending degradation event to backend (processing may take 10-20 seconds)...");
        const response = await sendDegradationEvent(payload);
        if (!response.accepted) {
            console.warn("Degradation event not accepted by backend");
            return getFallbackAdvice(event, trend);
        }
        console.log(`✅ Backend completed processing, job_id: ${response.job_id}`);

        // Poll for alert result (should be ready immediately since backend is synchronous)
        const alert = await pollForAlert(response.job_id, 120000); // allow worker+Gemini pipeline (up to 45s)
        if (!alert) {
            console.warn("⚠️ Alert not found - this shouldn't happen with synchronous processing");
            return getFallbackAdvice(event, trend);
        }

        // Convert alert to Advice format
        const advice: Advice = {
            text: alert.message,
            stretchSuggestion: alert.plan?.[0]?.title || 'Take a short break',
            voiceUrl: alert.voice?.url,
            trend: trend,
        };
        console.log("✅ AI advice received:", advice);
        if (advice.voiceUrl) {
            console.log("🔊 Voice URL included:", advice.voiceUrl.substring(0, 50) + "...");
        }
        return advice;

    } catch (error) {
        console.error("❌ Error fetching AI advice from backend:", error);
        return getFallbackAdvice(event, trend);
    }
}

/**
 * Poll for alert until it's ready or timeout
 */
async function pollForAlert(jobId: string, timeoutMs: number): Promise<any | null> {
    const startTime = Date.now();
    // Worker service + Gemini pipeline can take several seconds; don't fall back too early.
    const pollInterval = 750;
    let attemptCount = 0;
    const maxAttempts = Math.ceil(timeoutMs / pollInterval);

    console.log(`⏳ Polling for alert ${jobId} (max ${maxAttempts} attempts over ${timeoutMs}ms)`);

    while (Date.now() - startTime < timeoutMs) {
        attemptCount++;

        try {
            const alert = await getAlert(jobId);
            const elapsed = Date.now() - startTime;

            console.log(`  Poll attempt ${attemptCount}/${maxAttempts} (${elapsed}ms): status=${alert.status}`);

            // Success cases
            if (alert.status === 'ready' || alert.status === 'fallback') {
                console.log(`✅ Alert ready after ${attemptCount} attempts (${elapsed}ms)`);
                return alert;
            }

            // Error case
            if (alert.status === 'error') {
                console.error("❌ Alert processing failed", alert);
                return null;
            }

            // Still processing (pending/processing) - continue polling
            console.log(`  ⏳ Alert still processing (status: ${alert.status}), waiting ${pollInterval}ms...`);

        } catch (error) {
            console.error(`❌ Error polling alert (attempt ${attemptCount}):`, error);
            // Don't return null on error, continue polling in case it's a transient error
        }

        // Wait before next poll
        await new Promise(resolve => setTimeout(resolve, pollInterval));
    }

    console.warn(`⚠️ Alert ${jobId} not ready after ${attemptCount} attempts (${timeoutMs}ms timeout)`);
    return null;
}

/**
 * Calculate trend from data points
 */
function calculateTrend(dataPoints: ScoreDataPoint[]): 'deteriorating' | 'stable' | 'improving' {
    if (dataPoints.length < 2) return 'stable';

    const mid = Math.floor(dataPoints.length / 2);
    const firstHalf = dataPoints.slice(0, mid);
    const secondHalf = dataPoints.slice(mid);

    const firstAvg = firstHalf.reduce((sum, p) => sum + p.score, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, p) => sum + p.score, 0) / secondHalf.length;

    const diff = secondAvg - firstAvg;

    if (diff < -5) return 'deteriorating';
    if (diff > 5) return 'improving';
    return 'stable';
}

/**
 * Average metrics from data points
 */
function averageMetrics(dataPoints: ScoreDataPoint[]): { neckAngle: number; shoulderTilt: number } {
    if (dataPoints.length === 0) {
        return { neckAngle: 0, shoulderTilt: 0 };
    }

    const sum = dataPoints.reduce((acc, p) => {
        return {
            neckAngle: acc.neckAngle + (p.metrics.neckAngle || 0),
            shoulderTilt: acc.shoulderTilt + (p.metrics.shoulderTilt || 0),
        };
    }, { neckAngle: 0, shoulderTilt: 0 });

    return {
        neckAngle: sum.neckAngle / dataPoints.length,
        shoulderTilt: sum.shoulderTilt / dataPoints.length,
    };
}

/**
 * Calculate score distribution for period data
 */
function calculateScoreDistribution(dataPoints: ScoreDataPoint[]): { min: number; max: number; median: number } {
    const scores = dataPoints.map(p => p.score).sort((a, b) => a - b);
    return {
        min: scores[0] || 0,
        max: scores[scores.length - 1] || 0,
        median: scores[Math.floor(scores.length / 2)] || 0,
    };
}

/**
 * Calculate status breakdown from data points
 */
function calculateStatusBreakdown(dataPoints: ScoreDataPoint[]): Record<string, number> {
    const breakdown: Record<string, number> = {};

    dataPoints.forEach(p => {
        const status = p.status || 'NOT_DETECTED';
        breakdown[status] = (breakdown[status] || 0) + 1;
    });

    return breakdown;
}

/**
 * Get most frequent status from data points
 */
function getMostFrequentStatus(dataPoints: ScoreDataPoint[]): string {
    const breakdown = calculateStatusBreakdown(dataPoints);
    let maxCount = 0;
    let mostFrequent = 'GOOD';

    Object.entries(breakdown).forEach(([status, count]) => {
        if (count > maxCount) {
            maxCount = count;
            mostFrequent = status;
        }
    });

    return mostFrequent;
}

/**
 * Get current time of day
 */
function getTimeOfDay(): 'morning' | 'afternoon' | 'evening' | 'night' {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 22) return 'evening';
    return 'night';
}

interface StatusGuidance {
    label: string;
    coaching: string;
    stretch: string;
}

const STATUS_LABELS: Record<PostureStatus | 'NOT_DETECTED', string> = {
    GOOD: 'neutral posture',
    FORWARD_HEAD: 'forward head',
    LOOKING_DOWN: 'looking down',
    UNEVEN_SHOULDERS: 'uneven shoulders',
    HEAD_TILT_LEFT: 'left head tilt',
    HEAD_TILT_RIGHT: 'right head tilt',
    LOOKING_LEFT: 'looking left',
    LOOKING_RIGHT: 'looking right',
    NOT_DETECTED: 'undetected posture',
};

const DEFAULT_GUIDANCE: StatusGuidance = {
    label: 'your posture',
    coaching: 'Reset your alignment by stacking ears over shoulders and lengthening through the spine.',
    stretch: 'Shoulder Rolls',
};

const STATUS_GUIDANCE: Record<PostureStatus | 'NOT_DETECTED', StatusGuidance> = {
    GOOD: {
        label: 'neutral posture',
        coaching: 'Hold this relaxed alignment—lightly engage your core, drop the ribs, and breathe wide into the sides of the rib cage.',
        stretch: 'Open Chest Stretch',
    },
    FORWARD_HEAD: {
        label: 'forward head posture',
        coaching: 'Draw your chin straight back and imagine lengthening up through the crown to stack your ears over your shoulders.',
        stretch: 'Chin Tucks',
    },
    LOOKING_DOWN: {
        label: 'looking down',
        coaching: 'Lift your screen toward eye level and soften your shoulders so your gaze can stay horizontal.',
        stretch: 'Upper Back Stretch',
    },
    UNEVEN_SHOULDERS: {
        label: 'uneven shoulders',
        coaching: 'Roll both shoulders up, back, and down, then pin the lower shoulder gently toward your back pocket.',
        stretch: 'Shoulder Rolls',
    },
    HEAD_TILT_LEFT: {
        label: 'head tilting left',
        coaching: 'Let the left ear float away from the shoulder and lengthen the left side of the neck before returning to neutral.',
        stretch: 'Neck Side Stretch',
    },
    HEAD_TILT_RIGHT: {
        label: 'head tilting right',
        coaching: 'Ease the right shoulder down, then guide the right ear back to center to unload the side of the neck.',
        stretch: 'Neck Side Stretch',
    },
    LOOKING_LEFT: {
        label: 'looking left',
        coaching: 'Square your chest with the screen and let your gaze settle straight ahead without twisting the neck.',
        stretch: 'Gentle Neck Rotations',
    },
    LOOKING_RIGHT: {
        label: 'looking right',
        coaching: 'Bring your ribs and hips back to the screen so the neck can relax facing forward.',
        stretch: 'Gentle Neck Rotations',
    },
    NOT_DETECTED: {
        label: 'undetected posture',
        coaching: 'Make sure your shoulders and head are inside the frame with even lighting so posture tracking stays reliable.',
        stretch: 'Shoulder Rolls',
    },
};

function formatStatusLabel(status: PostureStatus | 'NOT_DETECTED'): string {
    return STATUS_LABELS[status] || status.toLowerCase().replace(/_/g, ' ');
}

function getStatusGuidance(status: PostureStatus | 'NOT_DETECTED'): StatusGuidance {
    return STATUS_GUIDANCE[status] || DEFAULT_GUIDANCE;
}

function analyzeStatusShift(dataPoints: ScoreDataPoint[]): {
    current: PostureStatus | 'NOT_DETECTED';
    previous: PostureStatus | 'NOT_DETECTED' | null;
    dominancePercent: number;
    transitionDescription: string | null;
} {
    if (dataPoints.length === 0) {
        return {
            current: 'NOT_DETECTED',
            previous: null,
            dominancePercent: 0,
            transitionDescription: null,
        };
    }

    const meaningfulStatuses = dataPoints
        .map(point => point.status as PostureStatus | 'NOT_DETECTED')
        .filter(status => status !== 'NOT_DETECTED');

    const current = (meaningfulStatuses[meaningfulStatuses.length - 1] ??
        dataPoints[dataPoints.length - 1].status ??
        'NOT_DETECTED') as PostureStatus | 'NOT_DETECTED';

    let previous: PostureStatus | 'NOT_DETECTED' | null = null;
    for (let i = meaningfulStatuses.length - 2; i >= 0; i -= 1) {
        if (meaningfulStatuses[i] !== current) {
            previous = meaningfulStatuses[i];
            break;
        }
    }

    const breakdown = calculateStatusBreakdown(dataPoints);
    const meaningfulTotal = Object.entries(breakdown).reduce((sum, [status, count]) => {
        if (status === 'NOT_DETECTED') return sum;
        return sum + count;
    }, 0);
    const dominanceCount = breakdown[current] ?? 0;
    const dominancePercent = meaningfulTotal > 0
        ? Math.round((dominanceCount / meaningfulTotal) * 100)
        : 0;

    let transitionDescription: string | null = null;
    if (previous && previous !== current) {
        transitionDescription = `Shifted from ${formatStatusLabel(previous)} to ${formatStatusLabel(current)}`;
    } else if (current !== 'NOT_DETECTED') {
        transitionDescription = `Posture readings stayed ${formatStatusLabel(current)}`;
    }

    return {
        current,
        previous,
        dominancePercent,
        transitionDescription,
    };
}

function describeScoreWindow(event: DegradationEvent): string {
    const threshold = event.config?.threshold ?? 85;
    const windowMinutes = event.config?.durationMinutes ?? 3;
    const avgScore = Math.round(event.avgScore);
    const minScore = Math.round(event.minScore);
    const belowMinutes = Math.max(0, event.scoreBelowThreshold ?? 0);
    const drop = threshold - avgScore;

    let severity: string;
    if (drop <= 0) {
        severity = 'holding steady near your target';
    } else if (drop < 5) {
        severity = 'a slight drop below target';
    } else if (drop < 10) {
        severity = 'a moderate drop below target';
    } else {
        severity = 'a sharp drop below target';
    }

    const belowText = belowMinutes > 0 ? `for roughly ${belowMinutes.toFixed(1)} min` : 'briefly';

    return `Over the last ${windowMinutes}-min window your score averaged ${avgScore} (low ${minScore}) versus the ${threshold} alert level—${severity} sustained ${belowText}.`;
}

/**
 * Fallback advice when backend is unavailable
 */
function getFallbackAdvice(event?: DegradationEvent, trend?: Advice['trend']): Advice {
    if (!event || event.dataPoints.length === 0) {
        return {
            text: "Time for a quick break! Stand up, stretch your arms, and look away from the screen for a moment.",
            stretchSuggestion: "Shoulder Rolls",
            trend,
        };
    }

    const statusInsights = analyzeStatusShift(event.dataPoints);
    const guidance = getStatusGuidance(statusInsights.current);
    const statusDetails: string[] = [];

    if (statusInsights.transitionDescription) {
        statusDetails.push(`${statusInsights.transitionDescription.toLowerCase()} during this window.`);
    }
    if (statusInsights.dominancePercent > 0) {
        statusDetails.push(`${statusInsights.dominancePercent}% of the samples showed ${guidance.label}.`);
    }

    const messageParts = [
        describeScoreWindow(event),
        statusDetails.join(' '),
        guidance.coaching,
    ].filter(Boolean);

    return {
        text: messageParts.join(' ').replace(/\s+/g, ' ').trim(),
        stretchSuggestion: guidance.stretch,
        trend: trend ?? calculateTrend(event.dataPoints),
    };
}
