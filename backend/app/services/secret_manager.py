"""
Secret Manager service for securely retrieving secrets
"""
from google.cloud import secretmanager
import structlog

logger = structlog.get_logger()


class SecretManagerService:
    """Service for retrieving secrets from Google Cloud Secret Manager"""

    def __init__(self, project_id: str):
        self.project_id = project_id
        self.client = secretmanager.SecretManagerServiceClient()

    def get_secret(self, secret_id: str, version: str = "latest") -> str:
        """
        Retrieve a secret from Secret Manager

        Args:
            secret_id: The ID of the secret (e.g., 'gemini-api-key')
            version: The version of the secret (default: 'latest')

        Returns:
            The secret value as a string

        Raises:
            Exception: If the secret cannot be retrieved
        """
        try:
            name = f"projects/{self.project_id}/secrets/{secret_id}/versions/{version}"
            response = self.client.access_secret_version(request={"name": name})
            payload = response.payload.data.decode('UTF-8')

            logger.info("Secret retrieved successfully", secret_id=secret_id)
            return payload
        except Exception as e:
            logger.error("Failed to retrieve secret",
                        secret_id=secret_id,
                        error=str(e))
            raise Exception(f"Failed to retrieve secret {secret_id}: {str(e)}")
