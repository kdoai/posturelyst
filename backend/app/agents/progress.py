"""
Progress Analysis Agent
Generates weekly/monthly progress reports for users
"""
from typing import Dict, List, Optional, Any
from datetime import datetime, timedelta
from pydantic import BaseModel, Field
from collections import Counter


class ProgressReport(BaseModel):
    """Weekly or monthly progress report"""
    report_id: str = Field(..., description="Unique report identifier")
    period_type: str = Field(..., description="weekly or monthly")
    start_date: str = Field(..., description="YYYY-MM-DD")
    end_date: str = Field(..., description="YYYY-MM-DD")

    # Score improvements
    avg_score_improvement: float = Field(..., description="Average score change from previous period")
    current_avg_score: float = Field(..., description="Current period average score")
    previous_avg_score: float = Field(..., description="Previous period average score")

    # Best and worst
    best_metric: str = Field(..., description="Most improved metric")
    worst_metric: str = Field(..., description="Least improved or worsening metric")

    # Streaks and achievements
    streak_days: int = Field(0, description="Consecutive days meeting goal")
    milestones: List[str] = Field(default_factory=list, description="Milestones achieved")

    # Next goals
    next_goal: str = Field(..., description="Recommended next goal")

    # Personalized message
    personalized_message: str = Field(..., description="AI-generated encouraging message")

    # Detailed metrics
    metric_changes: Dict[str, float] = Field(default_factory=dict, description="Change by metric")

    # Activity summary
    total_alerts: int = Field(0, description="Total alerts received")
    most_common_cause: Optional[str] = Field(None, description="Most frequent issue")
    improvement_areas: List[str] = Field(default_factory=list, description="Areas showing improvement")
    focus_areas: List[str] = Field(default_factory=list, description="Areas needing attention")

    # Generated timestamp
    generated_at: datetime = Field(default_factory=datetime.utcnow)


class ProgressAgent:
    """
    Generates progress reports and milestone tracking
    """

    def __init__(self, firebase_service):
        self.firebase = firebase_service

    async def generate_weekly_report(self, uid: str) -> ProgressReport:
        """
        Generate weekly progress report comparing this week to last week
        """
        # Define this week and last week
        today = datetime.utcnow().date()
        this_week_start = today - timedelta(days=today.weekday())  # Monday
        this_week_end = today

        last_week_start = this_week_start - timedelta(days=7)
        last_week_end = this_week_start - timedelta(days=1)

        # Fetch data for both periods
        this_week_stats = await self._get_period_stats(uid, this_week_start, this_week_end)
        last_week_stats = await self._get_period_stats(uid, last_week_start, last_week_end)

        # Calculate improvements
        score_improvement = this_week_stats['avg_score'] - last_week_stats['avg_score']

        # Identify best and worst metrics
        metric_changes = self._calculate_metric_changes(this_week_stats, last_week_stats)
        best_metric = self._find_best_metric(metric_changes)
        worst_metric = await self._find_worst_metric(metric_changes, uid, this_week_start, this_week_end)

        # Calculate streak
        streak_days = await self._calculate_streak(uid, this_week_end)

        # Identify milestones
        milestones = self._identify_milestones(this_week_stats, last_week_stats, streak_days)

        # Determine next goal
        next_goal = self._determine_next_goal(metric_changes, worst_metric, this_week_stats)

        # Generate personalized message
        personalized_message = self._generate_message(
            score_improvement,
            best_metric,
            streak_days,
            milestones
        )

        # Categorize improvement/focus areas
        improvement_areas, focus_areas = self._categorize_areas(metric_changes)

        # Most common cause
        most_common_cause = await self._get_most_common_cause(uid, this_week_start, this_week_end)

        report_id = f"weekly_{uid}_{this_week_start.isoformat()}"

        return ProgressReport(
            report_id=report_id,
            period_type="weekly",
            start_date=this_week_start.isoformat(),
            end_date=this_week_end.isoformat(),
            avg_score_improvement=score_improvement,
            current_avg_score=this_week_stats['avg_score'],
            previous_avg_score=last_week_stats['avg_score'],
            best_metric=best_metric,
            worst_metric=worst_metric,
            streak_days=streak_days,
            milestones=milestones,
            next_goal=next_goal,
            personalized_message=personalized_message,
            metric_changes=metric_changes,
            total_alerts=this_week_stats['total_alerts'],
            most_common_cause=most_common_cause,
            improvement_areas=improvement_areas,
            focus_areas=focus_areas
        )

    async def _get_period_stats(self, uid: str, start_date, end_date) -> Dict[str, Any]:
        """Get aggregated stats for a period"""
        try:
            # Fetch daily stats
            stats_ref = self.firebase.db.collection('users').document(uid).collection('stats_daily')

            # Convert dates to strings for querying
            start_str = start_date.isoformat()
            end_str = end_date.isoformat()

            query = stats_ref.where('date', '>=', start_str).where('date', '<=', end_str)
            docs = list(query.stream())

            if not docs:
                return {
                    'avg_score': 70.0,
                    'total_alerts': 0,
                    'days_active': 0,
                    'metrics': {}
                }

            # Aggregate data
            total_score = 0
            total_alerts = 0
            days_active = len(docs)

            # Aggregate metrics
            metrics_sum = {}
            metrics_count = {}

            for doc in docs:
                data = doc.to_dict()

                # Score
                if 'avg_score' in data:
                    total_score += data['avg_score']

                # Alerts
                if 'alert_count' in data:
                    total_alerts += data['alert_count']

                # Metrics (if available)
                if 'avg_metrics' in data:
                    for metric, value in data['avg_metrics'].items():
                        if metric not in metrics_sum:
                            metrics_sum[metric] = 0
                            metrics_count[metric] = 0
                        metrics_sum[metric] += value
                        metrics_count[metric] += 1

            # Calculate averages
            avg_score = total_score / days_active if days_active > 0 else 70.0

            avg_metrics = {}
            for metric in metrics_sum:
                avg_metrics[metric] = metrics_sum[metric] / metrics_count[metric]

            return {
                'avg_score': avg_score,
                'total_alerts': total_alerts,
                'days_active': days_active,
                'metrics': avg_metrics
            }

        except Exception as e:
            print(f"[ProgressAgent] Error getting period stats: {e}")
            return {
                'avg_score': 70.0,
                'total_alerts': 0,
                'days_active': 0,
                'metrics': {}
            }

    def _calculate_metric_changes(self, current_stats: Dict, previous_stats: Dict) -> Dict[str, float]:
        """Calculate change for each metric"""
        changes = {}

        current_metrics = current_stats.get('metrics', {})
        previous_metrics = previous_stats.get('metrics', {})

        for metric in current_metrics:
            if metric in previous_metrics:
                # Calculate improvement (some metrics: lower is better, some: higher is better)
                if metric == 'neckAngle':
                    # For neck angle: higher is better (less forward head)
                    changes[metric] = current_metrics[metric] - previous_metrics[metric]
                elif metric == 'shoulderTilt':
                    # For shoulder tilt: lower absolute value is better (less asymmetry)
                    current_abs = abs(current_metrics[metric])
                    previous_abs = abs(previous_metrics[metric])
                    changes[metric] = previous_abs - current_abs  # Improvement if decreased
                elif metric in ['headPitch', 'headYaw', 'headRoll']:
                    # For head angles: closer to 0 is better
                    current_abs = abs(current_metrics[metric])
                    previous_abs = abs(previous_metrics[metric])
                    changes[metric] = previous_abs - current_abs
                else:
                    changes[metric] = current_metrics[metric] - previous_metrics[metric]

        return changes

    def _find_best_metric(self, metric_changes: Dict[str, float]) -> str:
        """Find the most improved metric"""
        if not metric_changes:
            return "No metric data available"

        best_metric = max(metric_changes.items(), key=lambda x: x[1])

        metric_names = {
            'neckAngle': 'neck angle',
            'shoulderTilt': 'shoulder symmetry',
            'headPitch': 'head pitch',
            'headYaw': 'head yaw',
            'headRoll': 'head tilt'
        }

        metric_name = metric_names.get(best_metric[0], best_metric[0])
        change = best_metric[1]

        if change > 0:
            return f"{metric_name} improved by {abs(change):.1f}°"
        else:
            return f"{metric_name} (minimal change)"

    async def _find_worst_metric(self, metric_changes: Dict[str, float], uid: str, start_date, end_date) -> str:
        """Find the metric needing most attention"""
        if not metric_changes:
            # Fallback: check most common cause
            most_common = await self._get_most_common_cause(uid, start_date, end_date)
            if most_common:
                return f"{most_common} (most frequent issue)"
            return "No specific area identified"

        worst_metric = min(metric_changes.items(), key=lambda x: x[1])

        metric_names = {
            'neckAngle': 'neck angle',
            'shoulderTilt': 'shoulder symmetry',
            'headPitch': 'looking down tendency',
            'headYaw': 'head rotation',
            'headRoll': 'head tilt'
        }

        metric_name = metric_names.get(worst_metric[0], worst_metric[0])
        change = worst_metric[1]

        if change < -1:
            return f"{metric_name} worsened by {abs(change):.1f}°"
        elif change < 1:
            return f"{metric_name} (needs improvement)"
        else:
            return f"{metric_name} (stable)"

    async def _calculate_streak(self, uid: str, end_date) -> int:
        """Calculate consecutive days meeting goals"""
        try:
            # Check last 30 days
            start_date = end_date - timedelta(days=30)

            stats_ref = self.firebase.db.collection('users').document(uid).collection('stats_daily')
            query = stats_ref.where('date', '>=', start_date.isoformat()).where('date', '<=', end_date.isoformat()).order_by('date', direction='DESCENDING')

            docs = list(query.stream())

            streak = 0
            for doc in docs:
                data = doc.to_dict()
                avg_score = data.get('avg_score', 0)

                # Goal: average score >= 80
                if avg_score >= 80:
                    streak += 1
                else:
                    break  # Streak broken

            return streak

        except Exception as e:
            print(f"[ProgressAgent] Error calculating streak: {e}")
            return 0

    def _identify_milestones(self, current_stats: Dict, previous_stats: Dict, streak_days: int) -> List[str]:
        """Identify milestones achieved"""
        milestones = []

        current_score = current_stats['avg_score']
        previous_score = previous_stats['avg_score']

        # Score milestones
        if current_score >= 85 and previous_score < 85:
            milestones.append("🎉 First time averaging 85+ score!")

        if current_score >= 90 and previous_score < 90:
            milestones.append("⭐ Excellent! Reached 90+ average score!")

        # Improvement milestones
        improvement = current_score - previous_score
        if improvement >= 10:
            milestones.append(f"📈 Huge improvement: +{improvement:.1f} points!")
        elif improvement >= 5:
            milestones.append(f"📈 Great progress: +{improvement:.1f} points!")

        # Streak milestones
        if streak_days >= 7:
            milestones.append(f"🔥 {streak_days}-day streak!")

        if streak_days >= 14:
            milestones.append("💪 Two weeks of consistent performance!")

        # Alert reduction
        current_alerts = current_stats['total_alerts']
        previous_alerts = previous_stats['total_alerts']

        if previous_alerts > 0 and current_alerts < previous_alerts * 0.7:
            reduction_pct = int((1 - current_alerts / previous_alerts) * 100)
            milestones.append(f"✨ Alerts reduced by {reduction_pct}%!")

        return milestones

    def _determine_next_goal(self, metric_changes: Dict[str, float], worst_metric: str, current_stats: Dict) -> str:
        """Determine the next recommended goal"""
        current_score = current_stats['avg_score']

        # If score is low, general improvement goal
        if current_score < 75:
            return "Goal: Reach average score of 75+ (focus on basic posture awareness)"

        if current_score < 85:
            return "Goal: Reach average score of 85+ (refine posture habits)"

        # If score is good, focus on specific metric
        if worst_metric and 'worsened' in worst_metric or 'needs improvement' in worst_metric:
            metric_part = worst_metric.split('(')[0].strip()
            return f"Goal: Improve {metric_part} consistency"

        # If doing well overall
        if current_score >= 90:
            return "Goal: Maintain 90+ score for two weeks straight"

        return "Goal: Reduce total alerts by 30%"

    def _generate_message(
        self,
        score_improvement: float,
        best_metric: str,
        streak_days: int,
        milestones: List[str]
    ) -> str:
        """Generate encouraging personalized message"""
        message_parts = []

        # Opening based on improvement
        if score_improvement > 5:
            message_parts.append(f"Excellent progress! Your posture score improved by {score_improvement:.1f} points this week.")
        elif score_improvement > 0:
            message_parts.append(f"Good work! You improved by {score_improvement:.1f} points this week.")
        elif score_improvement > -3:
            message_parts.append("You maintained steady performance this week.")
        else:
            message_parts.append("This week was challenging, but every day is a new opportunity to improve.")

        # Best metric
        if best_metric and "improved" in best_metric:
            message_parts.append(f"Your {best_metric.split('improved')[0].strip()} showed great improvement.")

        # Streak
        if streak_days >= 3:
            message_parts.append(f"You're on a {streak_days}-day streak - keep it up!")

        # Encouragement
        if score_improvement >= 0:
            message_parts.append("Continue your great habits and you'll see even more progress.")
        else:
            message_parts.append("Small adjustments to your workstation setup can make a big difference. Check the recommendations below.")

        return " ".join(message_parts)

    def _categorize_areas(self, metric_changes: Dict[str, float]) -> tuple[List[str], List[str]]:
        """Categorize metrics into improvement and focus areas"""
        improvement_areas = []
        focus_areas = []

        metric_names = {
            'neckAngle': 'Neck posture',
            'shoulderTilt': 'Shoulder symmetry',
            'headPitch': 'Head position',
            'headYaw': 'Head rotation',
            'headRoll': 'Head tilt'
        }

        for metric, change in metric_changes.items():
            name = metric_names.get(metric, metric)

            if change > 2:
                improvement_areas.append(name)
            elif change < -2:
                focus_areas.append(name)

        return improvement_areas, focus_areas

    async def _get_most_common_cause(self, uid: str, start_date, end_date) -> Optional[str]:
        """Get most frequent cause during period"""
        try:
            alerts_ref = self.firebase.db.collection('users').document(uid).collection('alerts')

            start_dt = datetime.combine(start_date, datetime.min.time())
            end_dt = datetime.combine(end_date, datetime.max.time())

            query = alerts_ref.where('created_at', '>=', start_dt).where('created_at', '<=', end_dt)
            docs = list(query.stream())

            if not docs:
                return None

            causes = [doc.to_dict().get('cause') for doc in docs if doc.to_dict().get('cause')]

            if not causes:
                return None

            most_common = Counter(causes).most_common(1)[0][0]

            cause_names = {
                'forward_head': 'Forward head posture',
                'looking_down': 'Looking down',
                'asymmetry': 'Asymmetry',
                'slouch': 'Slouching',
                'prolonged_sitting': 'Prolonged sitting'
            }

            return cause_names.get(most_common, most_common)

        except Exception as e:
            print(f"[ProgressAgent] Error getting most common cause: {e}")
            return None

    async def save_report(self, uid: str, report: ProgressReport):
        """Save report to Firestore"""
        try:
            report_ref = self.firebase.db.collection('users').document(uid).collection('weekly_reports').document(report.report_id)

            report_ref.set(report.model_dump())

            print(f"[ProgressAgent] Saved weekly report for {uid}: {report.report_id}")

        except Exception as e:
            print(f"[ProgressAgent] Error saving report: {e}")

    async def get_latest_report(self, uid: str) -> Optional[ProgressReport]:
        """Get most recent report"""
        try:
            reports_ref = self.firebase.db.collection('users').document(uid).collection('weekly_reports')
            query = reports_ref.order_by('generated_at', direction='DESCENDING').limit(1)

            docs = list(query.stream())

            if not docs:
                return None

            data = docs[0].to_dict()
            return ProgressReport(**data)

        except Exception as e:
            print(f"[ProgressAgent] Error fetching latest report: {e}")
            return None
