"""
Pub/Sub service helper for publishing events
"""
from __future__ import annotations

import asyncio
import json
from typing import Any, Dict

from google.cloud import pubsub_v1

from app.config import settings


class PubSubService:
    """Publish degradation events to Pub/Sub."""

    def __init__(self) -> None:
        self._publisher = pubsub_v1.PublisherClient()
        self._topic_path = self._publisher.topic_path(
            settings.gcp_project_id,
            settings.pubsub_topic_degradation,
        )

    async def publish_degradation_event(
        self,
        *,
        job_id: str,
        user_id: str,
        event: Dict[str, Any],
    ) -> str:
        """Publish a degradation event payload and wait for acknowledgement."""
        payload = json.dumps(
            {
                "job_id": job_id,
                "user_id": user_id,
                "event": event,
            },
            ensure_ascii=False,
        ).encode("utf-8")

        future = self._publisher.publish(
            self._topic_path,
            payload,
            job_id=job_id,
            user_id=user_id,
        )

        message_id = await asyncio.wrap_future(future)
        return message_id
