"""
Action Recommender Service
Provides step-by-step resolution guides for root causes
"""
from typing import Dict, List, Optional
from pydantic import BaseModel


class ActionStep(BaseModel):
    """Single step in action resolution"""
    step: int
    instruction: str
    check_method: str
    help_video: Optional[str] = None
    estimated_time_minutes: int = 5


class RootCauseAction(BaseModel):
    """Complete action guide for a root cause"""
    root_cause: str
    confidence: float
    action_steps: List[ActionStep]
    estimated_impact: str
    difficulty: str  # "easy", "medium", "hard"
    time_to_complete: str  # "5 minutes", "1 day", etc.


class ActionRecommender:
    """
    Recommends actionable steps to resolve root causes
    """

    # Knowledge base of root cause resolutions
    ROOT_CAUSE_ACTIONS = {
        "monitor_too_low": {
            "difficulty": "easy",
            "time_to_complete": "15 minutes",
            "estimated_impact": "Expected 40% reduction in forward head alerts",
            "steps": [
                {
                    "step": 1,
                    "instruction": "Sit in your normal working position. Your eyes should be level with the top 1/3 of your monitor.",
                    "check_method": "Have someone take a side photo of you at your desk, or use your phone's selfie camera",
                    "estimated_time_minutes": 2
                },
                {
                    "step": 2,
                    "instruction": "If your monitor is too low, use books, a box, or a monitor stand to raise it by 10-15cm (4-6 inches).",
                    "check_method": "Take another photo after adjustment to compare",
                    "estimated_time_minutes": 10
                },
                {
                    "step": 3,
                    "instruction": "Test your new setup: Run a 10-minute posture analysis session and check if forward head alerts decrease.",
                    "check_method": "Compare alert frequency with previous sessions",
                    "estimated_time_minutes": 10
                }
            ]
        },
        "monitor_distance_incorrect": {
            "difficulty": "easy",
            "time_to_complete": "5 minutes",
            "estimated_impact": "Expected 30% reduction in eye strain and forward head posture",
            "steps": [
                {
                    "step": 1,
                    "instruction": "Extend your arm forward. Your monitor should be about an arm's length away (50-70cm or 20-28 inches).",
                    "check_method": "Measure the distance with a ruler or tape measure",
                    "estimated_time_minutes": 2
                },
                {
                    "step": 2,
                    "instruction": "Adjust your monitor distance by moving it forward or backward on your desk.",
                    "check_method": "Verify the distance again after adjustment",
                    "estimated_time_minutes": 3
                }
            ]
        },
        "asymmetric_setup": {
            "difficulty": "medium",
            "time_to_complete": "20 minutes",
            "estimated_impact": "Expected 50% reduction in uneven shoulder and head tilt issues",
            "steps": [
                {
                    "step": 1,
                    "instruction": "Check if your monitor, keyboard, and mouse are centered in front of you. Your body should face the screen directly.",
                    "check_method": "Take a photo from above your desk to see the layout",
                    "estimated_time_minutes": 3
                },
                {
                    "step": 2,
                    "instruction": "Center your monitor so you don't need to turn your head left or right to see it. Move secondary monitors to the side.",
                    "check_method": "Sit and verify you can look straight ahead at your primary monitor",
                    "estimated_time_minutes": 5
                },
                {
                    "step": 3,
                    "instruction": "Position your keyboard and mouse so your arms are symmetrical. Both elbows should be at about 90 degrees.",
                    "check_method": "Take a photo from the front showing your arm positions",
                    "estimated_time_minutes": 5
                },
                {
                    "step": 4,
                    "instruction": "If you use a laptop on the side, consider using it as a secondary screen instead of your main work screen.",
                    "check_method": "Run a 10-minute analysis session and check for asymmetry alerts",
                    "estimated_time_minutes": 10
                }
            ]
        },
        "inadequate_lumbar_support": {
            "difficulty": "easy",
            "time_to_complete": "10 minutes",
            "estimated_impact": "Expected 35% reduction in slouching and lower back discomfort",
            "steps": [
                {
                    "step": 1,
                    "instruction": "Sit back fully in your chair. There should be a small curve supporting your lower back (lumbar region).",
                    "check_method": "Try to slide your hand behind your lower back - there should be a small gap",
                    "estimated_time_minutes": 2
                },
                {
                    "step": 2,
                    "instruction": "If your chair has lumbar adjustment, increase the support until you feel gentle pressure on your lower back.",
                    "check_method": "Sit for 5 minutes and verify the support feels comfortable",
                    "estimated_time_minutes": 5
                },
                {
                    "step": 3,
                    "instruction": "No lumbar adjustment? Roll up a small towel or use a lumbar cushion to fill the gap in your lower back.",
                    "check_method": "Take a side photo showing the support in place",
                    "estimated_time_minutes": 3
                }
            ]
        },
        "fatigue_related_slouch": {
            "difficulty": "medium",
            "time_to_complete": "Ongoing habit",
            "estimated_impact": "Expected 40% reduction in afternoon slouching",
            "steps": [
                {
                    "step": 1,
                    "instruction": "Set a timer to take a 5-minute break every hour. Stand up, walk around, and stretch.",
                    "check_method": "Use phone timer or computer reminder app",
                    "estimated_time_minutes": 2
                },
                {
                    "step": 2,
                    "instruction": "During breaks, do simple stretches: shoulder rolls, chin tucks, and upper back extensions.",
                    "check_method": "Set this as a daily habit in the app",
                    "estimated_time_minutes": 5
                },
                {
                    "step": 3,
                    "instruction": "Notice when you feel tired. That's when slouching increases. Consider taking a longer break or switching tasks.",
                    "check_method": "Track your energy levels throughout the day",
                    "estimated_time_minutes": 0
                }
            ]
        },
        "forward_head": {
            "difficulty": "medium",
            "time_to_complete": "2 weeks habit formation",
            "estimated_impact": "Expected 45% reduction in forward head posture",
            "steps": [
                {
                    "step": 1,
                    "instruction": "Practice chin tucks: Pull your chin straight back (not down) as if making a double chin. Hold for 5 seconds. Repeat 10 times.",
                    "check_method": "Do this exercise 3 times per day. Set phone reminders.",
                    "estimated_time_minutes": 3
                },
                {
                    "step": 2,
                    "instruction": "Check your monitor height. The top of your screen should be at or slightly below eye level.",
                    "check_method": "See 'Monitor Too Low' action guide",
                    "estimated_time_minutes": 15
                },
                {
                    "step": 3,
                    "instruction": "Set an hourly reminder to check your head position. Is your head directly above your shoulders?",
                    "check_method": "Create this as a habit in the app",
                    "estimated_time_minutes": 1
                }
            ]
        },
        "slouching": {
            "difficulty": "medium",
            "time_to_complete": "2 weeks habit formation",
            "estimated_impact": "Expected 40% reduction in slouching alerts",
            "steps": [
                {
                    "step": 1,
                    "instruction": "Improve your lumbar support. See 'Inadequate Lumbar Support' action guide for detailed steps.",
                    "check_method": "Complete the lumbar support action items",
                    "estimated_time_minutes": 10
                },
                {
                    "step": 2,
                    "instruction": "Practice the 'string' visualization: Imagine a string pulling the top of your head toward the ceiling. Sit tall.",
                    "check_method": "Set hourly reminders to reset your posture",
                    "estimated_time_minutes": 1
                },
                {
                    "step": 3,
                    "instruction": "Strengthen your core: Do simple core exercises (planks, bird dogs) for 5 minutes daily.",
                    "check_method": "Create this as a daily habit",
                    "estimated_time_minutes": 5
                }
            ]
        }
    }

    def get_action_guide(self, root_cause: str, confidence: float = 0.8) -> Optional[RootCauseAction]:
        """
        Get step-by-step action guide for a root cause

        Args:
            root_cause: The identified root cause
            confidence: Confidence level of the root cause detection

        Returns:
            RootCauseAction with detailed steps, or None if no guide available
        """
        if root_cause not in self.ROOT_CAUSE_ACTIONS:
            return None

        action_data = self.ROOT_CAUSE_ACTIONS[root_cause]

        steps = [ActionStep(**step) for step in action_data["steps"]]

        return RootCauseAction(
            root_cause=root_cause,
            confidence=confidence,
            action_steps=steps,
            estimated_impact=action_data["estimated_impact"],
            difficulty=action_data["difficulty"],
            time_to_complete=action_data["time_to_complete"]
        )

    def get_quick_tip(self, root_cause: str) -> str:
        """Get a quick one-line tip for immediate action"""
        quick_tips = {
            "monitor_too_low": "Quick fix: Stack books under your monitor to raise it to eye level",
            "monitor_distance_incorrect": "Quick fix: Position monitor an arm's length away (50-70cm)",
            "asymmetric_setup": "Quick fix: Center your monitor directly in front of you",
            "inadequate_lumbar_support": "Quick fix: Roll up a towel and place it behind your lower back",
            "fatigue_related_slouch": "Quick fix: Stand up and take a 2-minute walk right now",
            "forward_head": "Quick fix: Do 10 chin tucks - pull your chin straight back, hold 5 seconds each",
            "slouching": "Quick fix: Sit up tall, imagine a string pulling the top of your head up"
        }

        return quick_tips.get(root_cause, "Review your posture and ergonomic setup")

    def get_all_available_guides(self) -> List[str]:
        """Get list of all root causes with available action guides"""
        return list(self.ROOT_CAUSE_ACTIONS.keys())
