"""
Notification Service
Handles creating and sending notifications for various events
"""
from typing import Dict, List, Optional, Any
from datetime import datetime
from pydantic import BaseModel, Field
from enum import Enum


class NotificationType(str, Enum):
    """Types of notifications"""
    ROOT_CAUSE_DETECTED = "root_cause_detected"
    WEEKLY_REPORT_READY = "weekly_report_ready"
    ACHIEVEMENT_UNLOCKED = "achievement_unlocked"
    MILESTONE_REACHED = "milestone_reached"
    GOAL_REMINDER = "goal_reminder"


class NotificationPriority(str, Enum):
    """Notification priority levels"""
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class Notification(BaseModel):
    """Notification model"""
    id: str = Field(..., description="Unique notification ID")
    user_id: str = Field(..., description="Target user ID")
    type: NotificationType = Field(..., description="Notification type")
    priority: NotificationPriority = Field(..., description="Priority level")

    # Content
    title: str = Field(..., description="Notification title")
    message: str = Field(..., description="Notification message")
    action_text: Optional[str] = Field(None, description="Call-to-action button text")
    action_url: Optional[str] = Field(None, description="URL to navigate to")

    # Associated data
    related_id: Optional[str] = Field(None, description="ID of related entity (e.g., root_cause_id)")
    metadata: Dict[str, Any] = Field(default_factory=dict, description="Additional metadata")

    # Status
    read: bool = Field(False, description="Has user read this notification")
    dismissed: bool = Field(False, description="Has user dismissed this notification")

    # Timestamps
    created_at: datetime = Field(default_factory=datetime.utcnow)
    expires_at: Optional[datetime] = Field(None, description="When notification should expire")


class NotificationService:
    """
    Service for creating and managing notifications
    """

    def __init__(self, firebase_service):
        self.firebase = firebase_service

    async def create_root_cause_notification(
        self,
        uid: str,
        root_cause_analysis: Dict[str, Any]
    ) -> Notification:
        """
        Create notification when root cause is detected

        Args:
            uid: User ID
            root_cause_analysis: Root cause analysis data
        """
        from uuid import uuid4

        primary_cause = root_cause_analysis.get('primary_root_cause', 'unknown')
        confidence = root_cause_analysis.get('confidence', 0.0)
        recommendation = root_cause_analysis.get('recommendation', '')

        # Format title
        cause_name = primary_cause.replace('_', ' ').title()
        title = f"Root Cause Detected: {cause_name}"

        # Format message
        confidence_pct = int(confidence * 100)
        message = f"We've identified a potential environmental issue with {confidence_pct}% confidence. {recommendation}"

        notification = Notification(
            id=f"notif_{uuid4().hex[:12]}",
            user_id=uid,
            type=NotificationType.ROOT_CAUSE_DETECTED,
            priority=NotificationPriority.HIGH,
            title=title,
            message=message,
            action_text="View Details",
            action_url=f"/root-causes/{root_cause_analysis.get('primary_root_cause')}",
            related_id=root_cause_analysis.get('primary_root_cause'),
            metadata={
                "confidence": confidence,
                "frequency": root_cause_analysis.get('frequency', 0),
                "days_observed": root_cause_analysis.get('days_observed', 0)
            }
        )

        await self.save_notification(uid, notification)

        return notification

    async def create_weekly_report_notification(
        self,
        uid: str,
        report_id: str,
        improvement: float
    ) -> Notification:
        """
        Create notification when weekly report is ready

        Args:
            uid: User ID
            report_id: Weekly report ID
            improvement: Score improvement value
        """
        from uuid import uuid4

        if improvement > 0:
            title = f"Great Week! +{improvement:.1f} Points"
            message = f"Your weekly progress report is ready. You improved by {improvement:.1f} points this week!"
        elif improvement == 0:
            title = "Weekly Report Ready"
            message = "Your weekly progress report is ready. You maintained steady performance this week."
        else:
            title = "Weekly Report Ready"
            message = f"Your weekly progress report is ready. Let's work on improving together."

        notification = Notification(
            id=f"notif_{uuid4().hex[:12]}",
            user_id=uid,
            type=NotificationType.WEEKLY_REPORT_READY,
            priority=NotificationPriority.MEDIUM,
            title=title,
            message=message,
            action_text="View Report",
            action_url="/reports/weekly",
            related_id=report_id,
            metadata={
                "improvement": improvement,
                "report_type": "weekly"
            }
        )

        await self.save_notification(uid, notification)

        return notification

    async def create_achievement_notification(
        self,
        uid: str,
        achievement_id: str,
        achievement_name: str,
        achievement_description: str
    ) -> Notification:
        """
        Create notification when user unlocks achievement

        Args:
            uid: User ID
            achievement_id: Achievement identifier
            achievement_name: Achievement name
            achievement_description: Achievement description
        """
        from uuid import uuid4

        notification = Notification(
            id=f"notif_{uuid4().hex[:12]}",
            user_id=uid,
            type=NotificationType.ACHIEVEMENT_UNLOCKED,
            priority=NotificationPriority.LOW,
            title=f"Achievement Unlocked: {achievement_name}",
            message=achievement_description,
            action_text="View Achievements",
            action_url="/achievements",
            related_id=achievement_id,
            metadata={
                "achievement_id": achievement_id
            }
        )

        await self.save_notification(uid, notification)

        return notification

    async def create_milestone_notification(
        self,
        uid: str,
        milestone: str
    ) -> Notification:
        """
        Create notification for milestone reached

        Args:
            uid: User ID
            milestone: Milestone description
        """
        from uuid import uuid4

        notification = Notification(
            id=f"notif_{uuid4().hex[:12]}",
            user_id=uid,
            type=NotificationType.MILESTONE_REACHED,
            priority=NotificationPriority.MEDIUM,
            title="Milestone Reached!",
            message=milestone,
            action_text="View Progress",
            action_url="/progress",
            related_id=None,
            metadata={
                "milestone": milestone
            }
        )

        await self.save_notification(uid, notification)

        return notification

    async def save_notification(self, uid: str, notification: Notification):
        """Save notification to Firestore"""
        try:
            notif_ref = self.firebase.db.collection('users').document(uid).collection('notifications').document(notification.id)

            notif_ref.set(notification.model_dump())

            print(f"[NotificationService] Saved notification {notification.id} for user {uid}")

        except Exception as e:
            print(f"[NotificationService] Error saving notification: {e}")

    async def get_unread_notifications(self, uid: str, limit: int = 10) -> List[Notification]:
        """Get unread notifications for user"""
        try:
            notifs_ref = self.firebase.db.collection('users').document(uid).collection('notifications')
            query = notifs_ref.where('read', '==', False).where('dismissed', '==', False).order_by('created_at', direction='DESCENDING').limit(limit)

            docs = list(query.stream())

            notifications = []
            for doc in docs:
                data = doc.to_dict()
                notifications.append(Notification(**data))

            return notifications

        except Exception as e:
            print(f"[NotificationService] Error fetching notifications: {e}")
            return []

    async def mark_as_read(self, uid: str, notification_id: str):
        """Mark notification as read"""
        try:
            notif_ref = self.firebase.db.collection('users').document(uid).collection('notifications').document(notification_id)

            notif_ref.update({'read': True})

            print(f"[NotificationService] Marked notification {notification_id} as read")

        except Exception as e:
            print(f"[NotificationService] Error marking notification as read: {e}")

    async def dismiss_notification(self, uid: str, notification_id: str):
        """Dismiss notification"""
        try:
            notif_ref = self.firebase.db.collection('users').document(uid).collection('notifications').document(notification_id)

            notif_ref.update({'dismissed': True})

            print(f"[NotificationService] Dismissed notification {notification_id}")

        except Exception as e:
            print(f"[NotificationService] Error dismissing notification: {e}")
