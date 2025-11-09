"""
Rate limiting middleware
Prevents abuse by limiting requests per user per hour
"""
from fastapi import HTTPException, status
from datetime import datetime, timedelta
from typing import Dict
import structlog

from app.config import settings

logger = structlog.get_logger()

# In-memory rate limit store (use Redis in production)
_rate_limit_store: Dict[str, list] = {}


def check_rate_limit(uid: str) -> None:
    """
    Check if user has exceeded rate limit
    Raises HTTPException if limit exceeded
    """
    now = datetime.utcnow()
    hour_ago = now - timedelta(hours=1)

    # Get user's recent requests
    if uid not in _rate_limit_store:
        _rate_limit_store[uid] = []

    # Clean old requests
    _rate_limit_store[uid] = [
        ts for ts in _rate_limit_store[uid]
        if ts > hour_ago
    ]

    # Check limit
    request_count = len(_rate_limit_store[uid])
    if request_count >= settings.rate_limit_per_hour:
        logger.warning("Rate limit exceeded", uid=uid, count=request_count)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Rate limit exceeded. Maximum {settings.rate_limit_per_hour} requests per hour."
        )

    # Add current request
    _rate_limit_store[uid].append(now)
    logger.debug("Rate limit check passed", uid=uid, count=request_count + 1)


def reset_rate_limit(uid: str) -> None:
    """Reset rate limit for a user (admin only)"""
    if uid in _rate_limit_store:
        del _rate_limit_store[uid]
        logger.info("Rate limit reset", uid=uid)
