/**
 * Pure helpers for deriving posture metrics from MediaPipe landmarks.
 */
import type {
    BaselineMetrics,
    HeadOrientation,
    PostureMetrics,
    PostureStatus,
    Settings,
} from '../types';

export interface PoseLandmark {
    x: number;
    y: number;
    z?: number;
    visibility?: number;
}

export type FaceLandmark = PoseLandmark;

const VISIBILITY_THRESHOLD = 0.5;

export function calculateNeckAngle(landmarks: PoseLandmark[]): number | null {
    const leftShoulder = landmarks[11];
    const leftEar = landmarks[7];

    if (
        !leftShoulder ||
        !leftEar ||
        (leftShoulder.visibility ?? 0) < VISIBILITY_THRESHOLD ||
        (leftEar.visibility ?? 0) < VISIBILITY_THRESHOLD
    ) {
        return null;
    }

    const dx = leftEar.x - leftShoulder.x;
    const dy = leftEar.y - leftShoulder.y;
    const angle = Math.atan2(dx, -dy) * (180 / Math.PI);

    return 180 - Math.abs(angle);
}

export function calculateShoulderTilt(landmarks: PoseLandmark[]): number | null {
    const leftShoulder = landmarks[11];
    const rightShoulder = landmarks[12];

    if (
        !leftShoulder ||
        !rightShoulder ||
        (leftShoulder.visibility ?? 0) < VISIBILITY_THRESHOLD ||
        (rightShoulder.visibility ?? 0) < VISIBILITY_THRESHOLD
    ) {
        return null;
    }

    return Math.abs(leftShoulder.y - rightShoulder.y) * 100;
}

export function calculateHeadOrientation(
    faceLandmarks: FaceLandmark[] | undefined,
): HeadOrientation | null {
    if (!faceLandmarks || faceLandmarks.length < 468) {
        return null;
    }

    try {
        const noseTip = faceLandmarks[1];
        const leftEye = faceLandmarks[33];
        const rightEye = faceLandmarks[263];

        if (!noseTip || !leftEye || !rightEye) {
            return null;
        }

        const eyeCenterX = (leftEye.x + rightEye.x) / 2;
        const eyeCenterY = (leftEye.y + rightEye.y) / 2;

        const yaw = Math.atan2(noseTip.x - eyeCenterX, 0.05) * (180 / Math.PI);
        const pitch = Math.atan2(noseTip.y - eyeCenterY, 0.1) * (180 / Math.PI);
        const roll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * (180 / Math.PI);

        return { yaw, pitch, roll };
    } catch (error) {
        console.error('[postureCalculations] Head orientation failed', error);
        return null;
    }
}

export function calculateRelativeHeadMetrics(
    headOrientation: HeadOrientation | null,
    baseline: BaselineMetrics | null,
    isCalibrated: boolean,
): Pick<PostureMetrics, 'headYaw' | 'headPitch' | 'headRoll'> {
    if (!headOrientation) {
        return { headYaw: null, headPitch: null, headRoll: null };
    }

    if (!baseline || !isCalibrated) {
        return {
            headYaw: headOrientation.yaw,
            headPitch: headOrientation.pitch,
            headRoll: headOrientation.roll,
        };
    }

    return {
        headYaw: headOrientation.yaw - baseline.headOrientation.yaw,
        headPitch: headOrientation.pitch - baseline.headOrientation.pitch,
        headRoll: headOrientation.roll - baseline.headOrientation.roll,
    };
}

export function calculateScore(
    metrics: PostureMetrics,
    baseline: BaselineMetrics | null,
    weights: Settings['weights'],
): { score: number; status: PostureStatus } {
    let score = 100;
    let status: PostureStatus = 'GOOD';
    let severityLevel = 0;

    if (baseline) {
        if (metrics.neckAngle !== null) {
            const neckDeviation = Math.abs(baseline.neckAngle - metrics.neckAngle);
            if (neckDeviation > 10) {
                score -= (neckDeviation - 10) * weights.neckAngle;
                if (metrics.neckAngle < baseline.neckAngle) {
                    status = 'FORWARD_HEAD';
                    severityLevel = 5;
                }
            }
        } else {
            score -= 10;
        }

        if (metrics.shoulderTilt !== null) {
            const shoulderDeviation = Math.abs(baseline.shoulderTilt - metrics.shoulderTilt);
            if (shoulderDeviation > 3) {
                score -= shoulderDeviation * weights.shoulderTilt;
                if (severityLevel < 3) {
                    status = 'UNEVEN_SHOULDERS';
                    severityLevel = 3;
                }
            }
        } else {
            score -= 10;
        }

        status = evaluateHeadMetrics(metrics, status, severityLevel, (newStatus, level, delta) => {
            score -= delta;
            if (level > severityLevel) {
                severityLevel = level;
                status = newStatus;
            }
        }, true);
    } else {
        if (metrics.neckAngle !== null) {
            if (metrics.neckAngle < 150) {
                score -= (150 - metrics.neckAngle) * weights.neckAngle;
                status = 'FORWARD_HEAD';
                severityLevel = 5;
            }
        } else {
            score -= 10;
        }

        if (metrics.shoulderTilt !== null) {
            const tilt = Math.abs(metrics.shoulderTilt);
            if (tilt > 3) {
                score -= tilt * weights.shoulderTilt;
                if (severityLevel < 3) {
                    status = 'UNEVEN_SHOULDERS';
                    severityLevel = 3;
                }
            }
        } else {
            score -= 10;
        }

        status = evaluateHeadMetrics(metrics, status, severityLevel, (newStatus, level, delta) => {
            score -= delta;
            if (level > severityLevel) {
                severityLevel = level;
                status = newStatus;
            }
        }, false);
    }

    return {
        score: Math.max(0, Math.round(score)),
        status,
    };
}

type HeadMetricMutator = (status: PostureStatus, severity: number, delta: number) => void;

function evaluateHeadMetrics(
    metrics: PostureMetrics,
    currentStatus: PostureStatus,
    severityLevel: number,
    mutate: HeadMetricMutator,
    calibrated: boolean,
): PostureStatus {
    const pitchThreshold = calibrated ? 10 : 20;
    const yawThreshold = calibrated ? 15 : 30;
    const rollThreshold = calibrated ? 10 : 20;
    const severePitch = calibrated ? 15 : 20;
    const severeYaw = calibrated ? 25 : 30;
    const severeRoll = calibrated ? 15 : 20;
    const pitchPenaltyFactor = calibrated ? 1 : 0.5;
    const yawPenaltyFactor = calibrated ? 0.5 : 0.3;
    const rollPenaltyFactor = calibrated ? 0.5 : 0.3;

    if (metrics.headPitch !== null) {
        if (metrics.headPitch > pitchThreshold) {
            mutate(
                'LOOKING_DOWN',
                4,
                Math.max(0, metrics.headPitch - pitchThreshold) * pitchPenaltyFactor,
            );
            if (metrics.headPitch > severePitch && severityLevel < 4) {
                currentStatus = 'LOOKING_DOWN';
                severityLevel = 4;
            }
        } else if (calibrated && metrics.headPitch < -severePitch) {
            mutate(
                currentStatus,
                severityLevel,
                Math.max(0, Math.abs(metrics.headPitch) - severePitch) * 0.3,
            );
        }
    }

    if (metrics.headYaw !== null) {
        const yawDeviation = Math.abs(metrics.headYaw);
        if (yawDeviation > yawThreshold) {
            mutate(
                metrics.headYaw > 0 ? 'LOOKING_RIGHT' : 'LOOKING_LEFT',
                2,
                Math.max(0, yawDeviation - yawThreshold) * yawPenaltyFactor,
            );
            if (yawDeviation > severeYaw && severityLevel < 2) {
                currentStatus = metrics.headYaw > 0 ? 'LOOKING_RIGHT' : 'LOOKING_LEFT';
                severityLevel = 2;
            }
        }
    }

    if (metrics.headRoll !== null) {
        const rollDeviation = Math.abs(metrics.headRoll);
        if (rollDeviation > rollThreshold) {
            mutate(
                metrics.headRoll > 0 ? 'HEAD_TILT_RIGHT' : 'HEAD_TILT_LEFT',
                2,
                Math.max(0, rollDeviation - rollThreshold) * rollPenaltyFactor,
            );
            if (rollDeviation > severeRoll && severityLevel < 2) {
                currentStatus = metrics.headRoll > 0 ? 'HEAD_TILT_RIGHT' : 'HEAD_TILT_LEFT';
                severityLevel = 2;
            }
        }
    }

    return currentStatus;
}
