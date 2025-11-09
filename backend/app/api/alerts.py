"""
Alerts API
GET /v1/alerts/{job_id}
GET /v1/alerts/recent
"""
from fastapi import APIRouter, Depends, HTTPException
from typing import Dict, Any, List
import structlog

from app.models.alerts import Alert
from app.middleware.auth import require_auth
from app.services.firebase_service import FirebaseService

logger = structlog.get_logger()
router = APIRouter()


@router.get("/{job_id}", response_model=Alert)
async def get_alert(
    job_id: str,
    user: Dict[str, Any] = Depends(require_auth)
):
    """Get alert by job_id"""
    try:
        firebase = FirebaseService()
        alert = firebase.get_alert(user['uid'], job_id)

        if not alert:
            raise HTTPException(status_code=404, detail="Alert not found")

        return alert

    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to get alert", job_id=job_id, error=str(e))
        raise HTTPException(status_code=500, detail="Internal server error")


@router.get("/recent", response_model=List[Alert])
async def get_recent_alerts(
    limit: int = 10,
    user: Dict[str, Any] = Depends(require_auth)
):
    """Get recent alerts for the user"""
    try:
        firebase = FirebaseService()
        alerts = firebase.get_recent_alerts(user['uid'], limit=limit)

        return alerts

    except Exception as e:
        logger.error("Failed to get recent alerts", error=str(e))
        raise HTTPException(status_code=500, detail="Internal server error")
