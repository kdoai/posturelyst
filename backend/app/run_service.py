"""Unified entrypoint for Cloud Run services."""
from __future__ import annotations

import os
import sys

import uvicorn

from app.config import settings


def _resolve_target() -> str:
    target = os.getenv("SERVICE_TARGET", "api").strip().lower()
    if target in {"api", "worker"}:
        return target
    raise ValueError(f"Unsupported SERVICE_TARGET '{target}'")


def main() -> None:
    target = _resolve_target()
    app_path = "app.worker_main:app" if target == "worker" else "app.main:app"
    reload_enabled = settings.environment == "development" and target == "api"

    uvicorn.run(
        app_path,
        host="0.0.0.0",
        port=8080,
        log_level=settings.log_level.lower(),
        reload=reload_enabled,
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # pragma: no cover
        print(f"Failed to start service: {exc}", file=sys.stderr)
        raise

