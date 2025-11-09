"""
Improvement Planner Agent
Generates personalized improvement plans based on user data and root cause analysis
"""
from typing import Dict, List, Optional, Any
from datetime import datetime, timedelta, date
from pydantic import BaseModel, Field
from enum import Enum
import google.generativeai as genai
from app.config import settings


class ActionPriority(str, Enum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class ActionCategory(str, Enum):
    ERGONOMIC_SETUP = "ergonomic_setup"
    HABIT = "habit"
    EXERCISE = "exercise"
    AWARENESS = "awareness"
    AWARENESS_TRAINING = "awareness_training"
    POSTURE_TRAINING = "posture_training"
    STRETCHING = "stretching"
    BREAK_REMINDER = "break_reminder"


class ActionItem(BaseModel):
    """Individual action item in improvement plan"""
    id: str
    title: str
    description: str
    priority: ActionPriority
    category: ActionCategory
    completed: bool = False
    due_date: Optional[date] = None
    verification_method: str  # "self_report", "metric_improvement", "photo"
    estimated_impact: str  # e.g., "30% reduction in forward head alerts"

    class Config:
        json_encoders = {
            date: lambda v: v.isoformat() if v else None
        }


class ImprovementPlan(BaseModel):
    """Personalized improvement plan"""
    plan_id: str
    user_id: str
    goal: str
    current_baseline: Dict[str, float]
    target_metrics: Dict[str, float]
    action_items: List[ActionItem]
    tracking_frequency: str  # "daily", "weekly"
    estimated_duration_weeks: int
    created_at: datetime = Field(default_factory=datetime.utcnow)
    target_completion_date: date
    status: str = "active"  # "active", "completed", "abandoned"

    class Config:
        json_encoders = {
            date: lambda v: v.isoformat() if v else None,
            datetime: lambda v: v.isoformat() if v else None
        }


class ImprovementPlanner:
    """
    Generates personalized improvement plans using AI analysis
    """

    def __init__(self, firebase_service):
        self.firebase = firebase_service
        self.model_name = settings.analysis_model

    async def generate_improvement_plan(
        self,
        uid: str,
        focus_area: Optional[str] = None,
        duration_weeks: int = 2
    ) -> ImprovementPlan:
        """
        Generate a personalized improvement plan

        Args:
            uid: User ID
            focus_area: Optional specific area to focus on (e.g., "forward_head")
            duration_weeks: Plan duration in weeks (default: 2)
        """
        from uuid import uuid4

        # Archive any existing active plans before creating a new one
        await self._archive_active_plans(uid)

        # Gather user data
        user_data = await self._gather_user_data(uid)

        # Identify primary issue
        primary_issue = focus_area or await self._identify_primary_issue(user_data)

        # Generate plan using AI
        plan_data = await self._generate_plan_with_ai(
            user_data,
            primary_issue,
            duration_weeks
        )

        # Create action items
        action_items = self._create_action_items(plan_data["actions"], primary_issue)

        # Calculate baseline and targets
        current_baseline = self._calculate_baseline(user_data, primary_issue)
        target_metrics = self._calculate_targets(current_baseline, plan_data["improvement_percentage"])

        plan = ImprovementPlan(
            plan_id=f"plan_{uuid4().hex[:12]}",
            user_id=uid,
            goal=plan_data["goal"],
            current_baseline=current_baseline,
            target_metrics=target_metrics,
            action_items=action_items,
            tracking_frequency="daily",
            estimated_duration_weeks=duration_weeks,
            target_completion_date=date.today() + timedelta(weeks=duration_weeks)
        )

        # Save to Firestore
        await self._save_plan(uid, plan)

        return plan

    async def _gather_user_data(self, uid: str) -> Dict[str, Any]:
        """Gather relevant user data for plan generation"""
        # Get recent stats (last 30 days)
        cutoff_date = datetime.utcnow() - timedelta(days=30)

        try:
            stats_ref = self.firebase.db.collection('users').document(uid).collection('stats_daily')
            # Use order_by on the same field as where to avoid needing composite index
            query = stats_ref.where('date', '>=', cutoff_date.date().isoformat()).order_by('date').limit(100)
            stats_docs = list(query.stream())
            daily_stats = [doc.to_dict() for doc in stats_docs]
        except Exception as e:
            print(f"[ImprovementPlanner] Error getting stats_daily: {e}")
            daily_stats = []

        # Get root causes
        try:
            root_causes_ref = self.firebase.db.collection('users').document(uid).collection('root_cause_analysis')
            root_causes_query = root_causes_ref.where('triggered_at', '>=', cutoff_date).order_by('triggered_at').limit(100)
            root_causes_docs = list(root_causes_query.stream())
            root_causes = [doc.to_dict() for doc in root_causes_docs]
        except Exception as e:
            print(f"[ImprovementPlanner] Error getting root_cause_analysis: {e}")
            root_causes = []

        # Get recent alerts
        try:
            alerts_ref = self.firebase.db.collection('users').document(uid).collection('alerts')
            alerts_query = alerts_ref.where('created_at', '>=', cutoff_date).order_by('created_at').limit(100)
            alert_docs = list(alerts_query.stream())
            alerts = [doc.to_dict() for doc in alert_docs]
        except Exception as e:
            print(f"[ImprovementPlanner] Error getting alerts: {e}")
            alerts = []

        return {
            "daily_stats": daily_stats,
            "root_causes": root_causes,
            "alerts": alerts
        }

    async def _identify_primary_issue(self, user_data: Dict) -> str:
        """Identify the most pressing issue to address"""
        # Count causes from alerts
        from collections import Counter
        causes = [alert.get('cause') for alert in user_data['alerts'] if alert.get('cause')]
        cause_counts = Counter(causes)

        if cause_counts:
            return cause_counts.most_common(1)[0][0]

        return "general_posture"

    async def _generate_plan_with_ai(
        self,
        user_data: Dict,
        primary_issue: str,
        duration_weeks: int
    ) -> Dict:
        """Use AI to generate improvement plan"""
        # Prepare data summary
        data_summary = self._prepare_data_summary(user_data, primary_issue)

        prompt = f"""You are a posture improvement specialist. Generate a {duration_weeks}-week improvement plan.

USER DATA SUMMARY:
{data_summary}

PRIMARY ISSUE: {primary_issue}

Generate a structured improvement plan with:
1. A clear, motivating goal statement
2. Expected improvement percentage (realistic based on data)
3. 3-5 specific action items prioritized by impact

IMPORTANT: Use ONLY these category values:
- "ergonomic_setup" - for workspace adjustments
- "habit" - for behavioral changes
- "exercise" - for physical exercises
- "awareness" - for awareness practices
- "awareness_training" - for structured awareness training
- "posture_training" - for posture-specific training
- "stretching" - for stretching exercises
- "break_reminder" - for break-related habits

Return ONLY valid JSON in this format:
{{
  "goal": "Reduce forward head posture by 50% in 2 weeks",
  "improvement_percentage": 50,
  "actions": [
    {{
      "title": "Raise monitor to eye level",
      "description": "Measure distance from eyes to top of monitor. Use books or stand to raise monitor 10-15cm.",
      "priority": "high",
      "category": "ergonomic_setup",
      "verification_method": "photo",
      "estimated_impact": "40% reduction in forward head alerts"
    }}
  ]
}}
"""

        try:
            genai.configure(api_key=settings.gemini_api_key)
            model = genai.GenerativeModel(self.model_name)
            response = model.generate_content(prompt)

            # Parse JSON
            import json
            response_text = response.text.strip()
            if response_text.startswith('```'):
                response_text = response_text.split('```')[1]
                if response_text.startswith('json'):
                    response_text = response_text[4:]
                response_text = response_text.strip()

            return json.loads(response_text)

        except Exception as e:
            print(f"[ImprovementPlanner] Error generating plan with AI: {e}")
            # Return fallback plan
            return self._get_fallback_plan(primary_issue)

    def _prepare_data_summary(self, user_data: Dict, primary_issue: str) -> str:
        """Prepare human-readable data summary"""
        lines = []

        # Stats summary
        if user_data['daily_stats']:
            avg_score = sum(s.get('avg_score', 0) for s in user_data['daily_stats']) / len(user_data['daily_stats'])
            lines.append(f"Average Score: {avg_score:.1f}")

        # Alert frequency
        if user_data['alerts']:
            from collections import Counter
            causes = [a.get('cause') for a in user_data['alerts'] if a.get('cause')]
            cause_counts = Counter(causes)
            lines.append(f"Most Common Issue: {primary_issue} ({cause_counts.get(primary_issue, 0)} times in 30 days)")

        # Root causes
        if user_data['root_causes']:
            lines.append(f"Root Causes Detected: {len(user_data['root_causes'])}")

        return "\n".join(lines)

    def _create_action_items(self, actions_data: List[Dict], primary_issue: str) -> List[ActionItem]:
        """Create ActionItem objects from AI-generated data"""
        from uuid import uuid4

        action_items = []
        for idx, action in enumerate(actions_data):
            try:
                # Validate and normalize category
                category_value = action['category']
                try:
                    category = ActionCategory(category_value)
                except ValueError:
                    # Log the invalid category and use fallback
                    print(f"[ImprovementPlanner] Invalid category '{category_value}', using fallback 'habit'")
                    category = ActionCategory.HABIT

                # Validate and normalize priority
                priority_value = action.get('priority', 'medium')
                try:
                    priority = ActionPriority(priority_value)
                except ValueError:
                    print(f"[ImprovementPlanner] Invalid priority '{priority_value}', using fallback 'medium'")
                    priority = ActionPriority.MEDIUM

                item = ActionItem(
                    id=f"action_{uuid4().hex[:8]}",
                    title=action['title'],
                    description=action['description'],
                    priority=priority,
                    category=category,
                    verification_method=action.get('verification_method', 'self_report'),
                    estimated_impact=action.get('estimated_impact', 'Improved posture'),
                    due_date=date.today() + timedelta(days=(idx + 1) * 3)  # Stagger due dates
                )
                action_items.append(item)
            except Exception as e:
                print(f"[ImprovementPlanner] Error creating action item {idx}: {e}, skipping")
                continue

        return action_items

    def _calculate_baseline(self, user_data: Dict, primary_issue: str) -> Dict[str, float]:
        """Calculate current baseline metrics"""
        baseline = {}

        # Average score
        if user_data['daily_stats']:
            baseline['avg_score'] = sum(s.get('avg_score', 0) for s in user_data['daily_stats']) / len(user_data['daily_stats'])

        # Alert frequency for primary issue
        primary_alerts = [a for a in user_data['alerts'] if a.get('cause') == primary_issue]
        days_with_data = len(user_data['daily_stats']) if user_data['daily_stats'] else 30
        baseline['alerts_per_day'] = len(primary_alerts) / days_with_data if days_with_data > 0 else 0

        return baseline

    def _calculate_targets(self, baseline: Dict[str, float], improvement_pct: int) -> Dict[str, float]:
        """Calculate target metrics based on improvement percentage"""
        targets = {}

        if 'avg_score' in baseline:
            current_score = baseline['avg_score']
            improvement = (100 - current_score) * (improvement_pct / 100)
            targets['avg_score'] = min(100, current_score + improvement)

        if 'alerts_per_day' in baseline:
            current_alerts = baseline['alerts_per_day']
            targets['alerts_per_day'] = current_alerts * (1 - improvement_pct / 100)

        return targets

    def _get_fallback_plan(self, primary_issue: str) -> Dict:
        """Return a fallback plan if AI generation fails"""
        return {
            "goal": f"Improve {primary_issue.replace('_', ' ')} posture",
            "improvement_percentage": 30,
            "actions": [
                {
                    "title": "Check your setup",
                    "description": "Review your desk ergonomics and make adjustments",
                    "priority": "high",
                    "category": "ergonomic_setup",
                    "verification_method": "self_report",
                    "estimated_impact": "Improved posture awareness"
                }
            ]
        }

    async def _archive_active_plans(self, uid: str):
        """Archive all active plans by changing their status to 'archived'"""
        try:
            plans_ref = self.firebase.db.collection('users').document(uid).collection('improvement_plans')
            active_plans_query = plans_ref.where('status', '==', 'active')
            active_plans = list(active_plans_query.stream())

            for plan_doc in active_plans:
                plan_doc.reference.update({
                    'status': 'archived',
                    'archived_at': datetime.utcnow().isoformat()
                })
                print(f"[ImprovementPlanner] Archived plan {plan_doc.id} for user {uid}")
        except Exception as e:
            print(f"[ImprovementPlanner] Error archiving plans: {e}")

    async def _save_plan(self, uid: str, plan: ImprovementPlan):
        """Save improvement plan to Firestore"""
        try:
            plan_ref = self.firebase.db.collection('users').document(uid).collection('improvement_plans').document(plan.plan_id)
            # Convert to dict and serialize dates to ISO format strings for Firestore
            plan_dict = plan.model_dump()

            # Convert date objects to ISO format strings
            if 'target_completion_date' in plan_dict and plan_dict['target_completion_date']:
                if isinstance(plan_dict['target_completion_date'], date):
                    plan_dict['target_completion_date'] = plan_dict['target_completion_date'].isoformat()

            # Convert action item due dates
            if 'action_items' in plan_dict:
                for action in plan_dict['action_items']:
                    if 'due_date' in action and action['due_date']:
                        if isinstance(action['due_date'], date):
                            action['due_date'] = action['due_date'].isoformat()

            plan_ref.set(plan_dict)
            print(f"[ImprovementPlanner] Saved plan {plan.plan_id} for user {uid}")
        except Exception as e:
            print(f"[ImprovementPlanner] Error saving plan: {e}")

    async def get_active_plan(self, uid: str) -> Optional[ImprovementPlan]:
        """Get user's active improvement plan"""
        try:
            plans_ref = self.firebase.db.collection('users').document(uid).collection('improvement_plans')
            query = plans_ref.where('status', '==', 'active').order_by('created_at', direction='DESCENDING').limit(1)
            docs = list(query.stream())

            if docs:
                data = docs[0].to_dict()
                return ImprovementPlan(**data)

            return None

        except Exception as e:
            print(f"[ImprovementPlanner] Error getting active plan: {e}")
            return None

    async def update_action_completion(self, uid: str, plan_id: str, action_id: str, completed: bool):
        """Update action item completion status"""
        try:
            plan_ref = self.firebase.db.collection('users').document(uid).collection('improvement_plans').document(plan_id)
            plan_doc = plan_ref.get()

            if plan_doc.exists:
                plan_data = plan_doc.to_dict()
                action_items = plan_data.get('action_items', [])

                # Update the specific action
                for action in action_items:
                    if action['id'] == action_id:
                        action['completed'] = completed
                        break

                # Update in Firestore
                plan_ref.update({'action_items': action_items})
                print(f"[ImprovementPlanner] Updated action {action_id} completion to {completed}")

        except Exception as e:
            print(f"[ImprovementPlanner] Error updating action completion: {e}")

    async def get_plan_history(self, uid: str, limit: int = 10) -> List[ImprovementPlan]:
        """Get user's improvement plan history (all plans, newest first)"""
        try:
            plans_ref = self.firebase.db.collection('users').document(uid).collection('improvement_plans')
            query = plans_ref.order_by('created_at', direction='DESCENDING').limit(limit)
            docs = list(query.stream())

            plans = []
            for doc in docs:
                try:
                    data = doc.to_dict()
                    plans.append(ImprovementPlan(**data))
                except Exception as e:
                    print(f"[ImprovementPlanner] Error parsing plan {doc.id}: {e}")
                    continue

            return plans

        except Exception as e:
            print(f"[ImprovementPlanner] Error getting plan history: {e}")
            return []
