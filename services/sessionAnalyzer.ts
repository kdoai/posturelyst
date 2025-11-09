/**
 * Session Analyzer
 * P1.3: Session analysis implementation
 *
 * Uses backend Gemini API for secure AI-powered session analysis
 */

import { PostureSession, SessionInsight, TimeOfDay } from '../types';
import { calculateComparisonMetrics } from '../utils/statisticsUtils';
import { analyzeSession as analyzeSessionAPI, getSessionInsight, type SessionAnalysisPayload } from './apiService';
import { getCurrentUser } from './authService';

/**
 * Build the prompt used for AI-powered session analysis.
 */
export function generateSessionAnalysisPrompt(
    session: PostureSession,
    previousSession?: PostureSession
): string {
    const timeOfDayLabel = {
        [TimeOfDay.MORNING]: 'Morning',
        [TimeOfDay.AFTERNOON]: 'Afternoon',
        [TimeOfDay.EVENING]: 'Evening',
        [TimeOfDay.NIGHT]: 'Night',
    };

    const durationMinutes = Math.floor(session.duration / 60);

    // Comparison with the previous session, if provided
    let comparisonText = '';
    if (previousSession) {
        const currentScores = session.dataPoints.map(p => p.score);
        const previousScores = previousSession.dataPoints.map(p => p.score);
        const metrics = calculateComparisonMetrics(previousScores, currentScores);

        comparisonText = `
### Comparison with previous session:
- Previous average score: ${previousSession.stats.avgScore.toFixed(1)}
- Current average score: ${session.stats.avgScore.toFixed(1)}
- Percent change: ${metrics.percentDifference > 0 ? '+' : ''}${metrics.percentDifference.toFixed(1)}%
- Cohen's d effect size: ${metrics.cohensD.toFixed(2)} (${metrics.effectSize})
- Statistical significance: ${metrics.isSignificant ? 'Significant' : 'Not significant'}
- Interpretation: ${metrics.interpretation}`;
    }

    const prompt = `You are an expert posture analyst. Review the user's latest session and summarise the key insights.

### Session data:
- Start: ${new Date(session.startTime).toLocaleString('en-US')}
${session.endTime ? `- End: ${new Date(session.endTime).toLocaleString('en-US')}` : ''}
- Total duration: ${durationMinutes} minutes
- Time of day: ${timeOfDayLabel[session.timeOfDay]}
- Data points collected: ${session.stats.dataPointsCount}

### Statistics:
- Average score (raw): ${session.stats.avgScore.toFixed(1)}
- Average score (time-of-day normalised): ${session.stats.avgNormalizedScore.toFixed(1)}
- Minimum score: ${session.stats.minScore.toFixed(1)}
- Maximum score: ${session.stats.maxScore.toFixed(1)}
- Standard deviation: ${session.stats.scoreStdDev.toFixed(1)}
- Degradation alerts: ${session.stats.degradationEvents}

### Baseline comparison:
- Score at session start: ${session.baseline.sessionStartScore.toFixed(1)}
- Time-of-day baseline: ${session.baseline.timeOfDayBaseline.toFixed(1)}
- Drift versus session start: ${session.stats.driftFromSessionStart > 0 ? '+' : ''}${session.stats.driftFromSessionStart.toFixed(1)}
- Drift versus time-of-day baseline: ${session.stats.driftFromTimeOfDayBaseline > 0 ? '+' : ''}${session.stats.driftFromTimeOfDayBaseline.toFixed(1)}
${comparisonText}

### Output format (JSON):
{
  "summary": "Overall evaluation in 1-2 sentences",

  "confidence": 0.85,
  "confidenceReason": "N=${session.stats.dataPointsCount} data points, accounting for the ${timeOfDayLabel[session.timeOfDay]} time window",

  "evidenceList": [
    {
      "metric": "...",
      "delta": 5.2,
      "unit": "...",
      "comparison": "...",
      "note": "..."
    }
  ],

  "keyFindings": ["Key finding 1", "Key finding 2"],
  "recommendations": ["Actionable recommendation 1", "Actionable recommendation 2"],
  "trend": "improving" | "stable" | "deteriorating",

  "safetyNotes": []
}

### Guidance for your analysis:
1. Account for the ${timeOfDayLabel[session.timeOfDay]} context when interpreting performance.
2. Prioritise the time-of-day normalised score to adjust for natural daily variation.
3. Evaluate drift from both the session start and the time-of-day baseline.
4. If a comparison session is provided, highlight improvement or regression trends.
5. Note whether changes are statistically significant.
6. Provide specific, actionable recommendations.
7. Always return a structured evidenceList.

Return the analysis exclusively in JSON format.`;

    return prompt;
}

/**
 * Analyze session using backend Gemini API
 */
export async function analyzeSession(
    session: PostureSession,
    previousSession?: PostureSession
): Promise<SessionInsight | null> {
    try {
        console.log('🤖 [SessionAnalyzer] Requesting AI analysis from backend...', {
            sessionId: session.id,
            duration: session.duration,
            avgScore: session.stats.avgScore,
            hasPreviousSession: !!previousSession
        });

        // Get authenticated user
        const user = getCurrentUser();
        if (!user) {
            console.warn('[SessionAnalyzer] User not authenticated, using fallback analysis');
            return getFallbackInsight(session, previousSession);
        }

        // Convert TimeOfDay enum to API format
        const timeOfDayMap = {
            [TimeOfDay.MORNING]: 'morning' as const,
            [TimeOfDay.AFTERNOON]: 'afternoon' as const,
            [TimeOfDay.EVENING]: 'evening' as const,
            [TimeOfDay.NIGHT]: 'night' as const,
        };

        // Build analysis payload
        const payload: SessionAnalysisPayload = {
            session_id: session.id,
            user_id: user.uid,
            start_time: session.startTime,
            end_time: session.endTime || Date.now(),
            duration_seconds: session.duration,
            time_of_day: timeOfDayMap[session.timeOfDay],
            stats: {
                avg_score: session.stats.avgScore,
                avg_normalized_score: session.stats.avgNormalizedScore,
                min_score: session.stats.minScore,
                max_score: session.stats.maxScore,
                score_std_dev: session.stats.scoreStdDev,
                data_points_count: session.stats.dataPointsCount,
                avg_neck_angle: session.stats.avgNeckAngle,
                avg_shoulder_tilt: session.stats.avgShoulderTilt,
                drift_from_session_start: session.stats.driftFromSessionStart,
                drift_from_time_of_day_baseline: session.stats.driftFromTimeOfDayBaseline,
                status_breakdown: session.stats.statusBreakdown,
                most_frequent_status: session.stats.mostFrequentStatus,
            },
            baseline: {
                session_start_score: session.baseline.sessionStartScore,
                time_of_day_baseline: session.baseline.timeOfDayBaseline,
            },
        };

        // Add previous session comparison if available
        if (previousSession) {
            payload.previous_session = {
                session_id: previousSession.id,
                avg_score: previousSession.stats.avgScore,
                time_of_day: timeOfDayMap[previousSession.timeOfDay],
                duration_seconds: previousSession.duration,
            };
        }

        // Request analysis from backend (may take 5-10 seconds)
        console.log('📤 [SessionAnalyzer] Sending analysis request to backend...');
        const response = await analyzeSessionAPI(payload);
        console.log(`✅ [SessionAnalyzer] Analysis request accepted, analysis_id: ${response.analysis_id}`);

        // Poll for analysis result
        const insight = await pollForInsight(response.analysis_id, 15000); // 15 second timeout
        if (!insight) {
            console.warn('⚠️ [SessionAnalyzer] Analysis timeout, using fallback');
            return getFallbackInsight(session, previousSession);
        }

        // Convert API response to SessionInsight format
        const sessionInsight: SessionInsight = {
            summary: insight.summary,
            confidence: insight.confidence,
            confidenceReason: insight.confidence_reason,
            evidenceList: insight.evidence_list,
            keyFindings: insight.key_findings,
            recommendations: insight.recommendations,
            trend: insight.trend,
        };

        // Add comparison if available
        if (insight.comparison && previousSession) {
            const currentScores = session.dataPoints.map(p => p.score);
            const previousScores = previousSession.dataPoints.map(p => p.score);
            const metrics = calculateComparisonMetrics(previousScores, currentScores);

            sessionInsight.comparison = {
                comparedTo: insight.comparison.compared_to,
                comparedSessionId: insight.comparison.compared_session_id,
                metrics: metrics,
                message: insight.comparison.message,
            };
        }

        console.log('✅ [SessionAnalyzer] AI analysis complete:', sessionInsight);
        return sessionInsight;

    } catch (error) {
        console.error('❌ [SessionAnalyzer] Failed to analyze session:', error);
        return getFallbackInsight(session, previousSession);
    }
}

/**
 * Poll for analysis result until ready or timeout
 */
async function pollForInsight(analysisId: string, timeoutMs: number): Promise<any | null> {
    const startTime = Date.now();
    const pollInterval = 1000; // Poll every 1 second
    let attemptCount = 0;
    const maxAttempts = Math.ceil(timeoutMs / pollInterval);

    console.log(`⏳ [SessionAnalyzer] Polling for insight ${analysisId} (max ${maxAttempts} attempts over ${timeoutMs}ms)`);

    while (Date.now() - startTime < timeoutMs) {
        attemptCount++;

        try {
            const insight = await getSessionInsight(analysisId);
            const elapsed = Date.now() - startTime;

            console.log(`  Poll attempt ${attemptCount}/${maxAttempts} (${elapsed}ms): status=${insight.status}`);

            // Success case
            if (insight.status === 'ready') {
                console.log(`✅ Insight ready after ${attemptCount} attempts (${elapsed}ms)`);
                return insight;
            }

            // Error case
            if (insight.status === 'error') {
                console.error('❌ Analysis failed', insight);
                return null;
            }

            // Still processing - continue polling
            console.log(`  ⏳ Analysis still processing, waiting ${pollInterval}ms...`);

        } catch (error) {
            console.error(`❌ Error polling insight (attempt ${attemptCount}):`, error);
            // Continue polling in case it's a transient error
        }

        // Wait before next poll
        await new Promise(resolve => setTimeout(resolve, pollInterval));
    }

    console.warn(`⚠️ Insight ${analysisId} not ready after ${attemptCount} attempts (${timeoutMs}ms timeout)`);
    return null;
}

/**
 * Fallback insight when backend is unavailable
 */
function getFallbackInsight(
    session: PostureSession,
    previousSession?: PostureSession
): SessionInsight {
    const basicInsight: SessionInsight = {
        summary: `Session completed: ${Math.floor(session.duration / 60)} minutes with an average score of ${session.stats.avgScore.toFixed(1)}.`,
        confidence: 0.6,
        confidenceReason: `Based on N=${session.stats.dataPointsCount} data points (offline analysis)`,
        evidenceList: [
            {
                metric: 'Average Score',
                delta: session.stats.avgScore - session.baseline.sessionStartScore,
                unit: 'points',
                comparison: 'vs session start',
                note: `${session.stats.driftFromSessionStart > 0 ? '+' : ''}${session.stats.driftFromSessionStart.toFixed(1)} points change from session start`,
            },
        ],
        keyFindings: [
            `Average score: ${session.stats.avgScore.toFixed(1)}`,
            `Best score: ${session.stats.maxScore.toFixed(1)}`,
            `Lowest score: ${session.stats.minScore.toFixed(1)}`,
        ],
        recommendations: [
            'Continue regular posture checks for improvement',
            'Take short stretch breaks every 30 minutes during long sessions',
        ],
        trend: session.stats.driftFromSessionStart > 0 ? 'improving' :
               session.stats.driftFromSessionStart < -5 ? 'deteriorating' : 'stable',
    };

    // Add comparison if previous session exists
    if (previousSession) {
        const currentScores = session.dataPoints.map(p => p.score);
        const previousScores = previousSession.dataPoints.map(p => p.score);
        const metrics = calculateComparisonMetrics(previousScores, currentScores);

        basicInsight.comparison = {
            comparedTo: 'Previous Session',
            comparedSessionId: previousSession.id,
            metrics: metrics,
            message: `${metrics.percentDifference > 0 ? '+' : ''}${metrics.percentDifference.toFixed(1)}% change vs previous session`,
        };
    }

    return basicInsight;
}

/**
 * Helper for wiring AI analysis results back into the SessionManager.
 */
export async function analyzeAndUpdateSession(
    session: PostureSession,
    previousSession?: PostureSession
): Promise<PostureSession> {
    const insight = await analyzeSession(session, previousSession);

    if (insight) {
        session.insights = insight;

        // Append to the insight history timeline
        if (!session.insightsHistory) {
            session.insightsHistory = [];
        }

        session.insightsHistory.push({
            generatedAt: Date.now(),
            insight,
        });
    }

    return session;
}
