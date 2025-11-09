/**
 * Session Manager
 * P0.5: Core implementation for PostureSession state management
 *
 * Handles lifecycle events from "Start Analysis" to "Stop Analysis",
 * keeps local history, and coordinates persistence plus analytics.
 */

import {
    PostureSession,
    SessionState,
    allowedTransitions,
    TimeOfDay,
    SessionBaseline,
    SessionStats,
    ScoreDataPoint,
    PostureMetrics,
    PostureStatus,
    LongTermTrend,
} from '../types';
import { getTimeOfDay, getNormalizedScore, loadBaseline } from '../utils/baselineNormalizer';
import { analyzeLongTermTrend } from '../utils/trendAnalyzer';
import { analyzeAndUpdateSession } from './sessionAnalyzer';
import {
    saveSessionToFirestore,
    updateSessionInFirestore
} from './firestoreSessionService';

/**
 * Session Manager Class
 */
export class SessionManager {
    private sessions: PostureSession[] = [];
    private currentSession: PostureSession | null = null;
    private readonly baseStorageKey = 'postureSessions';
    private userId: string | null = null;
    private useFirestore: boolean = false;

    constructor() {
        this.loadSessions();
    }

    /**
     * Get the storage key for the current user
     */
    private getStorageKey(): string {
        if (this.userId) {
            return `${this.baseStorageKey}_${this.userId}`;
        }
        return this.baseStorageKey;
    }

    /**
     * Set the user ID and enable Firestore synchronisation when available.
     */
    async setUserId(userId: string | null): Promise<void> {
        // Clear current sessions when user changes
        if (this.userId !== userId) {
            this.sessions = [];
            this.currentSession = null;
        }

        this.userId = userId;
        this.useFirestore = !!userId;

        // Sessions are always sourced from localStorage per product requirements
        this.loadSessions();

        if (this.userId) {
            await this.syncLocalSessionsToFirestore();
        }
    }

    /**
     * Begin a new session.
     */
    startSession(label?: string): PostureSession {
        if (this.currentSession && this.currentSession.state === SessionState.ACTIVE) {
            throw new Error('Cannot start a new session while one is already active');
        }

        const now = Date.now();
        const timeOfDay = getTimeOfDay(now);
        const baseline = loadBaseline();

        const session: PostureSession = {
            id: crypto.randomUUID(),
            startTime: now,
            endTime: null,
            duration: 0,
            state: SessionState.CREATED,
            label,
            tags: [],
            timeOfDay,
            baseline: {
                sessionStartScore: 0,
                sessionStartBaseline: baseline.globalP10,
                timeOfDayBaseline: baseline.byTimeOfDay[timeOfDay].avgScore,
            },
            stats: this.createInitialStats(),
            dataPoints: [],
        };

        this.currentSession = session;
        this.transitionState(session, SessionState.ACTIVE);
        return session;
    }

    /**
     * Append a data point to the active session.
     */
    addDataPoint(score: number, metrics: PostureMetrics | {}, status: PostureStatus | 'NOT_DETECTED'): void {
        if (!this.currentSession || this.currentSession.state !== SessionState.ACTIVE) {
            throw new Error('No active session to add data point');
        }

        const now = Date.now();
        const timeOfDay = getTimeOfDay(now);
        const baseline = loadBaseline();

        const normalizedScore = getNormalizedScore(score, timeOfDay, baseline);

        const dataPoint: ScoreDataPoint = {
            timestamp: now,
            score,
            normalizedScore,
            status,
            metrics,
        };

        this.currentSession.dataPoints.push(dataPoint);

        // Capture the score at the session start
        if (this.currentSession.dataPoints.length === 1) {
            this.currentSession.baseline.sessionStartScore = score;
        }

        // Refresh aggregation metrics
        this.updateSessionStats(this.currentSession);
    }

    /**
     * Pause the active session.
     */
    pauseSession(): void {
        if (!this.currentSession) {
            throw new Error('No active session to pause');
        }

        this.transitionState(this.currentSession, SessionState.PAUSED);
    }

    /**
     * Resume a paused session.
     */
    resumeSession(): void {
        if (!this.currentSession || this.currentSession.state !== SessionState.PAUSED) {
            throw new Error('No paused session to resume');
        }

        this.transitionState(this.currentSession, SessionState.ACTIVE);
    }

    /**
     * Finalise the current session and persist it.
     */
    async endSession(): Promise<PostureSession> {
        if (!this.currentSession) {
            throw new Error('No active session to end');
        }

        const session = this.currentSession;

        // Record the end timestamp and duration
        session.endTime = Date.now();
        session.duration = Math.floor((session.endTime - session.startTime) / 1000);

        // Move through the analysing state
        this.transitionState(session, SessionState.ANALYZING);

        // AI analysis placeholder – transition to completed for now
        // TODO: trigger real AI insight generation
        this.transitionState(session, SessionState.COMPLETED);

        // Keep the session at the front of the list
        this.sessions.unshift(session);

        // Persist to both Firestore (metadata only) and localStorage (full dataset)
        if (this.useFirestore && this.userId) {
            await this.saveToFirestore(session);
        }

        this.saveToStorage();

        const completedSession = session;
        this.currentSession = null;
        return completedSession;
    }

    /**
     * Return the active session if one exists.
     */
    getCurrentSession(): PostureSession | null {
        return this.currentSession;
    }

    /**
     * Return the cached session list, optionally limited to the newest N.
     */
    getSessions(limit?: number): PostureSession[] {
        if (limit) {
            return this.sessions.slice(0, limit);
        }
        return this.sessions;
    }

    /**
     * Lookup a session by ID.
     */
    getSessionById(id: string): PostureSession | undefined {
        return this.sessions.find(s => s.id === id);
    }

    /**
     * Recalculate all derived statistics for a session.
     */
    private updateSessionStats(session: PostureSession): void {
        const scores = session.dataPoints.map(d => d.score);
        const normalizedScores = session.dataPoints
            .map(d => d.normalizedScore)
            .filter((s): s is number => s !== undefined);

        if (scores.length === 0) {
            return;
        }

        const avgScore = scores.reduce((sum, s) => sum + s, 0) / scores.length;
        const avgNormalizedScore = normalizedScores.length > 0
            ? normalizedScores.reduce((sum, s) => sum + s, 0) / normalizedScores.length
            : avgScore;

        const minScore = Math.min(...scores);
        const maxScore = Math.max(...scores);

        // Compute standard deviation
        const mean = avgScore;
        const squaredDiffs = scores.map(s => Math.pow(s - mean, 2));
        const variance = squaredDiffs.reduce((sum, d) => sum + d, 0) / scores.length;
        const stdDev = Math.sqrt(variance);

        // Average neck angle and shoulder tilt
        let avgNeckAngle = 0;
        let avgShoulderTilt = 0;
        let neckAngleCount = 0;
        let shoulderTiltCount = 0;

        for (const point of session.dataPoints) {
            const metrics = point.metrics as PostureMetrics;
            if (metrics.neckAngle !== null && metrics.neckAngle !== undefined) {
                avgNeckAngle += metrics.neckAngle;
                neckAngleCount++;
            }
            if (metrics.shoulderTilt !== null && metrics.shoulderTilt !== undefined) {
                avgShoulderTilt += metrics.shoulderTilt;
                shoulderTiltCount++;
            }
        }

        if (neckAngleCount > 0) avgNeckAngle /= neckAngleCount;
        if (shoulderTiltCount > 0) avgShoulderTilt /= shoulderTiltCount;

        // Drift calculations
        const driftFromSessionStart = avgScore - session.baseline.sessionStartScore;
        const driftFromTimeOfDayBaseline = avgScore - session.baseline.timeOfDayBaseline;

        // Build a posture status histogram
        const statusBreakdown: Record<PostureStatus | 'NOT_DETECTED', number> = {
            GOOD: 0,
            FORWARD_HEAD: 0,
            UNEVEN_SHOULDERS: 0,
            LOOKING_DOWN: 0,
            HEAD_TILT_LEFT: 0,
            HEAD_TILT_RIGHT: 0,
            LOOKING_LEFT: 0,
            LOOKING_RIGHT: 0,
            NOT_DETECTED: 0,
        };

        session.dataPoints.forEach(point => {
            const status = point.status || 'NOT_DETECTED';
            if (status in statusBreakdown) {
                statusBreakdown[status as PostureStatus | 'NOT_DETECTED']++;
            }
        });

        // Identify the most common status
        let mostFrequentStatus: PostureStatus | 'GOOD' | 'NOT_DETECTED' = 'GOOD';
        let maxCount = 0;
        Object.entries(statusBreakdown).forEach(([status, count]) => {
            if (count > maxCount) {
                maxCount = count;
                mostFrequentStatus = status as PostureStatus | 'GOOD' | 'NOT_DETECTED';
            }
        });

        session.stats = {
            dataPointsCount: scores.length,
            avgScore,
            avgNormalizedScore,
            minScore,
            maxScore,
            scoreStdDev: stdDev,
            degradationEvents: 0,  // TODO: integrate with degradation detector
            timesBelowThreshold: 0, // TODO: add threshold comparison
            avgNeckAngle,
            avgShoulderTilt,
            driftFromSessionStart,
            driftFromTimeOfDayBaseline,
            statusBreakdown,
            mostFrequentStatus,
        };
    }

    /**
     * Generate an empty stats object for new sessions.
     */
    private createInitialStats(): SessionStats {
        return {
            dataPointsCount: 0,
            avgScore: 0,
            avgNormalizedScore: 0,
            minScore: 100,
            maxScore: 0,
            scoreStdDev: 0,
            degradationEvents: 0,
            timesBelowThreshold: 0,
            avgNeckAngle: 0,
            avgShoulderTilt: 0,
            driftFromSessionStart: 0,
            driftFromTimeOfDayBaseline: 0,
            statusBreakdown: {
                GOOD: 0,
                FORWARD_HEAD: 0,
                UNEVEN_SHOULDERS: 0,
                LOOKING_DOWN: 0,
                HEAD_TILT_LEFT: 0,
                HEAD_TILT_RIGHT: 0,
                LOOKING_LEFT: 0,
                LOOKING_RIGHT: 0,
                NOT_DETECTED: 0,
            },
            mostFrequentStatus: 'GOOD',
        };
    }

    /**
     * Apply a state transition after validating it.
     */
    private transitionState(session: PostureSession, newState: SessionState): void {
        const currentState = session.state;

        // Check whether the transition is allowed
        const allowed = allowedTransitions[currentState];
        if (!allowed.includes(newState)) {
            throw new Error(
                `Invalid state transition: ${currentState} -> ${newState}`
            );
        }

        session.state = newState;
    }

    /**
     * Persist metadata to Firestore.
     */
    private async saveToFirestore(session: PostureSession): Promise<void> {
        if (!this.userId) return;

        try {
            await saveSessionToFirestore(this.userId, session);
        } catch (error) {
            this.saveToStorage();
        }
    }

    /**
     * Persist the latest sessions list to localStorage.
     */
    private saveToStorage(): void {
        try {
            const sessionsToSave = [...this.sessions];
            const storageKey = this.getStorageKey();
            localStorage.setItem(storageKey, JSON.stringify(sessionsToSave));
        } catch (error) {
        }
    }

    /**
     * Ensure local sessions are persisted to Firestore when available.
     */
    private async syncLocalSessionsToFirestore(): Promise<void> {
        if (!this.userId) return;

        const localSessions = this.loadSessionsFromStorage();
        if (!localSessions.length) return;

        try {
            await Promise.all(
                localSessions.map(session => saveSessionToFirestore(this.userId as string, session))
            );
        } catch (error) {
        }
    }

    /**
     * Read sessions from localStorage (returns the parsed list).
     */
    private loadSessionsFromStorage(): PostureSession[] {
        try {
            const storageKey = this.getStorageKey();
            const stored = localStorage.getItem(storageKey);
            if (stored) {
                return JSON.parse(stored);
            }
            return [];
        } catch (error) {
            return [];
        }
    }

    /**
     * Refresh the in-memory list from localStorage.
     */
    private loadSessions(): void {
        this.sessions = this.loadSessionsFromStorage();
    }

    /**
     * Update mutable session fields such as label, tags, or notes.
     */
    async updateSession(sessionId: string, updates: Partial<Pick<PostureSession, 'label' | 'tags' | 'notes'>>): Promise<PostureSession | null> {
        const session = this.sessions.find(s => s.id === sessionId);
        if (!session) {
            return null;
        }

        if (updates.label !== undefined) session.label = updates.label;
        if (updates.tags !== undefined) session.tags = updates.tags;
        if (updates.notes !== undefined) session.notes = updates.notes;

        if (this.useFirestore && this.userId) {
            try {
                await updateSessionInFirestore(this.userId, sessionId, updates);
            } catch (error) {
            }
        } else {
            this.saveToStorage();
        }

        return session;
    }

    /**
     * Re-run analysis on a previously completed session.
     * P2.5: Re-analysis feature.
     */
    async reanalyzeSession(sessionId: string): Promise<PostureSession | null> {
        const session = this.sessions.find(s => s.id === sessionId);
        if (!session) {
            return null;
        }

        const sessionIndex = this.sessions.indexOf(session);
        const previousSession = sessionIndex < this.sessions.length - 1
            ? this.sessions[sessionIndex + 1]
            : undefined;

        const updatedSession = await analyzeAndUpdateSession(session, previousSession);

        this.sessions[sessionIndex] = updatedSession;
        this.saveToStorage();

        return updatedSession;
    }

    /**
     * Produce a long-term trend summary for the given period.
     * P2.3: Long-term trend analysis feature.
     */
    analyzeLongTermTrend(period: 'week' | 'month' | '3months'): LongTermTrend | null {
        const now = Date.now();
        const periodDays = {
            week: 7,
            month: 30,
            '3months': 90,
        };

        const startDate = now - periodDays[period] * 24 * 60 * 60 * 1000;

        // Gather sessions that fall inside the window
        const sessionsInPeriod = this.sessions.filter(
            s => s.startTime >= startDate && s.state === SessionState.COMPLETED
        );

        if (sessionsInPeriod.length === 0) {
            return null;
        }

        return analyzeLongTermTrend(sessionsInPeriod, period);
    }

    /**
     * Return sessions that overlap the provided date range.
     */
    getSessionsByDateRange(startDate: number, endDate: number): PostureSession[] {
        return this.sessions.filter(
            s => s.startTime >= startDate && s.startTime <= endDate
        );
    }

    /**
     * Filter sessions by tag intersection.
     */
    getSessionsByTags(tags: string[]): PostureSession[] {
        return this.sessions.filter(session =>
            tags.some(tag => session.tags.includes(tag))
        );
    }

    /**
     * Clear all cached sessions (development helper).
     */
    clearAllSessions(): void {
        this.sessions = [];
        this.currentSession = null;
        // Clear the user-specific storage
        const storageKey = this.getStorageKey();
        localStorage.removeItem(storageKey);
    }
}

// Singleton instance
export const sessionManager = new SessionManager();
