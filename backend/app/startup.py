"""Shared startup logic for API and worker services."""
from __future__ import annotations

import logging
import warnings
from typing import Optional

from app.config import settings
from app.services.firebase_service import FirebaseService
from app.services.secret_manager import SecretManagerService

_initialized = False


async def initialize_runtime(logger: Optional[object] = None) -> None:
    """Ensure secrets and Firebase are ready for downstream services."""
    global _initialized
    if _initialized:
        return

    warnings.filterwarnings('ignore', message='.*non-text parts in the response.*')
    logging.getLogger('google.genai').setLevel(logging.ERROR)

    secret_manager = SecretManagerService(settings.gcp_project_id)
    gemini_api_key = secret_manager.get_secret(settings.gemini_api_key_secret)
    object.__setattr__(settings, 'gemini_api_key', gemini_api_key)

    if logger:
        logger.info("Gemini API Key retrieved from Secret Manager")

    FirebaseService()
    if logger:
        logger.info("Firebase initialized")

    _initialized = True

