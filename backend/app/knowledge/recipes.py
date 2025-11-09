"""
Knowledge base of approved posture improvement recipes
Each recipe is evidence-based and safe for general population
"""
from typing import Dict, Optional, List
from pydantic import BaseModel


class Recipe(BaseModel):
    """Posture improvement recipe"""
    id: str
    title_ja: str
    title_en: str
    description_ja: str
    description_en: str
    duration_seconds: int
    category: str  # "stretch", "exercise", "environmental", "habit"
    target_causes: List[str]  # Posture issues this addresses
    contraindications: List[str]  # Situations where this should NOT be used
    priority: int  # 1=highest, 5=lowest


# Approved knowledge base of recipes
RECIPE_KB: Dict[str, Recipe] = {
    # === STRETCHES (30-60 seconds) ===
    "stretch_chin_tuck_30s": Recipe(
        id="stretch_chin_tuck_30s",
        title_ja="Chin Tuck Exercise",
    title_en="Chin Tuck Exercise",
        description_ja="Pull chin back to straighten neck. Hold for 30 seconds.",
    description_en="Pull chin back to straighten neck. Hold for 30 seconds.",
        duration_seconds=30,
        category="stretch",
        target_causes=["forward_head", "looking_down"],
        contraindications=["neck_pain", "recent_neck_injury"],
        priority=1
    ),
    "stretch_shoulder_roll_30s": Recipe(
        id="stretch_shoulder_roll_30s",
        title_ja="Shoulder Roll",
    title_en="Shoulder Roll",
        description_ja="Roll shoulders backward 3 times slowly.",
    description_en="Roll shoulders backward 3 times slowly.",
        duration_seconds=30,
        category="stretch",
        target_causes=["slouch", "asymmetry", "prolonged_sitting"],
        contraindications=["shoulder_pain", "frozen_shoulder"],
        priority=1
    ),
    "stretch_chest_opener_45s": Recipe(
        id="stretch_chest_opener_45s",
        title_ja="Chest Opener Stretch",
    title_en="Chest Opener Stretch",
        description_ja="Clasp hands behind back, open chest, hold 45 seconds.",
    description_en="Clasp hands behind back, open chest, hold 45 seconds.",
        duration_seconds=45,
        category="stretch",
        target_causes=["slouch", "forward_head"],
        contraindications=["shoulder_injury", "recent_surgery"],
        priority=2
    ),
    "stretch_upper_back_45s": Recipe(
        id="stretch_upper_back_45s",
        title_ja="Upper Back Stretch",
    title_en="Upper Back Stretch",
        description_ja="Clasp hands forward, round upper back, hold 45 seconds.",
    description_en="Clasp hands forward, round upper back, hold 45 seconds.",
        duration_seconds=45,
        category="stretch",
        target_causes=["slouch", "prolonged_sitting"],
        contraindications=["acute_back_pain"],
        priority=2
    ),
    "stretch_neck_side_30s": Recipe(
        id="stretch_neck_side_30s",
        title_ja="Neck Side Stretch",
    title_en="Neck Side Stretch",
        description_ja="Tilt head to side for 30 seconds each.",
    description_en="Tilt head to side for 30 seconds each.",
        duration_seconds=60,  # 30s each side
        category="stretch",
        target_causes=["asymmetry", "prolonged_sitting"],
        contraindications=["neck_pain", "vertigo"],
        priority=2
    ),

    # === QUICK EXERCISES (1-2 minutes) ===
    "exercise_wall_angels_60s": Recipe(
        id="exercise_wall_angels_60s",
        title_ja="Wall Angels",
    title_en="Wall Angels",
        description_ja="Stand against wall, move arms up and down for 60 seconds.",
    description_en="Stand against wall, move arms up and down for 60 seconds.",
        duration_seconds=60,
        category="exercise",
        target_causes=["slouch", "forward_head", "asymmetry"],
        contraindications=["shoulder_injury", "back_pain"],
        priority=2
    ),
    "exercise_cat_cow_60s": Recipe(
        id="exercise_cat_cow_60s",
        title_ja="Cat-Cow Stretch",
    title_en="Cat-Cow Stretch",
        description_ja="On hands and knees, arch and round spine for 60 seconds.",
    description_en="On hands and knees, arch and round spine for 60 seconds.",
        duration_seconds=60,
        category="exercise",
        target_causes=["slouch", "prolonged_sitting"],
        contraindications=["knee_pain", "wrist_injury", "pregnancy"],
        priority=3
    ),
    "exercise_scapular_squeeze_45s": Recipe(
        id="exercise_scapular_squeeze_45s",
        title_ja="Scapular Squeeze",
    title_en="Scapular Squeeze",
        description_ja="Squeeze shoulder blades together, hold 5s, repeat 6 times.",
    description_en="Squeeze shoulder blades together, hold 5s, repeat 6 times.",
        duration_seconds=45,
        category="exercise",
        target_causes=["slouch", "asymmetry"],
        contraindications=["shoulder_injury"],
        priority=2
    ),

    # === ENVIRONMENTAL ADJUSTMENTS ===
    "env_raise_monitor_3_5cm": Recipe(
        id="env_raise_monitor_3_5cm",
        title_ja="Raise Monitor 3-5cm",
    title_en="Raise Monitor 3-5cm",
        description_ja="Raise monitor by 3-5cm so eyes look straight ahead naturally.",
    description_en="Raise monitor by 3-5cm so eyes look straight ahead naturally.",
        duration_seconds=120,
        category="environmental",
        target_causes=["looking_down", "forward_head"],
        contraindications=[],
        priority=1
    ),
    "env_chair_height_adjust": Recipe(
        id="env_chair_height_adjust",
        title_ja="Adjust Chair Height",
    title_en="Adjust Chair Height",
        description_ja="Adjust chair so feet are flat and knees at 90 degrees.",
    description_en="Adjust chair so feet are flat and knees at 90 degrees.",
        duration_seconds=60,
        category="environmental",
        target_causes=["slouch", "prolonged_sitting"],
        contraindications=[],
        priority=2
    ),
    "env_lumbar_support": Recipe(
        id="env_lumbar_support",
        title_ja="Add Lumbar Support",
    title_en="Add Lumbar Support",
        description_ja="Place cushion or towel at lower back to maintain natural curve.",
    description_en="Place cushion or towel at lower back to maintain natural curve.",
        duration_seconds=30,
        category="environmental",
        target_causes=["slouch", "prolonged_sitting"],
        contraindications=[],
        priority=2
    ),

    # === HABIT CHANGES ===
    "habit_20_20_20_rule": Recipe(
        id="habit_20_20_20_rule",
        title_ja="20-20-20 Rule",
    title_en="20-20-20 Rule",
        description_ja="Every 20 minutes, look at something 20 feet away for 20 seconds.",
    description_en="Every 20 minutes, look at something 20 feet away for 20 seconds.",
        duration_seconds=20,
        category="habit",
        target_causes=["prolonged_sitting", "looking_down"],
        contraindications=[],
        priority=2
    ),
    "habit_hourly_standup": Recipe(
        id="habit_hourly_standup",
        title_ja="Hourly Stand-Up",
    title_en="Hourly Stand-Up",
        description_ja="Stand up and walk lightly every hour to improve circulation.",
    description_en="Stand up and walk lightly every hour to improve circulation.",
        duration_seconds=60,
        category="habit",
        target_causes=["prolonged_sitting"],
        contraindications=[],
        priority=1
    ),
    "habit_mindful_posture_check": Recipe(
        id="habit_mindful_posture_check",
        title_ja="Mindful Posture Check",
    title_en="Mindful Posture Check",
        description_ja="Consciously check and adjust posture every 30 minutes.",
    description_en="Consciously check and adjust posture every 30 minutes.",
        duration_seconds=10,
        category="habit",
        target_causes=["forward_head", "slouch", "asymmetry"],
        contraindications=[],
        priority=3
    ),

    # === BREATHING & RELAXATION ===
    "relax_deep_breath_3cycles": Recipe(
        id="relax_deep_breath_3cycles",
        title_ja="3 Deep Breaths",
    title_en="3 Deep Breaths",
        description_ja="Inhale 4s through nose, exhale 6s through mouth. Repeat 3 times.",
    description_en="Inhale 4s through nose, exhale 6s through mouth. Repeat 3 times.",
        duration_seconds=30,
        category="stretch",
        target_causes=["prolonged_sitting", "slouch"],
        contraindications=[],
        priority=3
    ),
    "relax_shoulder_shrug_release": Recipe(
        id="relax_shoulder_shrug_release",
        title_ja="Shoulder Shrug Release",
    title_en="Shoulder Shrug Release",
        description_ja="Shrug shoulders for 5s, drop suddenly. Repeat 3 times.",
    description_en="Shrug shoulders for 5s, drop suddenly. Repeat 3 times.",
        duration_seconds=30,
        category="stretch",
        target_causes=["asymmetry", "prolonged_sitting"],
        contraindications=["shoulder_pain"],
        priority=3
    ),
}


def get_recipe(recipe_id: str) -> Optional[Recipe]:
    """Get recipe by ID"""
    return RECIPE_KB.get(recipe_id)


def get_recipes_for_cause(cause: str, max_results: int = 3) -> List[Recipe]:
    """Get top recipes for a specific cause, sorted by priority"""
    matching_recipes = [
        recipe for recipe in RECIPE_KB.values()
        if cause in recipe.target_causes
    ]
    # Sort by priority (lower number = higher priority)
    matching_recipes.sort(key=lambda r: r.priority)
    return matching_recipes[:max_results]
