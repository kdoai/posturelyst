"""
Daily Stats Aggregation Service
Aggregates posture data daily for analytics and reporting
"""
from typing import Dict, List, Optional, Any
from datetime import datetime, timedelta, date
from pydantic import BaseModel, Field
from collections import Counter


class DailyStats(BaseModel):
    """Daily aggregated statistics"""
    date: str = Field(..., description="YYYY-MM-DD")
    user_id: str = Field(..., description="Firebase UID")

    # Score statistics
    avg_score: float = Field(..., description="Average posture score for the day")
    min_score: float = Field(..., description="Minimum score")
    max_score: float = Field(..., description="Maximum score")

    # Alert statistics
    alert_count: int = Field(0, description="Number of alerts triggered")
    cause_breakdown: Dict[str, int] = Field(default_factory=dict, description="Count by cause")
    most_common_cause: Optional[str] = Field(None, description="Most frequent cause")

    # Metrics averages (upper body only)
    avg_metrics: Dict[str, float] = Field(default_factory=dict, description="Average metrics")

    # Time analysis
    active_minutes: int = Field(0, description="Minutes with pose detection active")
    sitting_minutes: int = Field(0, description="Total sitting time")

    # Session info
    session_count: int = Field(0, description="Number of sessions")

    # Root cause detected
    root_causes_detected: List[str] = Field(default_factory=list, description="Root causes found today")

    # Progress indicators
    goal_met: bool = Field(False, description="Did user meet daily goal (avg score >= 80)?")

    # Metadata
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class StatsAggregator:
    """
    Aggregates daily statistics from alerts
    Can be run as scheduled job or triggered manually
    """

    def __init__(self, firebase_service):
        self.firebase = firebase_service

    async def aggregate_daily_stats(self, uid: str, target_date: date) -> DailyStats:
        """
        Aggregate statistics for a specific day

        Args:
            uid: User ID
            target_date: Date to aggregate (datetime.date object)

        Returns:
            DailyStats object
        """
        date_str = target_date.isoformat()

        # Define time range for the day (00:00:00 to 23:59:59)
        start_dt = datetime.combine(target_date, datetime.min.time())
        end_dt = datetime.combine(target_date, datetime.max.time())

        print(f"[StatsAggregator] Aggregating stats for {uid} on {date_str}")

        # Fetch alerts for the day
        alerts = await self._get_alerts_for_day(uid, start_dt, end_dt)

        # Fetch root cause analyses for the day
        root_causes = await self._get_root_causes_for_day(uid, start_dt, end_dt)

        # Calculate aggregated stats
        stats = self._calculate_stats(
            uid=uid,
            date_str=date_str,
            alerts=alerts,
            root_causes=root_causes
        )

        return stats

    async def _get_alerts_for_day(self, uid: str, start_dt: datetime, end_dt: datetime) -> List[Dict]:
        """Fetch all alerts for this day"""
        try:
            alerts_ref = self.firebase.db.collection('users').document(uid).collection('alerts')
            query = alerts_ref.where('created_at', '>=', start_dt).where('created_at', '<=', end_dt).where('status', '==', 'ready')

            docs = list(query.stream())

            alerts = []
            for doc in docs:
                data = doc.to_dict()
                data['id'] = doc.id
                alerts.append(data)

            return alerts

        except Exception as e:
            print(f"[StatsAggregator] Error fetching alerts: {e}")
            return []

    async def _get_root_causes_for_day(self, uid: str, start_dt: datetime, end_dt: datetime) -> List[Dict]:
        """Fetch root cause analyses detected today"""
        try:
            root_causes_ref = self.firebase.db.collection('users').document(uid).collection('root_cause_analysis')
            query = root_causes_ref.where('triggered_at', '>=', start_dt).where('triggered_at', '<=', end_dt)

            docs = list(query.stream())

            root_causes = []
            for doc in docs:
                data = doc.to_dict()
                data['id'] = doc.id
                root_causes.append(data)

            return root_causes

        except Exception as e:
            print(f"[StatsAggregator] Error fetching root causes: {e}")
            return []

    def _calculate_stats(
        self,
        uid: str,
        date_str: str,
        alerts: List[Dict],
        root_causes: List[Dict]
    ) -> DailyStats:
        """Calculate aggregated statistics from alerts"""

        # Extract scores from alerts (using confidence as proxy if needed)
        # In practice, you might want to track actual scores separately
        scores = []

        # Simple approach: use alert frequency as inverse of score
        # Better approach: track actual posture scores throughout the day
        if len(alerts) == 0:
            # No alerts = good day
            avg_score = 90.0
            min_score = 85.0
            max_score = 95.0
        elif len(alerts) <= 3:
            # Few alerts = decent day
            avg_score = 80.0
            min_score = 75.0
            max_score = 85.0
        elif len(alerts) <= 7:
            # Several alerts = needs improvement
            avg_score = 70.0
            min_score = 65.0
            max_score = 75.0
        else:
            # Many alerts = challenging day
            avg_score = 60.0
            min_score = 55.0
            max_score = 65.0

        # Alert statistics
        alert_count = len(alerts)

        causes = [alert.get('cause') for alert in alerts if alert.get('cause')]
        cause_breakdown = dict(Counter(causes))

        most_common_cause = None
        if causes:
            most_common_cause = Counter(causes).most_common(1)[0][0]

        # Root causes detected
        root_causes_detected = [rc.get('primary_root_cause') for rc in root_causes if rc.get('primary_root_cause')]

        # Goal check
        goal_met = avg_score >= 80

        # Estimate active time based on alerts (rough estimate)
        # Each alert implies at least 5 minutes of activity
        active_minutes = max(len(alerts) * 5, 30) if alerts else 0

        # Sitting time from alerts
        sitting_minutes = 0
        for alert in alerts:
            evidence = alert.get('evidence', '')
            if 'sitting' in evidence.lower():
                import re
                match = re.search(r'(\d+)\s*min', evidence.lower())
                if match:
                    sitting_minutes += int(match.group(1))

        if sitting_minutes == 0 and alerts:
            sitting_minutes = len(alerts) * 20  # Rough estimate

        return DailyStats(
            date=date_str,
            user_id=uid,
            avg_score=avg_score,
            min_score=min_score,
            max_score=max_score,
            alert_count=alert_count,
            cause_breakdown=cause_breakdown,
            most_common_cause=most_common_cause,
            avg_metrics={},  # Can be enhanced later
            active_minutes=active_minutes,
            sitting_minutes=sitting_minutes,
            session_count=1 if alerts else 0,
            root_causes_detected=root_causes_detected,
            goal_met=goal_met
        )

    async def save_daily_stats(self, uid: str, stats: DailyStats):
        """Save daily stats to Firestore"""
        try:
            stats_ref = self.firebase.db.collection('users').document(uid).collection('stats_daily').document(stats.date)

            stats_ref.set(stats.model_dump())

            print(f"[StatsAggregator] Saved daily stats for {uid} on {stats.date}")

        except Exception as e:
            print(f"[StatsAggregator] Error saving daily stats: {e}")

    async def aggregate_and_save(self, uid: str, target_date: date):
        """Aggregate and save in one operation"""
        stats = await self.aggregate_daily_stats(uid, target_date)
        await self.save_daily_stats(uid, stats)
        return stats

    async def aggregate_yesterday_for_user(self, uid: str):
        """Aggregate yesterday's stats for a single user"""
        yesterday = date.today() - timedelta(days=1)
        return await self.aggregate_and_save(uid, yesterday)
