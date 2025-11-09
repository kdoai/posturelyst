"""
API Endpoints for Improvement Features
Handles improvement plans, habits, and comparisons
"""
from fastapi import APIRouter, HTTPException, Query, Depends
from pydantic import BaseModel
from typing import List, Optional
from datetime import date, datetime
from app.services.firebase_service import FirebaseService
from app.agents.improvement_planner import ImprovementPlanner, ImprovementPlan, ActionItem
from app.services.action_recommender import ActionRecommender, RootCauseAction
from app.services.habit_tracker import (
    HabitTracker,
    Habit,
    HabitCompletion,
    HabitStats,
    HabitCategory,
    HabitFrequency
)
from app.services.comparison_tool import (
    ComparisonTool,
    ComparisonResult,
    TrendPoint
)

router = APIRouter(prefix="/improvements", tags=["improvements"])


# Helper function to get firebase instance
def get_firebase():
    """Get Firebase service instance"""
    return FirebaseService()


# ============================================
# Request/Response Models
# ============================================

class GeneratePlanRequest(BaseModel):
    uid: str
    focus_area: Optional[str] = None
    duration_weeks: int = 2


class UpdateActionRequest(BaseModel):
    uid: str
    plan_id: str
    action_id: str
    completed: bool


class CreateHabitRequest(BaseModel):
    uid: str
    name: str
    description: str
    category: HabitCategory
    frequency: HabitFrequency = HabitFrequency.DAILY
    reminder_time: str = "09:00"
    plan_id: Optional[str] = None
    action_id: Optional[str] = None


class TrackHabitRequest(BaseModel):
    uid: str
    habit_id: str
    completion_date: Optional[date] = None
    notes: Optional[str] = None
    photo_url: Optional[str] = None


class ComparePeriodRequest(BaseModel):
    uid: str
    before_start: date
    before_end: date
    after_start: date
    after_end: date


class GetTrendRequest(BaseModel):
    uid: str
    start_date: date
    end_date: date
    granularity: str = "daily"  # "daily" or "weekly"


# ============================================
# Improvement Plan Endpoints
# ============================================

@router.post("/plan/generate", response_model=ImprovementPlan)
async def generate_improvement_plan(
    request: GeneratePlanRequest,
    firebase: FirebaseService = Depends(get_firebase)
):
    """
    Generate a personalized improvement plan for a user

    - **uid**: User ID
    - **focus_area**: Optional specific area to focus on (e.g., "forward_head")
    - **duration_weeks**: Plan duration in weeks (default: 2)
    """
    try:
        planner = ImprovementPlanner(firebase)
        plan = await planner.generate_improvement_plan(
            uid=request.uid,
            focus_area=request.focus_area,
            duration_weeks=request.duration_weeks
        )
        return plan

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate plan: {str(e)}")


@router.get("/plan/active", response_model=Optional[ImprovementPlan])
async def get_active_plan(
    uid: str = Query(..., description="User ID"),
    firebase: FirebaseService = Depends(get_firebase)
):
    """Get the user's active improvement plan"""
    try:
        planner = ImprovementPlanner(firebase)
        plan = await planner.get_active_plan(uid)
        return plan

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get active plan: {str(e)}")


@router.get("/plan/history", response_model=List[ImprovementPlan])
async def get_plan_history(
    uid: str = Query(..., description="User ID"),
    limit: int = Query(10, description="Maximum number of plans to return"),
    firebase: FirebaseService = Depends(get_firebase)
):
    """Get the user's improvement plan history"""
    try:
        planner = ImprovementPlanner(firebase)
        plans = await planner.get_plan_history(uid, limit)
        return plans

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get plan history: {str(e)}")


@router.post("/plan/action/update")
async def update_action_completion(
    request: UpdateActionRequest,
    firebase: FirebaseService = Depends(get_firebase)
):
    """Update action item completion status"""
    try:
        planner = ImprovementPlanner(firebase)
        await planner.update_action_completion(
            uid=request.uid,
            plan_id=request.plan_id,
            action_id=request.action_id,
            completed=request.completed
        )
        return {"success": True, "message": "Action updated successfully"}

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update action: {str(e)}")


# ============================================
# Action Recommender Endpoints
# ============================================

@router.get("/actions/guide", response_model=Optional[RootCauseAction])
async def get_action_guide(
    root_cause: str = Query(..., description="Root cause identifier"),
    confidence: float = Query(0.8, description="Confidence level")
):
    """
    Get step-by-step action guide for a root cause

    - **root_cause**: The identified root cause (e.g., "monitor_too_low")
    - **confidence**: Confidence level of the detection (0.0 - 1.0)
    """
    recommender = ActionRecommender()
    guide = recommender.get_action_guide(root_cause, confidence)

    if not guide:
        raise HTTPException(status_code=404, detail=f"No action guide found for root cause: {root_cause}")

    return guide


@router.get("/actions/quick-tip")
async def get_quick_tip(
    root_cause: str = Query(..., description="Root cause identifier")
):
    """Get a quick one-line tip for immediate action"""
    recommender = ActionRecommender()
    tip = recommender.get_quick_tip(root_cause)
    return {"root_cause": root_cause, "quick_tip": tip}


@router.get("/actions/available", response_model=List[str])
async def get_available_guides():
    """Get list of all root causes with available action guides"""
    recommender = ActionRecommender()
    guides = recommender.get_all_available_guides()
    return guides


# ============================================
# Habit Tracker Endpoints
# ============================================

@router.post("/habits/create", response_model=Habit)
async def create_habit(
    request: CreateHabitRequest,
    firebase: FirebaseService = Depends(get_firebase)
):
    """
    Create a new habit to track

    - **uid**: User ID
    - **name**: Habit name (e.g., "Take hourly breaks")
    - **description**: Detailed description
    - **category**: Habit category (ergonomic, exercise, break, awareness)
    - **frequency**: How often to complete (daily, weekly, workdays)
    - **reminder_time**: Time for daily reminder (HH:MM format)
    - **plan_id**: Optional improvement plan ID
    - **action_id**: Optional action item ID
    """
    try:
        tracker = HabitTracker(firebase)
        habit = await tracker.create_habit(
            uid=request.uid,
            name=request.name,
            description=request.description,
            category=request.category,
            frequency=request.frequency,
            reminder_time=request.reminder_time,
            plan_id=request.plan_id,
            action_id=request.action_id
        )
        return habit

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create habit: {str(e)}")


@router.post("/habits/track", response_model=HabitCompletion)
async def track_habit_completion(
    request: TrackHabitRequest,
    firebase: FirebaseService = Depends(get_firebase)
):
    """
    Record a habit completion

    - **uid**: User ID
    - **habit_id**: Habit ID
    - **completion_date**: Date of completion (defaults to today)
    - **notes**: Optional notes
    - **photo_url**: Optional verification photo URL
    """
    try:
        tracker = HabitTracker(firebase)
        completion = await tracker.track_completion(
            uid=request.uid,
            habit_id=request.habit_id,
            completion_date=request.completion_date,
            notes=request.notes,
            photo_url=request.photo_url
        )
        return completion

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to track completion: {str(e)}")


@router.get("/habits/stats", response_model=Optional[HabitStats])
async def get_habit_stats(
    uid: str = Query(..., description="User ID"),
    habit_id: str = Query(..., description="Habit ID"),
    firebase: FirebaseService = Depends(get_firebase)
):
    """Get statistics for a habit"""
    try:
        tracker = HabitTracker(firebase)
        stats = await tracker.get_habit_stats(uid, habit_id)
        return stats

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get habit stats: {str(e)}")


@router.get("/habits/list", response_model=List[Habit])
async def get_user_habits(
    uid: str = Query(..., description="User ID"),
    active_only: bool = Query(True, description="Only return active habits"),
    firebase: FirebaseService = Depends(get_firebase)
):
    """Get all habits for a user"""
    try:
        tracker = HabitTracker(firebase)
        habits = await tracker.get_user_habits(uid, active_only)
        return habits

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get user habits: {str(e)}")


@router.get("/habits/plan", response_model=List[Habit])
async def get_habits_for_plan(
    uid: str = Query(..., description="User ID"),
    plan_id: str = Query(..., description="Plan ID"),
    firebase: FirebaseService = Depends(get_firebase)
):
    """Get all habits linked to an improvement plan"""
    try:
        tracker = HabitTracker(firebase)
        habits = await tracker.get_habits_for_plan(uid, plan_id)
        return habits

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get plan habits: {str(e)}")


@router.delete("/habits/{habit_id}")
async def delete_habit(
    habit_id: str,
    uid: str = Query(..., description="User ID"),
    firebase: FirebaseService = Depends(get_firebase)
):
    """Delete a habit (soft delete - marks as inactive)"""
    try:
        tracker = HabitTracker(firebase)
        await tracker.delete_habit(uid, habit_id)
        return {"success": True, "message": "Habit deleted successfully"}

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete habit: {str(e)}")


@router.get("/habits/daily-summary")
async def get_daily_habit_summary(
    uid: str = Query(..., description="User ID"),
    firebase: FirebaseService = Depends(get_firebase)
):
    """Get summary of habits for today"""
    try:
        tracker = HabitTracker(firebase)
        summary = await tracker.get_daily_habit_summary(uid)
        return summary

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get daily summary: {str(e)}")


@router.post("/habits/from-plan", response_model=List[Habit])
async def create_habits_from_plan(
    uid: str = Query(..., description="User ID"),
    plan_id: str = Query(..., description="Plan ID"),
    firebase: FirebaseService = Depends(get_firebase)
):
    """Automatically create habits from an improvement plan's action items"""
    try:
        tracker = HabitTracker(firebase)
        habits = await tracker.create_habits_from_plan(uid, plan_id)
        return habits

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create habits from plan: {str(e)}")


# ============================================
# Comparison Tool Endpoints
# ============================================

@router.post("/compare/periods", response_model=Optional[ComparisonResult])
async def compare_periods(
    request: ComparePeriodRequest,
    firebase: FirebaseService = Depends(get_firebase)
):
    """
    Compare two time periods

    - **uid**: User ID
    - **before_start**: Start of "before" period
    - **before_end**: End of "before" period
    - **after_start**: Start of "after" period
    - **after_end**: End of "after" period
    """
    try:
        tool = ComparisonTool(firebase)
        comparison = await tool.compare_periods(
            uid=request.uid,
            before_start=request.before_start,
            before_end=request.before_end,
            after_start=request.after_start,
            after_end=request.after_end
        )
        return comparison

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to compare periods: {str(e)}")


@router.post("/compare/plan", response_model=Optional[ComparisonResult])
async def compare_with_plan(
    uid: str = Query(..., description="User ID"),
    plan_id: str = Query(..., description="Plan ID"),
    firebase: FirebaseService = Depends(get_firebase)
):
    """Compare metrics before and after an improvement plan"""
    try:
        tool = ComparisonTool(firebase)
        comparison = await tool.compare_with_plan(uid, plan_id)
        return comparison

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to compare with plan: {str(e)}")


@router.post("/compare/trend", response_model=List[TrendPoint])
async def get_trend_data(
    request: GetTrendRequest,
    firebase: FirebaseService = Depends(get_firebase)
):
    """
    Get trend data for charting

    - **uid**: User ID
    - **start_date**: Start date
    - **end_date**: End date
    - **granularity**: "daily" or "weekly"
    """
    try:
        tool = ComparisonTool(firebase)
        trend = await tool.get_trend_data(
            uid=request.uid,
            start_date=request.start_date,
            end_date=request.end_date,
            granularity=request.granularity
        )
        return trend

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get trend data: {str(e)}")


@router.get("/compare/recent", response_model=List[ComparisonResult])
async def get_recent_comparisons(
    uid: str = Query(..., description="User ID"),
    limit: int = Query(5, description="Number of comparisons to return"),
    firebase: FirebaseService = Depends(get_firebase)
):
    """Get recent comparisons for a user"""
    try:
        tool = ComparisonTool(firebase)
        comparisons = await tool.get_recent_comparisons(uid, limit)
        return comparisons

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get recent comparisons: {str(e)}")


@router.get("/compare/velocity")
async def get_improvement_velocity(
    uid: str = Query(..., description="User ID"),
    days: int = Query(30, description="Number of days to analyze"),
    firebase: FirebaseService = Depends(get_firebase)
):
    """
    Calculate improvement velocity (rate of change per day)

    Returns metrics showing how quickly the user is improving
    """
    try:
        tool = ComparisonTool(firebase)
        velocity = await tool.get_improvement_velocity(uid, days)
        return velocity

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to calculate velocity: {str(e)}")
