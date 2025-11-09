"""FastAPI entrypoint dedicated to Pub/Sub push processing."""
import structlog
from fastapi import FastAPI

from app.api import pubsub_worker
from app.config import settings
from app.startup import initialize_runtime


def _configure_logging() -> None:
    structlog.configure(
        processors=[
            structlog.stdlib.filter_by_level,
            structlog.stdlib.add_logger_name,
            structlog.stdlib.add_log_level,
            structlog.stdlib.PositionalArgumentsFormatter(),
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.processors.StackInfoRenderer(),
            structlog.processors.format_exc_info,
            structlog.processors.UnicodeDecoder(),
            structlog.processors.JSONRenderer(),
        ],
        wrapper_class=structlog.stdlib.BoundLogger,
        context_class=dict,
        logger_factory=structlog.stdlib.LoggerFactory(),
        cache_logger_on_first_use=True,
    )


_configure_logging()
logger = structlog.get_logger()

app = FastAPI(
    title="Posture Analysis Worker",
    description="Private worker that handles Pub/Sub push events",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
)

app.include_router(pubsub_worker.router)


@app.on_event("startup")
async def startup_event() -> None:
    """Initialize shared services before processing messages."""
    logger.info(
        "Starting Posture Analysis Worker",
        environment=settings.environment,
        project_id=settings.gcp_project_id,
    )
    await initialize_runtime(logger)


@app.get("/health")
async def health_check() -> dict[str, str]:
    return {"status": "healthy", "service": "worker"}


@app.get("/")
async def root() -> dict[str, str]:
    return {"service": "Posture Analysis Worker", "version": "1.0.0"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.worker_main:app",
        host="0.0.0.0",
        port=8080,
        log_level=settings.log_level.lower(),
    )
