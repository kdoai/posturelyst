
export type PostureStatus =
    | 'GOOD'
    | 'FORWARD_HEAD'
    | 'UNEVEN_SHOULDERS'
    | 'LOOKING_DOWN'
    | 'HEAD_TILT_LEFT'
    | 'HEAD_TILT_RIGHT'
    | 'LOOKING_LEFT'
    | 'LOOKING_RIGHT';

export interface HeadOrientation {
    yaw: number;   // Left-right rotation (-180 to 180 degrees)
    pitch: number; // Up-down tilt (-90 to 90 degrees)
    roll: number;  // Clockwise-counterclockwise tilt (-180 to 180 degrees)
}

export interface BaselineMetrics {
    neckAngle: number;
    shoulderTilt: number;
    headOrientation: HeadOrientation;
}

export interface PostureMetrics {
    neckAngle: number | null;
    shoulderTilt: number | null;
    headYaw: number | null;      // Relative to baseline
    headPitch: number | null;    // Relative to baseline
    headRoll: number | null;     // Relative to baseline
}

export interface PostureData {
    score: number;
    status: PostureStatus | 'NOT_DETECTED';
    metrics: PostureMetrics | {};
}

export interface Settings {
    showSkeleton: boolean;
    alertThreshold: {
        score: number;
        sittingTime: number; // in minutes
    };
    weights: {
        neckAngle: number;
        shoulderTilt: number;
    };
    degradationConfig: {
        level: 'HIGH' | 'MIDDLE' | 'LOW' | 'CUSTOM';
        threshold: number;
        durationMinutes: number;
    };
}

export interface Advice {
    text: string;
    stretchSuggestion?: string;
    voiceUrl?: string;
    trend?: 'deteriorating' | 'stable' | 'improving';
}

export interface HistoryEntry {
    timestamp: number;
    score: number;
}

export interface Stretch {
    name: string;
    description: string;
}

// ==================== P0.3: Session State Machine ====================

export enum SessionState {
    CREATED = 'created',           // Newly created
    ACTIVE = 'active',             // Collecting live data
    PAUSED = 'paused',             // Temporarily paused
    ANALYZING = 'analyzing',       // Running AI analysis
    COMPLETED = 'completed',       // Analysis finished
    FAILED = 'failed',             // Error state
}

// State transition rules
export const allowedTransitions: Record<SessionState, SessionState[]> = {
    [SessionState.CREATED]: [SessionState.ACTIVE, SessionState.FAILED],
    [SessionState.ACTIVE]: [SessionState.PAUSED, SessionState.ANALYZING, SessionState.FAILED],
    [SessionState.PAUSED]: [SessionState.ACTIVE, SessionState.ANALYZING],
    [SessionState.ANALYZING]: [SessionState.COMPLETED, SessionState.FAILED],
    [SessionState.COMPLETED]: [], // Terminal state
    [SessionState.FAILED]: [],    // Terminal state
};

// ==================== P0.4: Time of Day ====================

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export const TimeOfDay = {
    MORNING: 'morning' as TimeOfDay,
    AFTERNOON: 'afternoon' as TimeOfDay,
    EVENING: 'evening' as TimeOfDay,
    NIGHT: 'night' as TimeOfDay,
};

// ==================== P0.4: Normalized Baseline ====================

export interface TimeOfDayBaseline {
    avgScore: number;
    stdDev: number;
    sampleSize: number;
}

export interface NormalizedBaseline {
    // Overall baseline (10th percentile of the last 14 days)
    globalP10: number;

    // Baseline per time-of-day bucket
    byTimeOfDay: Record<TimeOfDay, TimeOfDayBaseline>;

    // Baseline captured at the session start
    sessionStartBaseline: number | null;

    lastUpdated: number;
}

// ==================== P0.5: Posture Session ====================

export interface ScoreDataPoint {
    timestamp: number;
    score: number;
    normalizedScore?: number;  // Time-of-day normalised score
    status: PostureStatus | 'NOT_DETECTED';  // Posture status
    metrics: PostureMetrics | {};
}

export interface SessionBaseline {
    sessionStartScore: number;       // Score at the beginning of the session
    sessionStartBaseline: number;    // Personal baseline captured at start
    timeOfDayBaseline: number;       // Average baseline for the time of day
}

export interface SessionStats {
    dataPointsCount: number;
    avgScore: number;
    avgNormalizedScore: number;      // Time-of-day normalised score
    minScore: number;
    maxScore: number;
    scoreStdDev: number;

    degradationEvents: number;
    timesBelowThreshold: number;

    avgNeckAngle: number;
    avgShoulderTilt: number;

    // Drift analysis
    driftFromSessionStart: number;   // Change since the session began
    driftFromTimeOfDayBaseline: number; // Deviation from the time-of-day baseline

    // Posture status breakdown
    statusBreakdown: Record<PostureStatus | 'NOT_DETECTED', number>;  // Occurrence count per status
    mostFrequentStatus: PostureStatus | 'GOOD' | 'NOT_DETECTED';      // Most frequent status
}

export interface Evidence {
    metric: string;
    delta: number;
    unit: string;
    comparison: string;
    note?: string;
}

export interface SessionInsight {
    summary: string;

    // Confidence (required)
    confidence: number;                 // 0.0-1.0
    confidenceReason: string;           // "N=150 data points, consistent trend"

    // Structured evidence (required)
    evidenceList: Evidence[];           // At least one item is required

    // Safety notes
    safetyNotes?: string[];             // ["This is not medical advice", "Consult a doctor if you experience pain"]

    keyFindings: string[];
    recommendations: string[];
    trend: 'improving' | 'stable' | 'deteriorating';

    // Comparative analysis (optional)
    comparison?: SessionComparison;
}

// ==================== P1.1: Comparison Metrics ====================

export interface ComparisonMetrics {
    // Basic comparison
    percentDifference: number;          // +12.5%

    // Effect size
    cohensD: number;                    // Cohen's d effect size
    effectSize: 'negligible' | 'small' | 'medium' | 'large';

    // Statistical test result
    isSignificant: boolean;             // Whether the change is statistically significant

    // Narrative interpretation
    interpretation: string;             // "Statistically significant improvement (d=0.8, large effect)"
}

export interface SessionComparison {
    comparedTo: string;                 // "Previous session", "Weekly average", etc.
    comparedSessionId?: string;         // ID of the session we compare against
    metrics: ComparisonMetrics;
    message: string;
}

export interface PostureSession {
    id: string;                        // UUID
    startTime: number;                 // Unix timestamp
    endTime: number | null;            // null = still capturing
    duration: number;                  // Seconds

    // State control
    state: SessionState;

    // Session metadata
    label?: string;                    // e.g. "Morning work", "Afternoon meeting"
    tags: string[];                    // ["work", "meeting", "tired"]
    notes?: string;                    // User memo
    timeOfDay: TimeOfDay;

    // Baseline information
    baseline: SessionBaseline;

    // Session statistics
    stats: SessionStats;

    // Raw data points
    dataPoints: ScoreDataPoint[];

    // AI insights
    insights?: SessionInsight;

    // Insight history (for re-analysis)
    insightsHistory?: Array<{
        generatedAt: number;
        insight: SessionInsight;
    }>;
}

// ==================== P2: Long-term Trend Analysis ====================

export interface DetectedPattern {
    type: 'time_of_day' | 'day_of_week' | 'duration' | 'fatigue';
    description: string;
    confidence: number;                // 0-1
    evidence: string;
    affectedSessions: string[];        // Session IDs
}

export interface LongTermInsight {
    overallMessage: string;
    achievements: string[];            // e.g. "Average score improved by 10 points in three weeks"
    concerns: string[];                // e.g. "Scores dip during evening sessions"
    predictions: string[];             // e.g. "On track to reach 90 next month"
    actionItems: string[];             // Suggested actions
}

export interface LongTermTrend {
    period: 'week' | 'month' | '3months';
    startDate: number;
    endDate: number;
    sessions: PostureSession[];

    aggregateStats: {
        totalSessions: number;
        totalDuration: number;          // Seconds
        avgScoreOverall: number;
        avgNormalizedScore: number;
        trendDirection: 'up' | 'down' | 'flat';
        trendSlope: number;             // Linear regression slope
        bestSession: string;            // Session ID
        worstSession: string;           // Session ID
        improvementRate: number;        // %/week
    };

    // Time-of-day aggregates
    timeOfDayStats: Record<TimeOfDay, {
        avgScore: number;
        sessionCount: number;
        trend: 'up' | 'down' | 'flat';
    }>;

    // Day-of-week aggregates
    dayOfWeekStats: Record<string, {  // 'Monday', 'Tuesday', etc.
        avgScore: number;
        sessionCount: number;
    }>;

    patterns: DetectedPattern[];
    insights: LongTermInsight;
}

// Global declarations for MediaPipe loaded from CDN
declare global {
    interface Window {
        Pose: any;
        Holistic: any;
        FaceMesh: any;
        drawConnectors: any;
        drawLandmarks: any;
        POSE_CONNECTIONS: any;
        FACEMESH_TESSELATION: any;
        FACEMESH_FACE_OVAL: any;
        FACEMESH_LEFT_EYE: any;
        FACEMESH_RIGHT_EYE: any;
        FACEMESH_LIPS: any;
        HAND_CONNECTIONS: any;
        Camera: any;
    }
}
