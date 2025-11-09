"""Pub/Sub push handler router for worker service."""
import base64
import json

import structlog
from fastapi import APIRouter, HTTPException, Request, Depends

from app.api.events import process_event_background
from app.middleware.pubsub_auth import verify_pubsub_auth
from app.models.events import DegradationEvent

logger = structlog.get_logger()
router = APIRouter(dependencies=[Depends(verify_pubsub_auth)])


@router.post("/v1/events/degradation/push", status_code=200, include_in_schema=False)
async def handle_degradation_pubsub(request: Request):
    """Process Pub/Sub push messages in the isolated worker service."""
    envelope = await request.json()
    if not envelope or 'message' not in envelope:
        raise HTTPException(status_code=400, detail="Invalid Pub/Sub message format")

    message = envelope['message']
    data = message.get('data')
    if not data:
        raise HTTPException(status_code=400, detail="Missing message data")

    try:
        payload = json.loads(base64.b64decode(data).decode('utf-8'))
        job_id = payload['job_id']
        user_id = payload['user_id']
        event_payload = payload['event']
    except (KeyError, ValueError, json.JSONDecodeError) as exc:
        logger.error("Failed to decode Pub/Sub payload", error=str(exc))
        raise HTTPException(status_code=400, detail="Malformed Pub/Sub payload")

    logger.info(
        "Received Pub/Sub push message",
        job_id=job_id,
        user_id=user_id,
        message_id=message.get('messageId'),
    )

    event = DegradationEvent(**event_payload)
    user = {"uid": user_id}

    await process_event_background(event, user, job_id)

    return {
        "status": "processed",
        "job_id": job_id,
    }
