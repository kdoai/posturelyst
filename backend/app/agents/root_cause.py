"""
Root Cause Diagnosis Agent
Analyzes patterns across multiple degradation events to identify environmental/ergonomic root causes
"""
from typing import Dict, List, Optional, Any
from datetime import datetime, timedelta, timezone
from pydantic import BaseModel, Field
from collections import Counter
from google.cloud.firestore_v1.base_query import FieldFilter


class RootCauseAnalysis(BaseModel):
    """Root cause diagnosis result"""
    primary_root_cause: str = Field(..., description="e.g., monitor_too_low, chair_too_high")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence level")
    evidence: str = Field(..., description="Evidence supporting this diagnosis")
    recommendation: str = Field(..., description="Specific ergonomic adjustment recommendation")
    ergonomic_checklist: List[str] = Field(default_factory=list, description="Checklist for user")
    affected_metrics: List[str] = Field(default_factory=list, description="Metrics showing the pattern")
    frequency: int = Field(..., description="How many times this pattern occurred")
    days_observed: int = Field(..., description="Over how many days")
    triggered_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class RootCauseAgent:
    """
    Detects environmental/ergonomic root causes by analyzing patterns across multiple alerts
    Triggers when same cause occurs frequently (3+ days or 5+ times in a week)
    """

    def __init__(self, firebase_service):
        self.firebase = firebase_service
        self.lookback_days = 7

        # Thresholds for triggering root cause analysis
        self.min_occurrences = 5  # Minimum 5 alerts of same cause
        self.min_days = 3  # Or 3+ consecutive days

    async def should_analyze(self, uid: str, current_cause: str) -> bool:
        """
        Check if we should perform root cause analysis
        Returns True if same cause has occurred frequently enough
        """
        try:
            cutoff_date = datetime.now(timezone.utc) - timedelta(days=self.lookback_days)

            # Fetch recent alerts with this cause
            alerts_ref = self.firebase.db.collection('users').document(uid).collection('alerts')
            query = alerts_ref.where(filter=FieldFilter('created_at', '>=', cutoff_date)).where(filter=FieldFilter('cause', '==', current_cause))
            docs = list(query.stream())

            if len(docs) < self.min_occurrences:
                return False

            # Check if occurred on multiple days
            dates = set()
            for doc in docs:
                data = doc.to_dict()
                created_at = data.get('created_at')
                if created_at:
                    if isinstance(created_at, str):
                        created_at = datetime.fromisoformat(created_at.replace('Z', '+00:00'))
                    dates.add(created_at.date())

            return len(dates) >= self.min_days

        except Exception as e:
            print(f"[RootCauseAgent] Error checking if should analyze: {e}")
            return False

    async def analyze(self, uid: str, current_cause: str) -> Optional[RootCauseAnalysis]:
        """
        Perform root cause analysis for a specific cause
        Returns analysis if pattern is detected, None otherwise
        """
        try:
            cutoff_date = datetime.now(timezone.utc) - timedelta(days=self.lookback_days)

            # Fetch all recent alerts with this cause
            alerts_ref = self.firebase.db.collection('users').document(uid).collection('alerts')
            query = alerts_ref.where(filter=FieldFilter('created_at', '>=', cutoff_date)).where(filter=FieldFilter('cause', '==', current_cause))
            docs = query.stream()

            alerts = []
            for doc in docs:
                data = doc.to_dict()
                data['id'] = doc.id
                alerts.append(data)

            if len(alerts) < self.min_occurrences:
                return None

            # Analyze patterns based on cause type
            if current_cause == 'forward_head':
                return self._analyze_forward_head_pattern(alerts)
            elif current_cause == 'looking_down':
                return self._analyze_looking_down_pattern(alerts)
            elif current_cause == 'asymmetry':
                return self._analyze_asymmetry_pattern(alerts)
            elif current_cause == 'slouch':
                return self._analyze_slouch_pattern(alerts)
            elif current_cause == 'prolonged_sitting':
                return self._analyze_prolonged_sitting_pattern(alerts)
            else:
                return None

        except Exception as e:
            print(f"[RootCauseAgent] Error during analysis: {e}")
            return None

    def _analyze_forward_head_pattern(self, alerts: List[Dict]) -> Optional[RootCauseAnalysis]:
        """
        Analyze forward_head alerts to determine if monitor height or distance is the issue
        """
        # Extract evidence from alerts
        avg_neck_deviation = self._extract_metric_average(alerts, 'neck')
        avg_head_pitch = self._extract_metric_average(alerts, 'pitch')

        # Determine root cause based on patterns
        if avg_head_pitch and avg_head_pitch > 15:
            # Consistently looking down → Monitor too low
            return RootCauseAnalysis(
                primary_root_cause="monitor_too_low",
                confidence=0.85,
                evidence=f"Forward head posture occurred {len(alerts)} times over {self._count_days(alerts)} days. Average head pitch: {avg_head_pitch:.1f}° (looking down). This strongly indicates monitor is below eye level.",
                recommendation="Raise your monitor so the top of the screen is at or slightly below eye level. Ideal distance: 50-70cm from eyes.",
                ergonomic_checklist=[
                    "Top of monitor should be at eye level",
                    "Screen distance: 50-70cm (arm's length)",
                    "Screen tilted slightly upward (10-20°)",
                    "Consider using monitor stand or laptop riser"
                ],
                affected_metrics=["neckAngle", "headPitch"],
                frequency=len(alerts),
                days_observed=self._count_days(alerts)
            )
        elif avg_neck_deviation and avg_neck_deviation > 8:
            # Neck protruding forward but not looking down → Monitor too far or too close
            return RootCauseAnalysis(
                primary_root_cause="monitor_distance_incorrect",
                confidence=0.75,
                evidence=f"Forward head posture occurred {len(alerts)} times over {self._count_days(alerts)} days. Average neck angle deviation: {avg_neck_deviation:.1f}°. Head not tilted down, suggesting monitor distance issue.",
                recommendation="Adjust monitor distance to 50-70cm (arm's length). If using laptop, consider external monitor or laptop stand with external keyboard.",
                ergonomic_checklist=[
                    "Monitor should be arm's length away (50-70cm)",
                    "Use external keyboard if raising laptop",
                    "Check if you're leaning forward to see screen",
                    "Consider larger font size if straining to read"
                ],
                affected_metrics=["neckAngle"],
                frequency=len(alerts),
                days_observed=self._count_days(alerts)
            )
        else:
            return None

    def _analyze_looking_down_pattern(self, alerts: List[Dict]) -> Optional[RootCauseAnalysis]:
        """
        Analyze excessive downward gaze - usually monitor too low or reading documents on desk
        """
        avg_head_pitch = self._extract_metric_average(alerts, 'pitch')

        if not avg_head_pitch or avg_head_pitch < 15:
            return None

        return RootCauseAnalysis(
            primary_root_cause="screen_or_document_too_low",
            confidence=0.90,
            evidence=f"Excessive downward gaze detected {len(alerts)} times over {self._count_days(alerts)} days. Average downward angle: {avg_head_pitch:.1f}°. This indicates screen or reading material is positioned too low.",
            recommendation="Raise monitor/laptop to eye level. If reading documents, use document holder at screen height. Avoid looking down at phone/tablet for extended periods.",
            ergonomic_checklist=[
                "Monitor top edge at or slightly below eye level",
                "Use laptop stand + external keyboard",
                "Use document holder next to screen",
                "Take breaks from mobile device use",
                "Consider standing desk converter"
            ],
            affected_metrics=["headPitch"],
            frequency=len(alerts),
            days_observed=self._count_days(alerts)
        )

    def _analyze_asymmetry_pattern(self, alerts: List[Dict]) -> Optional[RootCauseAnalysis]:
        """
        Analyze shoulder/head asymmetry - usually due to screen position, phone use, or chair armrests
        """
        # Check for consistent directional pattern
        left_shoulder_count = 0
        right_shoulder_count = 0
        head_tilt_left = 0
        head_tilt_right = 0

        for alert in alerts:
            evidence = alert.get('evidence', '').lower()
            if 'left' in evidence and ('shoulder' in evidence or 'lower' in evidence):
                left_shoulder_count += 1
            if 'right' in evidence and ('shoulder' in evidence or 'lower' in evidence):
                right_shoulder_count += 1
            if 'left' in evidence and 'tilt' in evidence:
                head_tilt_left += 1
            if 'right' in evidence and 'tilt' in evidence:
                head_tilt_right += 1

        dominant_side = None
        if left_shoulder_count >= 3 or head_tilt_left >= 3:
            dominant_side = 'left'
        elif right_shoulder_count >= 3 or head_tilt_right >= 3:
            dominant_side = 'right'

        if not dominant_side:
            return None

        return RootCauseAnalysis(
            primary_root_cause=f"asymmetric_setup_{dominant_side}_side",
            confidence=0.80,
            evidence=f"Consistent {dominant_side}-side asymmetry detected {len(alerts)} times over {self._count_days(alerts)} days. This indicates environmental asymmetry: screen off-center, phone usage, or uneven armrests.",
            recommendation=f"Check your setup: Is your screen centered? Do you hold phone on {dominant_side} side? Are chair armrests even? Consider symmetric positioning.",
            ergonomic_checklist=[
                "Center monitor directly in front of you",
                f"Check if you favor {dominant_side} side for phone/mouse",
                "Ensure chair armrests are even height",
                "Alternate sides when using phone",
                f"Do shoulder rolls emphasizing {dominant_side} side"
            ],
            affected_metrics=["shoulderTilt", "headRoll"],
            frequency=len(alerts),
            days_observed=self._count_days(alerts)
        )

    def _analyze_slouch_pattern(self, alerts: List[Dict]) -> Optional[RootCauseAnalysis]:
        """
        Analyze slouching pattern - usually poor chair support or fatigue
        """
        # Check time-of-day pattern
        time_distribution = self._analyze_time_distribution(alerts)
        afternoon_evening = time_distribution.get('afternoon', 0) + time_distribution.get('evening', 0)
        total = sum(time_distribution.values())

        if total > 0 and afternoon_evening / total > 0.7:
            # Mostly occurs in afternoon/evening → Fatigue-related
            return RootCauseAnalysis(
                primary_root_cause="fatigue_related_slouch",
                confidence=0.75,
                evidence=f"Slouching occurred {len(alerts)} times over {self._count_days(alerts)} days, with {afternoon_evening}/{total} occurrences in afternoon/evening. This suggests fatigue-related posture degradation.",
                recommendation="Your slouching worsens as the day progresses. Take more frequent breaks in afternoon. Consider shorter work sessions with standing breaks. Check lumbar support.",
                ergonomic_checklist=[
                    "Schedule hourly 2-minute standing breaks after lunch",
                    "Do 3 shoulder rolls every 30 minutes",
                    "Check lumbar support is proper height",
                    "Consider standing desk for afternoon work",
                    "Ensure adequate sleep and hydration"
                ],
                affected_metrics=["shoulderTilt", "neckAngle"],
                frequency=len(alerts),
                days_observed=self._count_days(alerts)
            )
        else:
            # Occurs throughout day → Chair/support issue
            return RootCauseAnalysis(
                primary_root_cause="inadequate_lumbar_support",
                confidence=0.80,
                evidence=f"Slouching occurred {len(alerts)} times over {self._count_days(alerts)} days throughout the day. This indicates inadequate chair support or poor seated posture habits.",
                recommendation="Check your chair's lumbar support. Lower back should be supported by chair. Consider lumbar cushion if chair lacks support. Sit back fully in chair.",
                ergonomic_checklist=[
                    "Adjust lumbar support to fit lower back curve",
                    "Sit all the way back in chair (not on edge)",
                    "Feet flat on floor or footrest",
                    "Consider lumbar support cushion",
                    "Chair seat depth: 2-3 fingers gap behind knees"
                ],
                affected_metrics=["shoulderTilt", "neckAngle"],
                frequency=len(alerts),
                days_observed=self._count_days(alerts)
            )

    def _analyze_prolonged_sitting_pattern(self, alerts: List[Dict]) -> Optional[RootCauseAnalysis]:
        """
        Analyze prolonged sitting - check if it's habit or workflow issue
        """
        avg_sitting_time = self._extract_sitting_time_average(alerts)

        if not avg_sitting_time or avg_sitting_time < 60:
            return None

        # Check if consistently high
        if avg_sitting_time > 90:
            return RootCauseAnalysis(
                primary_root_cause="workflow_requires_movement_breaks",
                confidence=0.85,
                evidence=f"Prolonged sitting alerts triggered {len(alerts)} times over {self._count_days(alerts)} days. Average sitting time when alert triggered: {avg_sitting_time:.0f} minutes. This indicates lack of movement breaks in workflow.",
                recommendation="Integrate mandatory movement breaks into your workflow. Use Pomodoro technique (25min work, 5min break). Set standing reminders. Consider adjustable standing desk.",
                ergonomic_checklist=[
                    "Set timer for 50-minute work intervals",
                    "Stand and walk 2-3 minutes every hour",
                    "Use standing desk for 25% of work time",
                    "Schedule phone calls as walking meetings",
                    "Keep water bottle across room (forces standing)"
                ],
                affected_metrics=["sittingTime"],
                frequency=len(alerts),
                days_observed=self._count_days(alerts)
            )
        else:
            return None

    def _extract_metric_average(self, alerts: List[Dict], metric_name: str) -> Optional[float]:
        """Extract average value of a metric from evidence strings"""
        values = []

        for alert in alerts:
            evidence = alert.get('evidence', '')

            # Try to parse metric values from evidence
            import re
            if metric_name == 'neck':
                # Look for patterns like "Neck_Angle +8.2°" or "neck 26.4°"
                matches = re.findall(r'neck[^\d]*(\d+\.?\d*)', evidence.lower())
                values.extend([float(m) for m in matches])
            elif metric_name == 'pitch':
                # Look for patterns like "headPitch: 18.5°" or "pitch +12°"
                matches = re.findall(r'pitch[^\d]*[+\-]?(\d+\.?\d*)', evidence.lower())
                values.extend([float(m) for m in matches])

        return sum(values) / len(values) if values else None

    def _extract_sitting_time_average(self, alerts: List[Dict]) -> Optional[float]:
        """Extract average sitting time from evidence"""
        values = []

        for alert in alerts:
            evidence = alert.get('evidence', '')

            import re
            # Look for patterns like "sitting +72 min" or "sitting: 90 minutes"
            matches = re.findall(r'sitting[^\d]*(\d+)\s*min', evidence.lower())
            values.extend([float(m) for m in matches])

        return sum(values) / len(values) if values else None

    def _analyze_time_distribution(self, alerts: List[Dict]) -> Dict[str, int]:
        """Analyze when alerts occur (morning/afternoon/evening/night)"""
        distribution = {'morning': 0, 'afternoon': 0, 'evening': 0, 'night': 0}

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

            if 5 <= hour < 12:
                distribution['morning'] += 1
            elif 12 <= hour < 17:
                distribution['afternoon'] += 1
            elif 17 <= hour < 22:
                distribution['evening'] += 1
            else:
                distribution['night'] += 1

        return distribution

    def _count_days(self, alerts: List[Dict]) -> int:
        """Count unique days in alert list"""
        dates = set()

        for alert in alerts:
            created_at = alert.get('created_at')
            if created_at:
                if isinstance(created_at, str):
                    try:
                        created_at = datetime.fromisoformat(created_at.replace('Z', '+00:00'))
                    except:
                        continue
                dates.add(created_at.date())

        return len(dates)

    async def save_analysis(self, uid: str, analysis: RootCauseAnalysis):
        """Save root cause analysis to Firestore"""
        try:
            doc_id = f"{analysis.primary_root_cause}_{int(analysis.triggered_at.timestamp())}"

            analysis_ref = self.firebase.db.collection('users').document(uid).collection('root_cause_analysis').document(doc_id)

            analysis_ref.set(analysis.model_dump())

            print(f"[RootCauseAgent] Saved analysis for {uid}: {analysis.primary_root_cause}")

        except Exception as e:
            print(f"[RootCauseAgent] Error saving analysis: {e}")

    async def get_recent_analysis(self, uid: str, cause: str) -> Optional[RootCauseAnalysis]:
        """Get most recent analysis for a cause (if within past 7 days)"""
        try:
            cutoff_date = datetime.utcnow() - timedelta(days=7)

            analysis_ref = self.firebase.db.collection('users').document(uid).collection('root_cause_analysis')
            query = analysis_ref.where('triggered_at', '>=', cutoff_date).order_by('triggered_at', direction='DESCENDING').limit(1)

            docs = list(query.stream())

            if not docs:
                return None

            data = docs[0].to_dict()
            return RootCauseAnalysis(**data)

        except Exception as e:
            print(f"[RootCauseAgent] Error fetching recent analysis: {e}")
            return None
