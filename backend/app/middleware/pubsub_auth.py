"""
OIDC verification for Pub/Sub push requests.
Ensures only the configured Pub/Sub service account can invoke the push endpoint.
"""
from typing import Optional

from fastapi import Depends, Header, HTTPException
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

from app.config import settings


async def verify_pubsub_auth(authorization: Optional[str] = Header(default=None)) -> None:
    """Validate the Authorization header attached by Pub/Sub push."""
    if not settings.pubsub_push_audience or not settings.pubsub_service_account:
        raise HTTPException(
            status_code=500,
            detail="Pub/Sub push authentication is not configured",
        )

    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")

    token = authorization.split(" ", 1)[1]

    try:
        claims = id_token.verify_oauth2_token(
            token,
            google_requests.Request(),
            audience=settings.pubsub_push_audience,
        )
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid Pub/Sub token")

    if claims.get("email") != settings.pubsub_service_account:
        raise HTTPException(status_code=403, detail="Unauthorized Pub/Sub caller")


PubSubAuth = Depends(verify_pubsub_auth)
