"""
Before/After Comparison Tool
Visualizes improvements in posture metrics over time
"""
from typing import Dict, List, Optional, Any, Tuple
from datetime import datetime, timedelta, date
from pydantic import BaseModel, Field
import structlog

logger = structlog.get_logger()


class PeriodMetrics(BaseModel):
    """Aggregated metrics for a time period"""
    period_start: date
    period_end: date
    total_sessions: int
    total_alerts: int
    avg_score: float

    # Alert breakdown
    alert_breakdown: Dict[str, int]  # {cause: count}

    # Average metrics
    avg_neck_angle: float
    avg_shoulder_diff: float
    avg_session_duration_minutes: float

    # Posture status distribution
    status_distribution: Dict[str, int]  # {status: count}

    # Percentiles
    score_p25: float  # 25th percentile
    score_median: float
    score_p75: float  # 75th percentile


class ComparisonResult(BaseModel):
    """Comparison between two time periods"""
    comparison_id: str
    user_id: str

    # Periods
    before_period: PeriodMetrics
    after_period: PeriodMetrics

    # Improvements (delta)
    score_improvement: float  # Positive = better
    alert_reduction_pct: float  # Positive = fewer alerts

    # Key improvements
    improved_causes: List[str]  # Causes with reduced alerts
    worsened_causes: List[str]  # Causes with increased alerts

    # Statistical significance (simple check)
    is_significant: bool  # True if improvement > 10%

    # Recommendation
    summary: str

    created_at: datetime = Field(default_factory=datetime.utcnow)


class TrendPoint(BaseModel):
    """Single data point in a trend"""
    date: date
    avg_score: float
    alert_count: int
    session_count: int


class ComparisonTool:
    """
    Creates before/after comparisons to visualize improvements
    """

    def __init__(self, firebase_service):
        self.firebase = firebase_service

    async def compare_periods(
        self,
        uid: str,
        before_start: date,
        before_end: date,
        after_start: date,
        after_end: date
    ) -> Optional[ComparisonResult]:
        """
        Compare two time periods

        Args:
            uid: User ID
            before_start: Start of "before" period
            before_end: End of "before" period
            after_start: Start of "after" period
            after_end: End of "after" period
        """
        from uuid import uuid4

        try:
            # Get metrics for both periods
            before_metrics = await self._get_period_metrics(uid, before_start, before_end)
            after_metrics = await self._get_period_metrics(uid, after_start, after_end)

            if not before_metrics or not after_metrics:
                logger.warning("Insufficient data for comparison", user_id=uid)
                return None

            # Calculate improvements
            score_improvement = after_metrics.avg_score - before_metrics.avg_score

            # Alert reduction percentage
            if before_metrics.total_alerts > 0:
                alert_reduction_pct = ((before_metrics.total_alerts - after_metrics.total_alerts) / before_metrics.total_alerts) * 100
            else:
                alert_reduction_pct = 0.0

            # Identify improved/worsened causes
            improved_causes = []
            worsened_causes = []

            all_causes = set(before_metrics.alert_breakdown.keys()) | set(after_metrics.alert_breakdown.keys())
            for cause in all_causes:
                before_count = before_metrics.alert_breakdown.get(cause, 0)
                after_count = after_metrics.alert_breakdown.get(cause, 0)

                if after_count < before_count:
                    improved_causes.append(cause)
                elif after_count > before_count:
                    worsened_causes.append(cause)

            # Check significance (simple threshold)
            is_significant = abs(score_improvement) >= 10.0 or abs(alert_reduction_pct) >= 10.0

            # Generate summary
            summary = self._generate_summary(
                score_improvement,
                alert_reduction_pct,
                improved_causes,
                worsened_causes,
                is_significant
            )

            comparison = ComparisonResult(
                comparison_id=f"comp_{uuid4().hex[:12]}",
                user_id=uid,
                before_period=before_metrics,
                after_period=after_metrics,
                score_improvement=score_improvement,
                alert_reduction_pct=alert_reduction_pct,
                improved_causes=improved_causes,
                worsened_causes=worsened_causes,
                is_significant=is_significant,
                summary=summary
            )

            # Save comparison
            await self._save_comparison(uid, comparison)

            logger.info("Period comparison created",
                       user_id=uid,
                       score_improvement=score_improvement,
                       alert_reduction=alert_reduction_pct)

            return comparison

        except Exception as e:
            logger.error("Error comparing periods", error=str(e), user_id=uid)
            return None

    async def _get_period_metrics(
        self,
        uid: str,
        start_date: date,
        end_date: date
    ) -> Optional[PeriodMetrics]:
        """Aggregate metrics for a time period"""
        try:
            # Get daily stats
            stats_ref = self.firebase.db.collection('users').document(uid).collection('stats_daily')
            query = stats_ref.where('date', '>=', start_date.isoformat()).where('date', '<=', end_date.isoformat())
            stats_docs = list(query.stream())
            daily_stats = [doc.to_dict() for doc in stats_docs]

            if not daily_stats:
                return None

            # Get alerts for the period
            start_datetime = datetime.combine(start_date, datetime.min.time())
            end_datetime = datetime.combine(end_date, datetime.max.time())

            alerts_ref = self.firebase.db.collection('users').document(uid).collection('alerts')
            alerts_query = alerts_ref.where('created_at', '>=', start_datetime).where('created_at', '<=', end_datetime)
            alert_docs = list(alerts_query.stream())
            alerts = [doc.to_dict() for doc in alert_docs]

            # Calculate aggregates
            total_sessions = sum(s.get('session_count', 0) for s in daily_stats)
            total_alerts = len(alerts)

            # Average score
            avg_score = sum(s.get('avg_score', 0) for s in daily_stats) / len(daily_stats) if daily_stats else 0.0

            # Alert breakdown by cause
            alert_breakdown: Dict[str, int] = {}
            for alert in alerts:
                cause = alert.get('cause', 'unknown')
                alert_breakdown[cause] = alert_breakdown.get(cause, 0) + 1

            # Average metrics
            avg_neck_angle = sum(s.get('avg_neck_angle', 0) for s in daily_stats) / len(daily_stats) if daily_stats else 0.0
            avg_shoulder_diff = sum(s.get('avg_shoulder_diff', 0) for s in daily_stats) / len(daily_stats) if daily_stats else 0.0
            avg_session_duration = sum(s.get('total_duration_minutes', 0) for s in daily_stats) / len(daily_stats) if daily_stats else 0.0

            # Status distribution
            status_distribution: Dict[str, int] = {}
            for stat in daily_stats:
                breakdown = stat.get('status_breakdown', {})
                for status, count in breakdown.items():
                    status_distribution[status] = status_distribution.get(status, 0) + count

            # Score percentiles
            scores = sorted([s.get('avg_score', 0) for s in daily_stats])
            n = len(scores)
            score_p25 = scores[n // 4] if n > 0 else 0.0
            score_median = scores[n // 2] if n > 0 else 0.0
            score_p75 = scores[(3 * n) // 4] if n > 0 else 0.0

            return PeriodMetrics(
                period_start=start_date,
                period_end=end_date,
                total_sessions=total_sessions,
                total_alerts=total_alerts,
                avg_score=avg_score,
                alert_breakdown=alert_breakdown,
                avg_neck_angle=avg_neck_angle,
                avg_shoulder_diff=avg_shoulder_diff,
                avg_session_duration_minutes=avg_session_duration,
                status_distribution=status_distribution,
                score_p25=score_p25,
                score_median=score_median,
                score_p75=score_p75
            )

        except Exception as e:
            logger.error("Error getting period metrics", error=str(e), user_id=uid)
            return None

    def _generate_summary(
        self,
        score_improvement: float,
        alert_reduction_pct: float,
        improved_causes: List[str],
        worsened_causes: List[str],
        is_significant: bool
    ) -> str:
        """Generate human-readable summary"""
        lines = []

        # Overall assessment
        if is_significant:
            if score_improvement > 0:
                lines.append(f"✅ Great progress! Your posture score improved by {score_improvement:.1f} points.")
            else:
                lines.append(f"⚠️ Your posture score decreased by {abs(score_improvement):.1f} points.")
        else:
            lines.append("📊 Your posture metrics remained relatively stable.")

        # Alert reduction
        if alert_reduction_pct > 0:
            lines.append(f"You reduced alerts by {alert_reduction_pct:.1f}%.")
        elif alert_reduction_pct < 0:
            lines.append(f"Alerts increased by {abs(alert_reduction_pct):.1f}%.")

        # Improved causes
        if improved_causes:
            causes_str = ", ".join(improved_causes[:3])
            lines.append(f"Improvements in: {causes_str}")

        # Worsened causes
        if worsened_causes:
            causes_str = ", ".join(worsened_causes[:3])
            lines.append(f"Areas needing attention: {causes_str}")

        return " ".join(lines)

    async def _save_comparison(self, uid: str, comparison: ComparisonResult):
        """Save comparison to Firestore"""
        try:
            comp_ref = self.firebase.db.collection('users').document(uid).collection('comparisons').document(comparison.comparison_id)
            comp_ref.set(comparison.model_dump())
            logger.info("Comparison saved", comparison_id=comparison.comparison_id)

        except Exception as e:
            logger.error("Error saving comparison", error=str(e))

    async def compare_with_plan(self, uid: str, plan_id: str) -> Optional[ComparisonResult]:
        """
        Compare metrics before and after an improvement plan

        Args:
            uid: User ID
            plan_id: Improvement plan ID
        """
        try:
            # Get plan
            plan_ref = self.firebase.db.collection('users').document(uid).collection('improvement_plans').document(plan_id)
            plan_doc = plan_ref.get()

            if not plan_doc.exists:
                logger.warning("Plan not found", plan_id=plan_id)
                return None

            plan_data = plan_doc.to_dict()
            created_at = plan_data.get('created_at')
            target_date = plan_data.get('target_completion_date')

            if isinstance(created_at, str):
                created_at = datetime.fromisoformat(created_at)
            if isinstance(target_date, str):
                target_date = datetime.fromisoformat(target_date).date()

            # Before period: 2 weeks before plan creation
            before_end = created_at.date()
            before_start = before_end - timedelta(weeks=2)

            # After period: last 2 weeks (or up to target date)
            after_end = min(date.today(), target_date)
            after_start = after_end - timedelta(weeks=2)

            # Ensure periods don't overlap
            if after_start <= before_end:
                # Shift before period earlier
                before_start = before_end - timedelta(weeks=4)
                before_end = before_start + timedelta(weeks=2)

            return await self.compare_periods(
                uid=uid,
                before_start=before_start,
                before_end=before_end,
                after_start=after_start,
                after_end=after_end
            )

        except Exception as e:
            logger.error("Error comparing with plan", error=str(e), plan_id=plan_id)
            return None

    async def get_trend_data(
        self,
        uid: str,
        start_date: date,
        end_date: date,
        granularity: str = "daily"  # "daily" or "weekly"
    ) -> List[TrendPoint]:
        """
        Get trend data for charting

        Args:
            uid: User ID
            start_date: Start date
            end_date: End date
            granularity: "daily" or "weekly"
        """
        try:
            # Get daily stats
            stats_ref = self.firebase.db.collection('users').document(uid).collection('stats_daily')
            query = stats_ref.where('date', '>=', start_date.isoformat()).where('date', '<=', end_date.isoformat()).order_by('date')
            stats_docs = list(query.stream())
            daily_stats = [doc.to_dict() for doc in stats_docs]

            if granularity == "daily":
                # Return daily points
                trend_points = []
                for stat in daily_stats:
                    stat_date_str = stat.get('date')
                    if isinstance(stat_date_str, str):
                        stat_date = datetime.fromisoformat(stat_date_str).date()
                    else:
                        stat_date = stat_date_str

                    trend_points.append(TrendPoint(
                        date=stat_date,
                        avg_score=stat.get('avg_score', 0),
                        alert_count=stat.get('alert_count', 0),
                        session_count=stat.get('session_count', 0)
                    ))
                return trend_points

            elif granularity == "weekly":
                # Aggregate by week
                from collections import defaultdict
                weeks: Dict[Tuple[int, int], List[Dict]] = defaultdict(list)  # (year, week_num): [stats]

                for stat in daily_stats:
                    stat_date_str = stat.get('date')
                    if isinstance(stat_date_str, str):
                        stat_date = datetime.fromisoformat(stat_date_str).date()
                    else:
                        stat_date = stat_date_str

                    year, week_num, _ = stat_date.isocalendar()
                    weeks[(year, week_num)].append(stat)

                # Create weekly trend points
                trend_points = []
                for (year, week_num), week_stats in sorted(weeks.items()):
                    # Get the Monday of this week
                    week_start = datetime.strptime(f"{year}-W{week_num:02d}-1", "%Y-W%W-%w").date()

                    avg_score = sum(s.get('avg_score', 0) for s in week_stats) / len(week_stats)
                    alert_count = sum(s.get('alert_count', 0) for s in week_stats)
                    session_count = sum(s.get('session_count', 0) for s in week_stats)

                    trend_points.append(TrendPoint(
                        date=week_start,
                        avg_score=avg_score,
                        alert_count=alert_count,
                        session_count=session_count
                    ))

                return trend_points

            return []

        except Exception as e:
            logger.error("Error getting trend data", error=str(e), user_id=uid)
            return []

    async def get_recent_comparisons(self, uid: str, limit: int = 5) -> List[ComparisonResult]:
        """Get recent comparisons for a user"""
        try:
            comp_ref = self.firebase.db.collection('users').document(uid).collection('comparisons')
            query = comp_ref.order_by('created_at', direction='DESCENDING').limit(limit)
            comp_docs = list(query.stream())

            comparisons = [ComparisonResult(**doc.to_dict()) for doc in comp_docs]
            return comparisons

        except Exception as e:
            logger.error("Error getting recent comparisons", error=str(e), user_id=uid)
            return []

    async def get_improvement_velocity(self, uid: str, days: int = 30) -> Dict[str, float]:
        """
        Calculate improvement velocity (rate of change per day)

        Args:
            uid: User ID
            days: Number of days to analyze

        Returns:
            Dictionary with velocity metrics
        """
        try:
            end_date = date.today()
            start_date = end_date - timedelta(days=days)

            # Get trend data
            trend = await self.get_trend_data(uid, start_date, end_date, granularity="daily")

            if len(trend) < 7:
                return {
                    'score_velocity': 0.0,
                    'alert_velocity': 0.0,
                    'data_points': len(trend)
                }

            # Simple linear regression for score
            # y = mx + b, where m is the velocity
            scores = [p.avg_score for p in trend]
            alerts = [p.alert_count for p in trend]
            n = len(scores)

            # Calculate score velocity (avg change per day)
            if n >= 2:
                score_velocity = (scores[-1] - scores[0]) / (n - 1)
                alert_velocity = (alerts[-1] - alerts[0]) / (n - 1)
            else:
                score_velocity = 0.0
                alert_velocity = 0.0

            return {
                'score_velocity': score_velocity,  # Points per day
                'alert_velocity': alert_velocity,  # Alerts per day (negative = reducing)
                'data_points': n,
                'current_score': scores[-1] if scores else 0.0,
                'starting_score': scores[0] if scores else 0.0,
                'total_change': scores[-1] - scores[0] if scores else 0.0
            }

        except Exception as e:
            logger.error("Error calculating improvement velocity", error=str(e), user_id=uid)
            return {
                'score_velocity': 0.0,
                'alert_velocity': 0.0,
                'data_points': 0
            }
