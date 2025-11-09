"""
Habit Tracker Service
Tracks daily habit completion, streaks, and sends reminders
"""
from typing import Dict, List, Optional, Any
from datetime import datetime, timedelta, date
from pydantic import BaseModel, Field
from enum import Enum
import structlog

logger = structlog.get_logger()


class HabitFrequency(str, Enum):
    DAILY = "daily"
    WEEKLY = "weekly"
    WORKDAYS = "workdays"  # Monday-Friday


class HabitCategory(str, Enum):
    ERGONOMIC = "ergonomic"  # Setup adjustments
    EXERCISE = "exercise"  # Stretches, exercises
    BREAK = "break"  # Taking breaks
    AWARENESS = "awareness"  # Mindfulness, posture checks


class Habit(BaseModel):
    """Individual habit to track"""
    habit_id: str
    user_id: str
    name: str
    description: str
    category: HabitCategory
    frequency: HabitFrequency
    target_days_per_week: int = 7  # For daily habits
    created_at: datetime = Field(default_factory=datetime.utcnow)

    # Tracking metrics
    current_streak: int = 0  # Consecutive days/weeks completed
    longest_streak: int = 0
    total_completions: int = 0
    last_completed_date: Optional[date] = None

    # Reminder settings
    reminder_enabled: bool = True
    reminder_time: str = "09:00"  # HH:MM format

    # Linked to improvement plan (optional)
    plan_id: Optional[str] = None
    action_id: Optional[str] = None

    # Status
    active: bool = True

    class Config:
        json_encoders = {
            date: lambda v: v.isoformat() if v else None,
            datetime: lambda v: v.isoformat() if v else None
        }


class HabitCompletion(BaseModel):
    """Record of a single habit completion"""
    completion_id: str
    habit_id: str
    user_id: str
    completed_at: datetime = Field(default_factory=datetime.utcnow)
    completion_date: date
    notes: Optional[str] = None
    photo_url: Optional[str] = None  # For verification photos

    class Config:
        json_encoders = {
            date: lambda v: v.isoformat() if v else None,
            datetime: lambda v: v.isoformat() if v else None
        }


class HabitStats(BaseModel):
    """Statistics for a habit"""
    habit_id: str
    completion_rate_7days: float  # 0.0 - 1.0
    completion_rate_30days: float
    current_streak: int
    longest_streak: int
    total_completions: int
    last_7_days: List[bool]  # [True, False, True, ...] for last 7 days
    next_reminder: Optional[datetime] = None


class HabitTracker:
    """
    Tracks user habits and manages streaks
    """

    def __init__(self, firebase_service):
        self.firebase = firebase_service

    async def create_habit(
        self,
        uid: str,
        name: str,
        description: str,
        category: HabitCategory,
        frequency: HabitFrequency = HabitFrequency.DAILY,
        reminder_time: str = "09:00",
        plan_id: Optional[str] = None,
        action_id: Optional[str] = None
    ) -> Habit:
        """
        Create a new habit to track

        Args:
            uid: User ID
            name: Habit name (e.g., "Take hourly breaks")
            description: Detailed description
            category: Habit category
            frequency: How often to complete
            reminder_time: Time for daily reminder (HH:MM)
            plan_id: Optional improvement plan ID
            action_id: Optional action item ID
        """
        from uuid import uuid4

        habit = Habit(
            habit_id=f"habit_{uuid4().hex[:12]}",
            user_id=uid,
            name=name,
            description=description,
            category=category,
            frequency=frequency,
            reminder_time=reminder_time,
            plan_id=plan_id,
            action_id=action_id,
            target_days_per_week=7 if frequency == HabitFrequency.DAILY else 5 if frequency == HabitFrequency.WORKDAYS else 3
        )

        # Save to Firestore
        try:
            habit_ref = self.firebase.db.collection('users').document(uid).collection('habits').document(habit.habit_id)
            habit_data = habit.model_dump()
            # Convert datetime objects to ISO strings for Firestore
            if 'created_at' in habit_data and isinstance(habit_data['created_at'], datetime):
                habit_data['created_at'] = habit_data['created_at'].isoformat()
            if 'last_completed_date' in habit_data and isinstance(habit_data['last_completed_date'], date):
                habit_data['last_completed_date'] = habit_data['last_completed_date'].isoformat()
            habit_ref.set(habit_data)
            logger.info("Habit created", habit_id=habit.habit_id, user_id=uid)
            return habit

        except Exception as e:
            logger.error("Error creating habit", error=str(e), user_id=uid)
            raise

    async def track_completion(
        self,
        uid: str,
        habit_id: str,
        completion_date: Optional[date] = None,
        notes: Optional[str] = None,
        photo_url: Optional[str] = None
    ) -> HabitCompletion:
        """
        Record a habit completion

        Args:
            uid: User ID
            habit_id: Habit ID
            completion_date: Date of completion (defaults to today)
            notes: Optional notes
            photo_url: Optional verification photo URL
        """
        from uuid import uuid4

        if completion_date is None:
            completion_date = date.today()

        completion = HabitCompletion(
            completion_id=f"comp_{uuid4().hex[:12]}",
            habit_id=habit_id,
            user_id=uid,
            completion_date=completion_date,
            notes=notes,
            photo_url=photo_url
        )

        try:
            # Save completion (convert dates to ISO strings for Firestore)
            comp_ref = self.firebase.db.collection('users').document(uid).collection('habit_completions').document(completion.completion_id)
            comp_data = completion.model_dump()
            # Convert date to ISO string
            if isinstance(comp_data.get('completion_date'), date):
                comp_data['completion_date'] = comp_data['completion_date'].isoformat()
            comp_ref.set(comp_data)

            # Update habit streak
            await self._update_habit_streak(uid, habit_id, completion_date)

            logger.info("Habit completion tracked", habit_id=habit_id, user_id=uid, date=completion_date)
            return completion

        except Exception as e:
            logger.error("Error tracking completion", error=str(e), user_id=uid, habit_id=habit_id)
            raise

    async def _update_habit_streak(self, uid: str, habit_id: str, completion_date: date):
        """Update habit streak after a completion"""
        try:
            habit_ref = self.firebase.db.collection('users').document(uid).collection('habits').document(habit_id)
            habit_doc = habit_ref.get()

            if not habit_doc.exists:
                return

            habit_data = habit_doc.to_dict()
            last_completed = habit_data.get('last_completed_date')
            current_streak = habit_data.get('current_streak', 0)
            longest_streak = habit_data.get('longest_streak', 0)
            total_completions = habit_data.get('total_completions', 0)

            # Convert last_completed to date if it's a string
            if isinstance(last_completed, str):
                last_completed = datetime.fromisoformat(last_completed).date()

            # Calculate new streak
            new_streak = current_streak
            if last_completed is None:
                # First completion
                new_streak = 1
            elif completion_date == last_completed:
                # Already completed today, don't increment
                new_streak = current_streak
            elif completion_date == last_completed + timedelta(days=1):
                # Consecutive day
                new_streak = current_streak + 1
            else:
                # Streak broken
                new_streak = 1

            # Update longest streak
            new_longest = max(longest_streak, new_streak)

            # Update habit
            habit_ref.update({
                'current_streak': new_streak,
                'longest_streak': new_longest,
                'total_completions': total_completions + 1,
                'last_completed_date': completion_date.isoformat()
            })

            logger.info("Habit streak updated", habit_id=habit_id, new_streak=new_streak)

        except Exception as e:
            logger.error("Error updating habit streak", error=str(e), habit_id=habit_id)

    async def get_habit_stats(self, uid: str, habit_id: str) -> Optional[HabitStats]:
        """Get statistics for a habit"""
        try:
            # Get habit
            habit_ref = self.firebase.db.collection('users').document(uid).collection('habits').document(habit_id)
            habit_doc = habit_ref.get()

            if not habit_doc.exists:
                return None

            habit_data = habit_doc.to_dict()

            # Get completions for last 30 days
            cutoff_30 = date.today() - timedelta(days=30)
            completions_ref = self.firebase.db.collection('users').document(uid).collection('habit_completions')
            query = completions_ref.where('habit_id', '==', habit_id).where('completion_date', '>=', cutoff_30.isoformat())
            completion_docs = list(query.stream())

            completion_dates = set()
            for doc in completion_docs:
                comp_data = doc.to_dict()
                comp_date = comp_data.get('completion_date')
                if isinstance(comp_date, str):
                    comp_date = datetime.fromisoformat(comp_date).date()
                completion_dates.add(comp_date)

            # Calculate completion rates
            days_30 = 30
            days_7 = 7
            completed_30 = len([d for d in completion_dates if d >= cutoff_30])
            completed_7 = len([d for d in completion_dates if d >= date.today() - timedelta(days=7)])

            completion_rate_30 = completed_30 / days_30
            completion_rate_7 = completed_7 / days_7

            # Build last 7 days boolean array
            last_7_days = []
            for i in range(6, -1, -1):  # 6 days ago to today
                check_date = date.today() - timedelta(days=i)
                last_7_days.append(check_date in completion_dates)

            # Calculate next reminder
            next_reminder = None
            if habit_data.get('reminder_enabled', True):
                reminder_time_str = habit_data.get('reminder_time', '09:00')
                hour, minute = map(int, reminder_time_str.split(':'))
                next_reminder_date = date.today() + timedelta(days=1)
                next_reminder = datetime.combine(next_reminder_date, datetime.min.time().replace(hour=hour, minute=minute))

            return HabitStats(
                habit_id=habit_id,
                completion_rate_7days=completion_rate_7,
                completion_rate_30days=completion_rate_30,
                current_streak=habit_data.get('current_streak', 0),
                longest_streak=habit_data.get('longest_streak', 0),
                total_completions=habit_data.get('total_completions', 0),
                last_7_days=last_7_days,
                next_reminder=next_reminder
            )

        except Exception as e:
            logger.error("Error getting habit stats", error=str(e), habit_id=habit_id)
            return None

    async def get_user_habits(self, uid: str, active_only: bool = True) -> List[Habit]:
        """Get all habits for a user"""
        try:
            habits_ref = self.firebase.db.collection('users').document(uid).collection('habits')

            if active_only:
                query = habits_ref.where('active', '==', True).order_by('created_at', direction='DESCENDING')
            else:
                query = habits_ref.order_by('created_at', direction='DESCENDING')

            habit_docs = list(query.stream())
            habits = [Habit(**doc.to_dict()) for doc in habit_docs]

            return habits

        except Exception as e:
            logger.error("Error getting user habits", error=str(e), user_id=uid)
            return []

    async def get_habits_for_plan(self, uid: str, plan_id: str) -> List[Habit]:
        """Get all habits linked to an improvement plan"""
        try:
            habits_ref = self.firebase.db.collection('users').document(uid).collection('habits')
            query = habits_ref.where('plan_id', '==', plan_id).where('active', '==', True)
            habit_docs = list(query.stream())
            habits = [Habit(**doc.to_dict()) for doc in habit_docs]

            return habits

        except Exception as e:
            logger.error("Error getting plan habits", error=str(e), plan_id=plan_id)
            return []

    async def delete_habit(self, uid: str, habit_id: str):
        """Soft delete a habit (mark as inactive)"""
        try:
            habit_ref = self.firebase.db.collection('users').document(uid).collection('habits').document(habit_id)
            habit_ref.update({'active': False})
            logger.info("Habit deleted", habit_id=habit_id)

        except Exception as e:
            logger.error("Error deleting habit", error=str(e), habit_id=habit_id)

    async def get_daily_habit_summary(self, uid: str) -> Dict[str, Any]:
        """Get summary of habits for today"""
        try:
            habits = await self.get_user_habits(uid, active_only=True)
            today = date.today()

            # Get today's completions
            completions_ref = self.firebase.db.collection('users').document(uid).collection('habit_completions')
            query = completions_ref.where('completion_date', '==', today.isoformat())
            completion_docs = list(query.stream())
            completed_habit_ids = {doc.to_dict()['habit_id'] for doc in completion_docs}

            # Categorize habits
            completed = []
            pending = []

            for habit in habits:
                if habit.habit_id in completed_habit_ids:
                    completed.append(habit)
                else:
                    # Check if habit is due today based on frequency
                    if self._is_habit_due_today(habit, today):
                        pending.append(habit)

            completion_rate = len(completed) / len(habits) if habits else 0.0

            return {
                'date': today.isoformat(),
                'total_habits': len(habits),
                'completed': len(completed),
                'pending': len(pending),
                'completion_rate': completion_rate,
                'completed_habits': completed,
                'pending_habits': pending
            }

        except Exception as e:
            logger.error("Error getting daily habit summary", error=str(e), user_id=uid)
            return {
                'date': date.today().isoformat(),
                'total_habits': 0,
                'completed': 0,
                'pending': 0,
                'completion_rate': 0.0,
                'completed_habits': [],
                'pending_habits': []
            }

    def _is_habit_due_today(self, habit: Habit, today: date) -> bool:
        """Check if a habit is due today based on frequency"""
        if habit.frequency == HabitFrequency.DAILY:
            return True
        elif habit.frequency == HabitFrequency.WORKDAYS:
            # Monday = 0, Sunday = 6
            return today.weekday() < 5
        elif habit.frequency == HabitFrequency.WEEKLY:
            # Due once per week (e.g., every Monday)
            return today.weekday() == 0
        return False

    async def create_habits_from_plan(self, uid: str, plan_id: str) -> List[Habit]:
        """
        Automatically create habits from an improvement plan's action items

        Args:
            uid: User ID
            plan_id: Improvement plan ID
        """
        try:
            # Get the improvement plan
            plan_ref = self.firebase.db.collection('users').document(uid).collection('improvement_plans').document(plan_id)
            plan_doc = plan_ref.get()

            if not plan_doc.exists:
                logger.warning("Plan not found", plan_id=plan_id)
                return []

            plan_data = plan_doc.to_dict()
            action_items = plan_data.get('action_items', [])

            created_habits = []

            for action in action_items:
                # Determine if this action should be a habit
                category_str = action.get('category', 'awareness')
                if category_str in ['habit', 'exercise', 'awareness']:
                    # Convert category
                    category_map = {
                        'habit': HabitCategory.AWARENESS,
                        'exercise': HabitCategory.EXERCISE,
                        'awareness': HabitCategory.AWARENESS,
                        'ergonomic_setup': HabitCategory.ERGONOMIC
                    }
                    category = category_map.get(category_str, HabitCategory.AWARENESS)

                    # Create habit
                    habit = await self.create_habit(
                        uid=uid,
                        name=action['title'],
                        description=action['description'],
                        category=category,
                        frequency=HabitFrequency.DAILY,
                        plan_id=plan_id,
                        action_id=action['id']
                    )
                    created_habits.append(habit)

            logger.info("Created habits from plan", plan_id=plan_id, count=len(created_habits))
            return created_habits

        except Exception as e:
            logger.error("Error creating habits from plan", error=str(e), plan_id=plan_id)
            return []
