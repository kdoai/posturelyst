"""
Firebase Admin SDK service for Firestore and Authentication
Handles all Firebase operations securely
"""
import firebase_admin
from firebase_admin import credentials, firestore, auth
from google.cloud.firestore_v1.base_query import FieldFilter
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any, List
import structlog
import json
import os

from app.config import settings
from app.models.alerts import Alert, AlertStatus

logger = structlog.get_logger()


class FirebaseService:
    """Singleton service for Firebase operations"""

    _instance: Optional['FirebaseService'] = None
    _initialized: bool = False

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def __init__(self):
        if not self._initialized:
            self._initialize_firebase()
            FirebaseService._initialized = True

    def _initialize_firebase(self):
        """Initialize Firebase Admin SDK"""
        try:
            # Try to use existing app
            firebase_admin.get_app()
            logger.info("Firebase app already initialized")
        except ValueError:
            # Initialize new app - retrieve credentials from Secret Manager
            from app.services.secret_manager import SecretManagerService

            secret_manager = SecretManagerService(settings.gcp_project_id)
            firebase_creds_json = secret_manager.get_secret(settings.firebase_credentials_secret)

            # Parse JSON and create credentials
            creds_dict = json.loads(firebase_creds_json)
            cred = credentials.Certificate(creds_dict)

            firebase_admin.initialize_app(cred, {
                'projectId': settings.gcp_project_id,
            })
            logger.info("Firebase app initialized", project_id=settings.gcp_project_id)

        self.db = firestore.client()
        logger.info("Firestore client created")

    # === AUTHENTICATION ===

    def verify_id_token(self, id_token: str) -> Dict[str, Any]:
        """
        Verify Firebase ID token and return decoded claims
        Raises ValueError if token is invalid
        """
        try:
            decoded_token = auth.verify_id_token(id_token)
            logger.info("Token verified", uid=decoded_token['uid'])
            return decoded_token
        except Exception as e:
            logger.error("Token verification failed", error=str(e))
            raise ValueError(f"Invalid ID token: {str(e)}")

    def get_user_info(self, uid: str) -> Optional[Dict[str, Any]]:
        """Get user information by UID"""
        try:
            user = auth.get_user(uid)
            return {
                'uid': user.uid,
                'email': user.email,
                'display_name': user.display_name,
                'photo_url': user.photo_url,
            }
        except Exception as e:
            logger.error("Failed to get user info", uid=uid, error=str(e))
            return None

    # === ALERTS (Firestore) ===

    def save_alert(self, uid: str, alert: Alert) -> bool:
        """
        Save alert to Firestore: /users/{uid}/alerts/{job_id}
        Returns True if successful
        """
        try:
            # Set expiration time (TTL) - use UTC aware datetime
            alert.expires_at = datetime.now(timezone.utc) + timedelta(days=settings.alert_ttl_days)
            alert.updated_at = datetime.now(timezone.utc)

            # Convert to dict
            alert_dict = alert.model_dump(mode='json')

            # Save to Firestore
            doc_ref = self.db.collection('users').document(uid)\
                .collection('alerts').document(alert.job_id)
            doc_ref.set(alert_dict)

            logger.info("Alert saved", uid=uid, job_id=alert.job_id, status=alert.status)
            return True
        except Exception as e:
            logger.error("Failed to save alert", uid=uid, job_id=alert.job_id, error=str(e))
            return False

    def get_alert(self, uid: str, job_id: str) -> Optional[Alert]:
        """Get alert by job_id"""
        try:
            doc_ref = self.db.collection('users').document(uid)\
                .collection('alerts').document(job_id)
            doc = doc_ref.get()

            if doc.exists:
                return Alert(**doc.to_dict())
            return None
        except Exception as e:
            logger.error("Failed to get alert", uid=uid, job_id=job_id, error=str(e))
            return None

    def update_alert_status(self, uid: str, job_id: str, status: AlertStatus,
                           error_message: Optional[str] = None) -> bool:
        """Update alert status"""
        try:
            doc_ref = self.db.collection('users').document(uid)\
                .collection('alerts').document(job_id)

            update_data: Dict[str, Any] = {
                'status': status.value,
                'updated_at': datetime.now(timezone.utc)
            }
            if error_message:
                update_data['error_message'] = error_message

            doc_ref.update(update_data)
            logger.info("Alert status updated", uid=uid, job_id=job_id, status=status)
            return True
        except Exception as e:
            logger.error("Failed to update alert status", uid=uid, job_id=job_id, error=str(e))
            return False

    def get_recent_alerts(self, uid: str, limit: int = 10) -> List[Alert]:
        """Get recent alerts for a user"""
        try:
            alerts_ref = self.db.collection('users').document(uid).collection('alerts')
            query = alerts_ref.order_by('created_at', direction=firestore.Query.DESCENDING).limit(limit)
            docs = query.stream()

            alerts = []
            for doc in docs:
                try:
                    alerts.append(Alert(**doc.to_dict()))
                except Exception as e:
                    logger.warning("Failed to parse alert", doc_id=doc.id, error=str(e))

            return alerts
        except Exception as e:
            logger.error("Failed to get recent alerts", uid=uid, error=str(e))
            return []


    # === USER PREFERENCES ===

    def get_user_prefs(self, uid: str) -> Dict[str, Any]:
        """Get user preferences from /users/{uid}"""
        try:
            doc_ref = self.db.collection('users').document(uid)
            doc = doc_ref.get()

            if doc.exists:
                data = doc.to_dict()
                return data.get('prefs', {})
            return {}
        except Exception as e:
            logger.error("Failed to get user prefs", uid=uid, error=str(e))
            return {}

    def update_user_prefs(self, uid: str, prefs: Dict[str, Any]) -> bool:
        """Update user preferences"""
        try:
            doc_ref = self.db.collection('users').document(uid)
            doc_ref.set({'prefs': prefs}, merge=True)
            logger.info("User prefs updated", uid=uid)
            return True
        except Exception as e:
            logger.error("Failed to update user prefs", uid=uid, error=str(e))
            return False

    # === STATS (for KPIs) ===

    def save_daily_stats(self, uid: str, date_str: str, stats: Dict[str, Any]) -> bool:
        """Save daily stats: /users/{uid}/stats_daily/{yyyy-mm-dd}"""
        try:
            doc_ref = self.db.collection('users').document(uid)\
                .collection('stats_daily').document(date_str)
            doc_ref.set(stats, merge=True)
            logger.info("Daily stats saved", uid=uid, date=date_str)
            return True
        except Exception as e:
            logger.error("Failed to save daily stats", uid=uid, date=date_str, error=str(e))
            return False

    def get_daily_stats(self, uid: str, date_str: str) -> Dict[str, Any]:
        """Get daily stats"""
        try:
            doc_ref = self.db.collection('users').document(uid)\
                .collection('stats_daily').document(date_str)
            doc = doc_ref.get()

            if doc.exists:
                return doc.to_dict()
            return {}
        except Exception as e:
            logger.error("Failed to get daily stats", uid=uid, date=date_str, error=str(e))
            return {}

    # === COOLDOWN TRACKING ===

    def check_cooldown(self, uid: str, cause: str, cooldown_minutes: int) -> bool:
        """
        Check if cooldown period has passed for a specific cause
        Returns True if cooldown is active (should NOT send alert)
        """
        try:
            # Query recent alerts with same cause
            alerts_ref = self.db.collection('users').document(uid).collection('alerts')
            cutoff_time = datetime.now(timezone.utc) - timedelta(minutes=cooldown_minutes)

            query = alerts_ref\
                .where(filter=FieldFilter('cause', '==', cause))\
                .where(filter=FieldFilter('created_at', '>=', cutoff_time))\
                .limit(1)

            docs = list(query.stream())

            if docs:
                logger.info("Cooldown active", uid=uid, cause=cause)
                return True  # Cooldown is active

            return False  # No recent alert, OK to send
        except Exception as e:
            logger.error("Failed to check cooldown", uid=uid, cause=cause, error=str(e))
            return False  # On error, allow alert
