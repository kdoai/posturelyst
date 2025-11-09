"""
Data models for degradation events
Based on the specification: POST /v1/events/degradation
"""
from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, Literal


class EventScore(BaseModel):
    """Score information"""
    model_config = ConfigDict(populate_by_name=True)

    now: float = Field(..., ge=0, le=100, description="Current posture score")
    drop5min: float = Field(..., description="Score drop in last 5 minutes")
    baseline_p10: float = Field(..., alias="baselineP10", ge=0, le=100, description="10th percentile baseline")


class EventMetrics(BaseModel):
    """Posture metrics"""
    model_config = ConfigDict(populate_by_name=True)

    neck_angle: float = Field(..., alias="neckAngle", description="Neck angle in degrees")
    shoulder_diff: float = Field(..., alias="shoulderDiff", description="Shoulder height difference")
    back_curve: Optional[float] = Field(None, alias="backCurve", description="Back curvature")
    pelvis_tilt: Optional[float] = Field(None, alias="pelvisTilt", description="Pelvis tilt angle")
    sitting_mins: int = Field(..., alias="sittingMins", ge=0, description="Continuous sitting time in minutes")


class EventContext(BaseModel):
    """Context information"""
    model_config = ConfigDict(populate_by_name=True)

    time_of_day: Literal["morning", "afternoon", "evening", "night"] = Field(..., alias="timeOfDay")
    meeting: bool = Field(False, description="Currently in a meeting")
    device: Literal["laptop", "desktop", "tablet", "mobile"] = Field("laptop")
    lighting: Literal["good", "ok", "poor"] = Field("ok")
    status_breakdown: Optional[dict[str, int]] = Field(None, alias="statusBreakdown", description="Posture status frequency breakdown")
    most_frequent_status: Optional[str] = Field(None, alias="mostFrequentStatus", description="Most frequent posture status")
    recent_status: Optional[str] = Field(None, alias="recentStatus", description="Most recent detected posture status")


class EventPrefs(BaseModel):
    """User preferences"""
    model_config = ConfigDict(populate_by_name=True)

    quiet_hours: str = Field("22:00-07:00", alias="quietHours", description="Quiet hours range (HH:MM-HH:MM)")
    channel_pref: list[str] = Field(["toast", "voice"], alias="channelPref", description="Preferred notification channels")
    locale: str = Field("ja-JP", description="User locale")


class DegradationEvent(BaseModel):
    """
    Degradation event payload
    Sent when posture degrades below threshold
    """
    model_config = ConfigDict(
        populate_by_name=True,
        json_schema_extra={
            "example": {
                "event_id": "uuid-dedup-123",
                "ts": 1739552345000,
                "user_id": "firebase-uid-abc",
                "score": {
                    "now": 64,
                    "drop5min": -13,
                    "baselineP10": 71
                },
                "metrics_now": {
                    "neckAngle": 26.4,
                    "shoulderDiff": 2.1,
                    "backCurve": 0.18,
                    "pelvisTilt": 16.0,
                    "sittingMins": 72
                },
                "metrics_prev": {
                    "neckAngle": 18.2,
                    "shoulderDiff": 0.8,
                    "backCurve": 0.12,
                    "pelvisTilt": 11.0,
                    "sittingMins": 60
                },
                "context": {
                    "timeOfDay": "afternoon",
                    "meeting": True,
                    "device": "laptop",
                    "lighting": "ok"
                },
                "prefs": {
                    "quietHours": "22:00-07:00",
                    "channelPref": ["toast", "voice"],
                    "locale": "ja-JP"
                }
            }
        }
    )

    event_id: str = Field(..., description="UUID for deduplication")
    ts: int = Field(..., description="Timestamp in milliseconds")
    user_id: str = Field(..., description="Firebase UID")
    score: EventScore = Field(..., description="Score information")
    metrics_now: EventMetrics = Field(..., description="Current metrics")
    metrics_prev: EventMetrics = Field(..., description="Previous metrics (for comparison)")
    context: EventContext = Field(..., description="Context information")
    prefs: EventPrefs = Field(..., description="User preferences")
