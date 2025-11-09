/**
 * Degradation Detector
 * Monitors posture scores and detects degradation based on configured thresholds
 */

export interface DetectorConfig {
  level: 'HIGH' | 'MIDDLE' | 'LOW' | 'CUSTOM';
  threshold: number;
  durationMinutes: number;
}

export const PRESET_CONFIGS: Record<'HIGH' | 'MIDDLE' | 'LOW', DetectorConfig> = {
  HIGH: {
    level: 'HIGH',
    threshold: 90,
    durationMinutes: 1,
  },
  MIDDLE: {
    level: 'MIDDLE',
    threshold: 85,
    durationMinutes: 3,
  },
  LOW: {
    level: 'LOW',
    threshold: 80,
    durationMinutes: 5,
  },
};

export interface ScoreDataPoint {
  timestamp: number;
  score: number;
  status: string;  // PostureStatus | 'NOT_DETECTED'
  metrics: {
    neckAngle: number | null;
    shoulderTilt: number | null;
    headYaw?: number | null;
    headPitch?: number | null;
    headRoll?: number | null;
  };
}

export interface DegradationEvent {
  triggeredAt: number;
  config: DetectorConfig;
  scoreBelowThreshold: number; // Minutes below threshold
  avgScore: number;
  minScore: number;
  dataPoints: ScoreDataPoint[];
  sittingMinutes?: number;
}

export class DegradationDetector {
  private config: DetectorConfig;
  private scoreHistory: ScoreDataPoint[] = [];
  private lastAlertTime: number = 0;
  private cooldownMinutes: number = 1; // 1-minute cooldown
  private maxHistoryPoints: number = 1000; // Keep last ~16 minutes at 1 reading/sec

  constructor(config?: DetectorConfig) {
    // Use provided config or default to MIDDLE
    this.config = config || PRESET_CONFIGS.MIDDLE;
  }

  /**
   * Update configuration
   */
  public updateConfig(config?: DetectorConfig): void {
    if (config) {
      this.config = config;
    }
  }

  /**
   * Add new score data point
   * Note: Score 0 indicates user is away from desk and will be excluded
   */
  public addDataPoint(dataPoint: ScoreDataPoint): void {
    // Skip Score 0 - indicates user is away from desk
    if (dataPoint.score === 0) {
      return;
    }

    this.scoreHistory.push(dataPoint);

    // Trim history to prevent memory issues
    if (this.scoreHistory.length > this.maxHistoryPoints) {
      this.scoreHistory = this.scoreHistory.slice(-this.maxHistoryPoints);
    }
  }

  /**
   * Check if degradation event should be triggered
   */
  public checkDegradation(): DegradationEvent | null {
    // Check cooldown
    const now = Date.now();
    if (now - this.lastAlertTime < this.cooldownMinutes * 60 * 1000) {
      return null; // Still in cooldown
    }

    // Need enough data points
    if (this.scoreHistory.length < 10) {
      return null; // Not enough data
    }

    // Get recent data (last N minutes based on config)
    // Filter out Score 0 (user away from desk)
    const lookbackMs = this.config.durationMinutes * 60 * 1000;
    const cutoffTime = now - lookbackMs;
    const recentData = this.scoreHistory.filter(d => d.timestamp >= cutoffTime && d.score > 0);

    if (recentData.length < 5) {
      return null; // Not enough recent data
    }

    // Count how many points are below threshold
    const belowThresholdData = recentData.filter(d => d.score < this.config.threshold);

    // Calculate percentage of time below threshold
    const percentBelowThreshold = belowThresholdData.length / recentData.length;

    // Trigger if >= 80% of the time was below threshold
    if (percentBelowThreshold >= 0.8) {
      const avgScore = recentData.reduce((sum, d) => sum + d.score, 0) / recentData.length;
      const minScore = Math.min(...recentData.map(d => d.score));

      const event: DegradationEvent = {
        triggeredAt: now,
        config: this.config,
        scoreBelowThreshold: this.config.durationMinutes * percentBelowThreshold,
        avgScore,
        minScore,
        dataPoints: recentData,
      };

      // Update last alert time
      this.lastAlertTime = now;

      return event;
    }

    return null;
  }

  /**
   * Get baseline (P10 - 10th percentile)
   */
  public getBaselineP10(): number {
    if (this.scoreHistory.length < 20) {
      return 70; // Default baseline
    }

    // Get last 100 points or all available
    const recentScores = this.scoreHistory
      .slice(-100)
      .map(d => d.score)
      .sort((a, b) => a - b);

    // 10th percentile
    const p10Index = Math.floor(recentScores.length * 0.1);
    return recentScores[p10Index];
  }

  /**
   * Calculate score drop in last 5 minutes
   */
  public getScoreDrop5Min(): number {
    if (this.scoreHistory.length < 10) {
      return 0;
    }

    const now = Date.now();
    const fiveMinAgo = now - 5 * 60 * 1000;

    const recent = this.scoreHistory.filter(d => d.timestamp >= fiveMinAgo);
    if (recent.length < 2) {
      return 0;
    }

    // Compare average of first half vs last half
    const mid = Math.floor(recent.length / 2);
    const firstHalfAvg = recent.slice(0, mid).reduce((sum, d) => sum + d.score, 0) / mid;
    const secondHalfAvg = recent.slice(mid).reduce((sum, d) => sum + d.score, 0) / (recent.length - mid);

    return secondHalfAvg - firstHalfAvg;
  }

  /**
   * Get current metrics (average of last 10 seconds)
   */
  public getCurrentMetrics(): ScoreDataPoint['metrics'] {
    const recentPoints = this.scoreHistory.slice(-10);
    if (recentPoints.length === 0) {
      return {
        neckAngle: null,
        shoulderTilt: null,
      };
    }

    const avg = (key: keyof ScoreDataPoint['metrics']) => {
      const values = recentPoints
        .map(p => p.metrics[key])
        .filter(v => v !== null) as number[];

      if (values.length === 0) return null;
      return values.reduce((sum, v) => sum + v, 0) / values.length;
    };

    return {
      neckAngle: avg('neckAngle'),
      shoulderTilt: avg('shoulderTilt'),
      headYaw: avg('headYaw'),
      headPitch: avg('headPitch'),
      headRoll: avg('headRoll'),
    };
  }

  /**
   * Get previous metrics (average from 30 seconds ago)
   */
  public getPreviousMetrics(): ScoreDataPoint['metrics'] {
    const now = Date.now();
    const thirtySecondsAgo = now - 30 * 1000;
    const fortySecondsAgo = now - 40 * 1000;

    const previousPoints = this.scoreHistory.filter(
      d => d.timestamp >= fortySecondsAgo && d.timestamp <= thirtySecondsAgo
    );

    if (previousPoints.length === 0) {
      return this.getCurrentMetrics(); // Fallback
    }

    const avg = (key: keyof ScoreDataPoint['metrics']) => {
      const values = previousPoints
        .map(p => p.metrics[key])
        .filter(v => v !== null) as number[];

      if (values.length === 0) return null;
      return values.reduce((sum, v) => sum + v, 0) / values.length;
    };

    return {
      neckAngle: avg('neckAngle'),
      shoulderTilt: avg('shoulderTilt'),
      headYaw: avg('headYaw'),
      headPitch: avg('headPitch'),
      headRoll: avg('headRoll'),
    };
  }

  /**
   * Clear history (e.g., when stopping analysis)
   */
  public clearHistory(): void {
    this.scoreHistory = [];
    this.lastAlertTime = 0;
  }

  /**
   * Get current score history length
   */
  public getHistoryLength(): number {
    return this.scoreHistory.length;
  }

  /**
   * Get status frequency breakdown
   */
  public getStatusBreakdown(): Record<string, number> {
    const breakdown: Record<string, number> = {};

    this.scoreHistory.forEach(point => {
      const status = point.status || 'NOT_DETECTED';
      breakdown[status] = (breakdown[status] || 0) + 1;
    });

    return breakdown;
  }

  /**
   * Get most frequent status
   */
  public getMostFrequentStatus(): string {
    const breakdown = this.getStatusBreakdown();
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
}
