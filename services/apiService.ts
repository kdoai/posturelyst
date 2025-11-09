/**
 * API Service
 * Communicates with backend API
 */
import { getIdToken } from './authService';

const API_URL = import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:8080';

/**
 * Make authenticated API request
 */
async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = await getIdToken();

  if (!token) {
    throw new Error('Not authenticated');
  }

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
    throw new Error(error.detail || `API error: ${response.status}`);
  }

  return response.json();
}

// ==================== TYPES ====================

export interface DegradationEventPayload {
  event_id: string;
  ts: number;
  user_id: string;
  score: {
    now: number;
    drop5min: number;
    baselineP10: number;
  };
  metrics_now: {
    neckAngle: number;
    shoulderDiff: number;
    backCurve?: number;
    pelvisTilt?: number;
    sittingMins: number;
  };
  metrics_prev: {
    neckAngle: number;
    shoulderDiff: number;
    backCurve?: number;
    pelvisTilt?: number;
    sittingMins: number;
  };
  period_data?: {
    durationMinutes: number;
    threshold: number;
    avgScore: number;
    minScore: number;
    dataPointsCount: number;
    trend: 'deteriorating' | 'stable' | 'improving';
    scoreDistribution: {
      min: number;
      max: number;
      median: number;
    };
  };
  context: {
    timeOfDay: 'morning' | 'afternoon' | 'evening' | 'night';
    meeting: boolean;
    device: 'laptop' | 'desktop' | 'tablet' | 'mobile';
    lighting: 'good' | 'ok' | 'poor';
    statusBreakdown?: Record<string, number>;
    mostFrequentStatus?: string;
    recentStatus?: string;
  };
  prefs: {
    quietHours: string;
    channelPref: string[];
    locale: string;
  };
}

export interface DegradationEventResponse {
  accepted: boolean;
  job_id: string;
}

export interface Alert {
  job_id: string;
  status: 'pending' | 'processing' | 'ready' | 'fallback' | 'error';
  priority: 'critical' | 'high' | 'medium' | 'low';
  cause: string;
  confidence: number;
  evidence: string;
  message: string;
  voice?: {
    url: string;
    lang: string;
    duration_seconds?: number;
    transcript?: string;
  };
  plan: Array<{
    id: string;
    title?: string;
    description?: string;
    duration_seconds?: number;
  }>;
  cooldown_min: number;
  variant: string;
  created_at: string;
  updated_at: string;
}

export interface FeedbackPayload {
  job_id: string;
  user_id: string;
  accepted: boolean;
  dismissed?: boolean;
  delta_score_20m?: number;
  helpful_rating?: number;
  comment?: string;
}

// ==================== API METHODS ====================

/**
 * Send degradation event
 */
export async function sendDegradationEvent(
  payload: DegradationEventPayload
): Promise<DegradationEventResponse> {
  return apiRequest<DegradationEventResponse>('/v1/events/degradation', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Get alert by job ID
 */
export async function getAlert(jobId: string): Promise<Alert> {
  return apiRequest<Alert>(`/v1/alerts/${jobId}`);
}

/**
 * Get recent alerts
 */
export async function getRecentAlerts(limit: number = 10): Promise<Alert[]> {
  return apiRequest<Alert[]>(`/v1/alerts/recent?limit=${limit}`);
}

/**
 * Submit feedback
 */
export async function submitFeedback(payload: FeedbackPayload): Promise<{ success: boolean }> {
  return apiRequest<{ success: boolean }>('/v1/feedback', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ==================== SESSION ANALYSIS ====================

export interface SessionAnalysisPayload {
  session_id: string;
  user_id: string;
  start_time: number;
  end_time: number;
  duration_seconds: number;
  time_of_day: 'morning' | 'afternoon' | 'evening' | 'night';
  stats: {
    avg_score: number;
    avg_normalized_score: number;
    min_score: number;
    max_score: number;
    score_std_dev: number;
    data_points_count: number;
    avg_neck_angle: number;
    avg_shoulder_tilt: number;
    drift_from_session_start: number;
    drift_from_time_of_day_baseline: number;
    status_breakdown: Record<string, number>;
    most_frequent_status: string;
  };
  baseline: {
    session_start_score: number;
    time_of_day_baseline: number;
  };
  previous_session?: {
    session_id: string;
    avg_score: number;
    time_of_day: string;
    duration_seconds: number;
  };
}

export interface SessionAnalysisResponse {
  analysis_id: string;
  status: 'pending' | 'processing' | 'ready' | 'error';
}

export interface SessionInsightResponse {
  analysis_id: string;
  status: 'ready' | 'error';
  summary: string;
  confidence: number;
  confidence_reason: string;
  evidence_list: Array<{
    metric: string;
    delta: number;
    unit: string;
    comparison: string;
    note?: string;
  }>;
  key_findings: string[];
  recommendations: string[];
  trend: 'improving' | 'stable' | 'deteriorating';
  comparison?: {
    compared_to: string;
    compared_session_id: string;
    percent_difference: number;
    effect_size: string;
    is_significant: boolean;
    message: string;
  };
  created_at: string;
}

/**
 * Request session analysis from backend
 */
export async function analyzeSession(
  payload: SessionAnalysisPayload
): Promise<SessionAnalysisResponse> {
  return apiRequest<SessionAnalysisResponse>('/v1/sessions/analyze', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Get session analysis result
 */
export async function getSessionInsight(analysisId: string): Promise<SessionInsightResponse> {
  return apiRequest<SessionInsightResponse>(`/v1/sessions/insights/${analysisId}`);
}
