"""
Data models for alerts
Based on Firestore /users/{uid}/alerts/{job_id}
"""
from pydantic import BaseModel, Field
from typing import Optional, Literal, List
from enum import Enum
from datetime import datetime


class AlertStatus(str, Enum):
    """Alert processing status"""
    PENDING = "pending"
    PROCESSING = "processing"
    READY = "ready"
    FALLBACK = "fallback"
    ERROR = "error"


class AlertPriority(str, Enum):
    """Alert priority level"""
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class AlertPlan(BaseModel):
    """Action plan item"""
    id: str = Field(..., description="Recipe ID (e.g., 'stretch_chin_tuck_30s')")
    title: Optional[str] = Field(None, description="Human-readable title")
    description: Optional[str] = Field(None, description="Detailed description")
    duration_seconds: Optional[int] = Field(None, description="Expected duration")


class AlertVoice(BaseModel):
    """Voice notification data"""
    url: str = Field(..., description="Signed URL to audio file")
    lang: str = Field("ja-JP", description="Language code")
    duration_seconds: Optional[float] = Field(None, description="Audio duration")
    transcript: Optional[str] = Field(None, description="Text transcript")


class Alert(BaseModel):
    """
    Alert document stored in Firestore
    Path: /users/{uid}/alerts/{job_id}
    """
    job_id: str = Field(..., description="Unique job identifier")
    status: AlertStatus = Field(AlertStatus.PENDING, description="Processing status")
    priority: AlertPriority = Field(AlertPriority.MEDIUM, description="Priority level")
    cause: str = Field(..., description="Identified cause (e.g., 'forward_head')")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence score")
    evidence: str = Field(..., description="Evidence for the cause")
    message: str = Field(..., description="User-facing message")
    voice: Optional[AlertVoice] = Field(None, description="Voice notification")
    plan: List[AlertPlan] = Field(default_factory=list, description="Action plans")
    cooldown_min: int = Field(1, description="Cooldown period in minutes")
    variant: str = Field("A", description="A/B test variant")

    created_at: datetime = Field(default_factory=datetime.utcnow, description="Creation timestamp")
    updated_at: datetime = Field(default_factory=datetime.utcnow, description="Last update timestamp")
    expires_at: Optional[datetime] = Field(None, description="Expiration timestamp (for TTL)")

    # Metadata
    processing_time_ms: Optional[float] = Field(None, description="Processing time in milliseconds")
    error_message: Optional[str] = Field(None, description="Error message if failed")

    class Config:
        use_enum_values = True
        json_schema_extra = {
            "example": {
                "job_id": "job-12345",
                "status": "ready",
                "priority": "high",
                "cause": "forward_head",
                "confidence": 0.92,
                "evidence": "Neck_Angle +8.2°, sitting +12 min",
                "message": "Your head is creeping forward. Take 30 seconds for shoulder rolls and a chin tuck.",
                "voice": {
                    "url": "https://storage.googleapis.com/.../chin-tuck-v1.mp3",
                    "lang": "ja-JP",
                    "duration_seconds": 3.5,
                    "transcript": "Roll your shoulders three times."
                },
                "plan": [
                    {"id": "stretch_chin_tuck_30s"},
                    {"id": "env_raise_monitor_3_5cm"}
                ],
                "cooldown_min": 1,
                "variant": "A"
            }
        }
