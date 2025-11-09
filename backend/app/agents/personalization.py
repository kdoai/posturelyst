"""
Personalization Agent
Analyzes user's historical data to create personalized profiles for better feedback
"""
from typing import Dict, List, Optional, Any
from datetime import datetime, timedelta, timezone
from pydantic import BaseModel, Field
from collections import Counter


class UserProfile(BaseModel):
    """User's personalized posture profile based on historical data"""
    # Top 3 most frequent causes
    dominant_causes: List[str] = Field(default_factory=list, description="Top 3 frequent causes")

    # Time of day risk analysis (0.0-1.0 where 1.0 = highest risk)
    time_of_day_risk: Dict[str, float] = Field(
        default_factory=dict,
        description="Risk score by time period: morning, afternoon, evening, night"
    )

    # Recipes that worked well (rating >= 4)
    effective_recipes: List[str] = Field(default_factory=list, description="Recipe IDs with good feedback")

    # Recipes that didn't work (rating <= 2)
    ineffective_recipes: List[str] = Field(default_factory=list, description="Recipe IDs with poor feedback")

    # Known asymmetry patterns (upper body only - chest and above)
    posture_asymmetry: Optional[str] = Field(None, description="e.g., 'left_shoulder_lower', 'head_tilts_right'")

    # Weekly improvement rate (-1.0 to 1.0)
    improvement_rate: float = Field(0.0, description="Weekly score improvement rate")

    # Average sitting time per session
    avg_sitting_mins: float = Field(0.0, description="Average continuous sitting time")

    # Most problematic metric (upper body only)
    worst_metric: Optional[str] = Field(None, description="e.g., 'neckAngle', 'shoulderTilt', 'headPitch'")

    # Device-specific patterns
    device_issues: Dict[str, str] = Field(
        default_factory=dict,
        description="Device type -> common issue mapping"
    )

    # Last analysis timestamp
    analyzed_at: datetime = Field(default_factory=datetime.utcnow)

    # Data quality indicators
    data_points_analyzed: int = Field(0, description="Number of alerts analyzed")
    days_of_data: int = Field(0, description="Days of historical data available")


class PersonalizationAgent:
    """
    Analyzes user's past 7 days of data to extract personalization insights
    CONSTRAINT: Only analyzes upper body metrics (chest and above - no hip/pelvis data from camera)
    """

    def __init__(self, firebase_service):
        self.firebase = firebase_service
        self.lookback_days = 7  # Analyze past week

    async def get_user_profile(self, uid: str) -> UserProfile:
        """
        Generate or retrieve cached user profile
        Caches for 24 hours to reduce Firestore reads
        """
        try:
            # Check if we have a recent cached profile
            cached_profile = await self._get_cached_profile(uid)
            if cached_profile:
                return cached_profile

            # Generate new profile
            profile = await self._analyze_user_history(uid)

            # Cache for 24 hours
            await self._cache_profile(uid, profile)

            return profile

        except Exception as e:
            print(f"[PersonalizationAgent] Error getting profile for {uid}: {e}")
            # Return empty profile on error
            return UserProfile()

    async def _get_cached_profile(self, uid: str) -> Optional[UserProfile]:
        """Check if we have a cached profile less than 24 hours old"""
        try:
            profile_ref = self.firebase.db.collection('users').document(uid).collection('user_profile').document('current')
            profile_doc = profile_ref.get()

            if not profile_doc.exists:
                return None

            profile_data = profile_doc.to_dict()
            analyzed_at = profile_data.get('analyzed_at')

            if not analyzed_at:
                return None

            # Check if less than 24 hours old
            if isinstance(analyzed_at, str):
                analyzed_at = datetime.fromisoformat(analyzed_at.replace('Z', '+00:00'))

            # Ensure analyzed_at is timezone-aware
            if analyzed_at.tzinfo is None:
                analyzed_at = analyzed_at.replace(tzinfo=timezone.utc)

            age_hours = (datetime.now(timezone.utc) - analyzed_at).total_seconds() / 3600

            if age_hours < 24:
                return UserProfile(**profile_data)

            return None

        except Exception as e:
            print(f"[PersonalizationAgent] Error reading cached profile: {e}")
            return None

    async def _cache_profile(self, uid: str, profile: UserProfile):
        """Cache profile to Firestore"""
        try:
            profile_ref = self.firebase.db.collection('users').document(uid).collection('user_profile').document('current')
            profile_ref.set(profile.model_dump())
        except Exception as e:
            print(f"[PersonalizationAgent] Error caching profile: {e}")

    async def _analyze_user_history(self, uid: str) -> UserProfile:
        """Analyze past 7 days of alerts, feedback, and daily stats"""
        cutoff_date = datetime.now(timezone.utc) - timedelta(days=self.lookback_days)

        # Fetch alerts from past 7 days
        alerts = await self._fetch_recent_alerts(uid, cutoff_date)

        # Fetch feedback from past 7 days
        feedbacks = await self._fetch_recent_feedback(uid, cutoff_date)

        # Fetch daily stats
        daily_stats = await self._fetch_daily_stats(uid, cutoff_date)

        # Analyze causes
        dominant_causes = self._analyze_causes(alerts)

        # Analyze time of day patterns
        time_risk = self._analyze_time_patterns(alerts)

        # Analyze recipe effectiveness
        effective_recipes, ineffective_recipes = self._analyze_recipe_effectiveness(alerts, feedbacks)

        # Analyze asymmetry patterns (UPPER BODY ONLY)
        asymmetry = self._analyze_asymmetry(alerts)

        # Calculate improvement rate
        improvement_rate = self._calculate_improvement_rate(daily_stats)

        # Analyze sitting patterns
        avg_sitting = self._analyze_sitting_time(alerts)

        # Find worst metric (UPPER BODY ONLY)
        worst_metric = self._find_worst_metric(alerts)

        # Device-specific issues
        device_issues = self._analyze_device_patterns(alerts)

        return UserProfile(
            dominant_causes=dominant_causes,
            time_of_day_risk=time_risk,
            effective_recipes=effective_recipes,
            ineffective_recipes=ineffective_recipes,
            posture_asymmetry=asymmetry,
            improvement_rate=improvement_rate,
            avg_sitting_mins=avg_sitting,
            worst_metric=worst_metric,
            device_issues=device_issues,
            data_points_analyzed=len(alerts),
            days_of_data=self.lookback_days
        )

    async def _fetch_recent_alerts(self, uid: str, cutoff_date: datetime) -> List[Dict[str, Any]]:
        """Fetch alerts from past N days"""
        try:
            alerts_ref = self.firebase.db.collection('users').document(uid).collection('alerts')
            query = alerts_ref.where('created_at', '>=', cutoff_date).where('status', '==', 'ready')
            docs = query.stream()

            alerts = []
            for doc in docs:
                data = doc.to_dict()
                data['id'] = doc.id
                alerts.append(data)

            return alerts
        except Exception as e:
            print(f"[PersonalizationAgent] Error fetching alerts: {e}")
            return []

    async def _fetch_recent_feedback(self, uid: str, cutoff_date: datetime) -> List[Dict[str, Any]]:
        """Fetch feedback from past N days"""
        try:
            feedback_ref = self.firebase.db.collection('users').document(uid).collection('feedback')
            query = feedback_ref.where('opened_at', '>=', cutoff_date)
            docs = query.stream()

            feedbacks = []
            for doc in docs:
                data = doc.to_dict()
                data['id'] = doc.id
                feedbacks.append(data)

            return feedbacks
        except Exception as e:
            print(f"[PersonalizationAgent] Error fetching feedback: {e}")
            return []

    async def _fetch_daily_stats(self, uid: str, cutoff_date: datetime) -> List[Dict[str, Any]]:
        """Fetch daily stats"""
        try:
            stats_ref = self.firebase.db.collection('users').document(uid).collection('stats_daily')
            query = stats_ref.where('date', '>=', cutoff_date.strftime('%Y-%m-%d'))
            docs = query.stream()

            stats = []
            for doc in docs:
                data = doc.to_dict()
                data['id'] = doc.id
                stats.append(data)

            return sorted(stats, key=lambda x: x.get('date', ''))
        except Exception as e:
            print(f"[PersonalizationAgent] Error fetching daily stats: {e}")
            return []

    def _analyze_causes(self, alerts: List[Dict]) -> List[str]:
        """Find top 3 most frequent causes"""
        if not alerts:
            return []

        causes = [alert.get('cause') for alert in alerts if alert.get('cause') and alert.get('cause') != 'unknown']

        if not causes:
            return []

        # Count frequency
        cause_counts = Counter(causes)

        # Return top 3
        return [cause for cause, _ in cause_counts.most_common(3)]

    def _analyze_time_patterns(self, alerts: List[Dict]) -> Dict[str, float]:
        """Calculate risk score by time of day"""
        if not alerts:
            return {}

        time_buckets = {'morning': 0, 'afternoon': 0, 'evening': 0, 'night': 0}
        total_by_time = {'morning': 0, 'afternoon': 0, 'evening': 0, 'night': 0}

        for alert in alerts:
            created_at = alert.get('created_at')
            if not created_at:
                continue

            if isinstance(created_at, str):
                try:
                    created_at = datetime.fromisoformat(created_at.replace('Z', '+00:00'))
                except:
                    continue

            hour = created_at.hour

            # Categorize time of day
            if 5 <= hour < 12:
                time_period = 'morning'
            elif 12 <= hour < 17:
                time_period = 'afternoon'
            elif 17 <= hour < 22:
                time_period = 'evening'
            else:
                time_period = 'night'

            time_buckets[time_period] += 1

        # Calculate risk scores (normalized)
        total_alerts = len(alerts)
        if total_alerts == 0:
            return {}

        return {
            period: count / total_alerts
            for period, count in time_buckets.items()
            if count > 0
        }

    def _analyze_recipe_effectiveness(self, alerts: List[Dict], feedbacks: List[Dict]) -> tuple[List[str], List[str]]:
        """
        Determine which recipes worked well and which didn't
        Returns: (effective_recipes, ineffective_recipes)
        """
        if not feedbacks:
            return ([], [])

        # Create mapping of job_id -> feedback
        feedback_map = {fb.get('job_id'): fb for fb in feedbacks if fb.get('job_id')}

        recipe_ratings = {}  # recipe_id -> list of ratings

        for alert in alerts:
            job_id = alert.get('job_id')
            plans = alert.get('plan', [])

            if not job_id or job_id not in feedback_map:
                continue

            feedback = feedback_map[job_id]
            rating = feedback.get('helpful_rating')

            if rating is None:
                continue

            # Record rating for each recipe in the plan
            for plan_item in plans:
                recipe_id = plan_item.get('id') if isinstance(plan_item, dict) else plan_item
                if recipe_id:
                    if recipe_id not in recipe_ratings:
                        recipe_ratings[recipe_id] = []
                    recipe_ratings[recipe_id].append(rating)

        # Calculate average ratings
        effective = []
        ineffective = []

        for recipe_id, ratings in recipe_ratings.items():
            avg_rating = sum(ratings) / len(ratings)

            if avg_rating >= 4.0:
                effective.append(recipe_id)
            elif avg_rating <= 2.0:
                ineffective.append(recipe_id)

        return (effective, ineffective)

    def _analyze_asymmetry(self, alerts: List[Dict]) -> Optional[str]:
        """
        Detect consistent asymmetry patterns
        CONSTRAINT: Upper body only (shoulder tilt, head tilt)
        """
        if len(alerts) < 3:
            return None

        # Count directional patterns
        left_shoulder_lower = 0
        right_shoulder_lower = 0
        head_tilts_left = 0
        head_tilts_right = 0

        for alert in alerts:
            cause = alert.get('cause', '')
            evidence = alert.get('evidence', '').lower()

            # Check for shoulder asymmetry
            if 'asymmetry' in cause or 'shoulder' in evidence:
                if 'left' in evidence and 'lower' in evidence:
                    left_shoulder_lower += 1
                elif 'right' in evidence and 'lower' in evidence:
                    right_shoulder_lower += 1

            # Check for head tilt patterns
            if 'head_tilt' in evidence or 'tilt' in evidence:
                if 'left' in evidence:
                    head_tilts_left += 1
                elif 'right' in evidence:
                    head_tilts_right += 1

        # Determine dominant pattern (need at least 3 occurrences)
        if left_shoulder_lower >= 3:
            return 'left_shoulder_lower'
        elif right_shoulder_lower >= 3:
            return 'right_shoulder_lower'
        elif head_tilts_left >= 3:
            return 'head_tilts_left'
        elif head_tilts_right >= 3:
            return 'head_tilts_right'

        return None

    def _calculate_improvement_rate(self, daily_stats: List[Dict]) -> float:
        """
        Calculate weekly improvement rate
        Returns value between -1.0 and 1.0
        """
        if len(daily_stats) < 3:
            return 0.0

        # Get average scores for first half vs second half
        mid_point = len(daily_stats) // 2

        first_half = daily_stats[:mid_point]
        second_half = daily_stats[mid_point:]

        first_avg = self._get_avg_score(first_half)
        second_avg = self._get_avg_score(second_half)

        if first_avg == 0:
            return 0.0

        # Calculate improvement rate (normalized to -1.0 to 1.0 range)
        improvement = (second_avg - first_avg) / 100.0  # Normalize by max score

        return max(-1.0, min(1.0, improvement))

    def _get_avg_score(self, stats: List[Dict]) -> float:
        """Get average score from daily stats"""
        if not stats:
            return 0.0

        scores = [s.get('avg_score', 0) for s in stats if 'avg_score' in s]

        if not scores:
            return 0.0

        return sum(scores) / len(scores)

    def _analyze_sitting_time(self, alerts: List[Dict]) -> float:
        """Calculate average sitting time when alerts are triggered"""
        if not alerts:
            return 0.0

        sitting_times = []

        for alert in alerts:
            evidence = alert.get('evidence', '')
            # Try to extract sitting time from evidence
            # Format: "sitting +72 min" or similar
            if 'sitting' in evidence.lower():
                import re
                match = re.search(r'sitting[^\d]*(\d+)\s*min', evidence.lower())
                if match:
                    sitting_times.append(int(match.group(1)))

        if not sitting_times:
            return 0.0

        return sum(sitting_times) / len(sitting_times)

    def _find_worst_metric(self, alerts: List[Dict]) -> Optional[str]:
        """
        Find the most problematic metric
        CONSTRAINT: Upper body only (neckAngle, shoulderTilt, headPitch, headYaw, headRoll)
        """
        if not alerts:
            return None

        metric_mentions = Counter()

        for alert in alerts:
            evidence = alert.get('evidence', '').lower()

            # Count metric mentions in evidence
            if 'neck' in evidence or 'neck_angle' in evidence:
                metric_mentions['neckAngle'] += 1
            if 'shoulder' in evidence:
                metric_mentions['shoulderTilt'] += 1
            if 'pitch' in evidence or 'looking_down' in evidence:
                metric_mentions['headPitch'] += 1
            if 'yaw' in evidence or 'looking_left' in evidence or 'looking_right' in evidence:
                metric_mentions['headYaw'] += 1
            if 'roll' in evidence or 'tilt' in evidence:
                metric_mentions['headRoll'] += 1

        if not metric_mentions:
            return None

        # Return most common
        return metric_mentions.most_common(1)[0][0]

    def _analyze_device_patterns(self, alerts: List[Dict]) -> Dict[str, str]:
        """Identify device-specific posture issues"""
        device_causes = {}

        for alert in alerts:
            # Note: Current event model doesn't include device info in alerts
            # This would need to be added to event data or stored separately
            # For now, return empty dict
            pass

        return device_causes
