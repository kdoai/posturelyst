"""
Degradation Event API
POST /v1/events/degradation
"""
import uuid
from typing import Any, Dict

import structlog
from fastapi import APIRouter, Depends, HTTPException

from app.agents.coordinator import process_degradation_event
from app.agents.root_cause import RootCauseAgent
from app.middleware.auth import require_auth
from app.middleware.rate_limit import check_rate_limit
from app.models.alerts import Alert, AlertPriority, AlertStatus, AlertVoice
from app.models.events import DegradationEvent
from app.services.firebase_service import FirebaseService
from app.services.notification_service import NotificationService
from app.services.pubsub_service import PubSubService
from app.services.tts_service import TTSService

logger = structlog.get_logger()
router = APIRouter()
pubsub_service = PubSubService()


async def check_and_analyze_root_cause(firebase: FirebaseService, uid: str, cause: str):
    """
    Check if root cause analysis should be performed and execute if needed
    Non-blocking - runs after alert processing
    """
    try:
        root_cause_agent = RootCauseAgent(firebase)

        # Check if we should analyze
        should_analyze = await root_cause_agent.should_analyze(uid, cause)

        if should_analyze:
            print(f"[RootCauseAgent] Pattern detected for {uid}, cause={cause}. Running analysis...")
            analysis = await root_cause_agent.analyze(uid, cause)

            if analysis:
                print(f"[RootCauseAgent] Root cause identified: {analysis.primary_root_cause} (confidence: {analysis.confidence:.2f})")
                await root_cause_agent.save_analysis(uid, analysis)

                # Create notification for root cause
                notification_service = NotificationService(firebase)
                await notification_service.create_root_cause_notification(
                    uid=uid,
                    root_cause_analysis=analysis.model_dump()
                )
                print(f"[RootCauseAgent] Notification created for root cause detection")
            else:
                print(f"[RootCauseAgent] No clear root cause pattern detected")
        else:
            print(f"[RootCauseAgent] Not enough data for root cause analysis yet")

    except Exception as e:
        # Don't fail alert processing if root cause analysis fails
        print(f"[RootCauseAgent] Error during root cause check: {e}")
        logger.error("Root cause analysis failed", error=str(e), uid=uid, cause=cause)


async def process_event_background(
    event: DegradationEvent,
    user: Dict[str, Any],
    job_id: str
):
    """
    Background task to process event through agent workflow
    """
    print(f"[BACKGROUND] Task started for job_id={job_id}, user_id={user['uid']}")
    logger.info("Background task started", job_id=job_id, user_id=user['uid'])

    try:
        print(f"[BACKGROUND] Initializing services for job_id={job_id}")
        firebase = FirebaseService()
        tts_service = TTSService()

        print(f"[BACKGROUND] Services initialized for job_id={job_id}")
        logger.info("Services initialized", job_id=job_id)

        # Update status to processing
        firebase.update_alert_status(user['uid'], job_id, AlertStatus.PROCESSING)
        logger.info("Status updated to PROCESSING", job_id=job_id)

        # Get user preferences from Firestore
        user_prefs = firebase.get_user_prefs(user['uid'])
        if not user_prefs:
            user_prefs = event.prefs.model_dump(by_alias=True)

        # Check cooldown for this cause (preliminary, will be checked again after analysis)
        # This is just for logging/metrics
        print(f"[BACKGROUND] Starting agent workflow for job_id={job_id}")
        logger.info("Starting agent workflow", job_id=job_id, user_id=user['uid'])

        # Process through agent workflow with personalization
        print(f"[BACKGROUND] Calling process_degradation_event for job_id={job_id}")
        intervention = await process_degradation_event(
            event_data=event.model_dump(by_alias=True),
            user_prefs=user_prefs,
            context=event.context.model_dump(by_alias=True),
            firebase_service=firebase  # Pass firebase service for personalization
        )
        print(f"[BACKGROUND] Agent workflow completed for job_id={job_id}, intervention={intervention}")

        # Check for root cause patterns (async, doesn't block alert)
        print(f"[BACKGROUND] Checking for root cause patterns for job_id={job_id}")
        await check_and_analyze_root_cause(firebase, user['uid'], intervention['cause'])

        # Check cooldown for the identified cause
        cooldown_minutes = 1  # 1 minute cooldown to prevent alert fatigue
        print(f"[BACKGROUND] Checking cooldown for job_id={job_id}, cause={intervention['cause']}")
        cooldown_active = firebase.check_cooldown(user['uid'], intervention['cause'], cooldown_minutes)
        print(f"[BACKGROUND] Cooldown check result for job_id={job_id}: cooldown_active={cooldown_active}")

        if cooldown_active:
            print(f"[BACKGROUND] Cooldown active for job_id={job_id}, skipping alert")
            logger.info("Cooldown active, skipping alert", job_id=job_id, cause=intervention['cause'])
            firebase.update_alert_status(
                user['uid'],
                job_id,
                AlertStatus.READY,
                error_message="Cooldown active for this cause"
            )
            return

        # Generate TTS audio (use message instead of voice_hint)
        print(f"[BACKGROUND] Starting TTS generation for job_id={job_id}")
        voice_url, voice_duration, voice_transcript = await tts_service.get_audio_for_cause(
            cause=intervention['cause'],
            custom_text=intervention.get('message')
        )
        print(f"[BACKGROUND] TTS generation completed for job_id={job_id}, voice_url={voice_url}, duration={voice_duration}")

        voice_data = None
        if voice_url:
            voice_data = AlertVoice(
                url=voice_url,
                lang="ja-JP",
                duration_seconds=voice_duration,
                transcript=voice_transcript
            )
            print(f"[BACKGROUND] Voice data created for job_id={job_id}")
        else:
            print(f"[BACKGROUND] No voice URL generated for job_id={job_id}")

        # Create alert
        print(f"[BACKGROUND] Creating alert for job_id={job_id}")
        alert = Alert(
            job_id=job_id,
            status=AlertStatus.READY,
            priority=AlertPriority(intervention['priority']),
            cause=intervention['cause'],
            confidence=intervention['confidence'],
            evidence=intervention['evidence'],
            message=intervention['message'],
            voice=voice_data,
            plan=intervention['plan'],
            cooldown_min=cooldown_minutes,
            variant=intervention['variant']
        )

        # Save to Firestore
        print(f"[BACKGROUND] Saving alert to Firestore for job_id={job_id}")
        firebase.save_alert(user['uid'], alert)
        print(f"[BACKGROUND] Alert saved successfully for job_id={job_id}")

        logger.info("Alert created successfully", job_id=job_id, cause=intervention['cause'])

    except Exception as e:
        print(f"[BACKGROUND ERROR] Processing failed for job_id={job_id}: {type(e).__name__}: {str(e)}")
        import traceback
        print(f"[BACKGROUND ERROR] Traceback: {traceback.format_exc()}")
        logger.error("Background processing failed", job_id=job_id, error=str(e), exc_info=True)

        # Update status to fallback
        print(f"[BACKGROUND] Creating fallback alert for job_id={job_id}")
        firebase = FirebaseService()
        firebase.update_alert_status(
            user['uid'],
            job_id,
            AlertStatus.FALLBACK,
            error_message=str(e)
        )

        # Create fallback alert
        fallback_alert = Alert(
            job_id=job_id,
            status=AlertStatus.FALLBACK,
            priority=AlertPriority.LOW,
            cause="unknown",
            confidence=0.0,
            evidence="Processing failed",
            message="Please be mindful of your posture",
            plan=[{"id": "relax_deep_breath_3cycles"}],
            cooldown_min=1,
            variant="A",
            error_message=str(e)
        )
        firebase.save_alert(user['uid'], fallback_alert)
        print(f"[BACKGROUND] Fallback alert saved for job_id={job_id}")


@router.post("/degradation", status_code=202)
async def create_degradation_event(
    event: DegradationEvent,
    user: Dict[str, Any] = Depends(require_auth)
):
    """
    Receive degradation event and enqueue via Pub/Sub for async processing
    """
    try:
        # Check rate limit
        check_rate_limit(user['uid'])

        # Generate job ID
        job_id = f"job-{uuid.uuid4().hex[:12]}"

        logger.info("Degradation event received",
                   job_id=job_id,
                   user_id=user['uid'],
                   event_id=event.event_id,
                   score=event.score.now)

        # Create placeholder alert
        firebase = FirebaseService()
        placeholder = Alert(
            job_id=job_id,
            status=AlertStatus.PENDING,
            priority=AlertPriority.MEDIUM,
            cause="pending",
            confidence=0.0,
            evidence="Processing...",
            message="Analyzing posture data...",
            plan=[]
        )
        firebase.save_alert(user['uid'], placeholder)

        # Publish to Pub/Sub for async processing
        message_id = await pubsub_service.publish_degradation_event(
            job_id=job_id,
            user_id=user['uid'],
            event=event.model_dump(),
        )
        logger.info("Published degradation event to Pub/Sub",
                    job_id=job_id,
                    message_id=message_id)

        # Return with job_id
        return {
            "accepted": True,
            "job_id": job_id,
            "status": "queued",
            "message_id": message_id,
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to create event", error=str(e), exc_info=True)
        raise HTTPException(status_code=500, detail="Internal server error")
