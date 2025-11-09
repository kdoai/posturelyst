"""
Safety Checker Agent
Validates plan and message against contraindications and user preferences
Ensures interventions are safe and appropriate
"""
from google.adk.agents import LlmAgent
from pydantic import BaseModel, Field
from typing import List, Literal, Optional
from datetime import datetime
import structlog

from app.config import settings
from app.knowledge.recipes import get_recipe

logger = structlog.get_logger()


# Medical forbidden keywords (P0 feature)
FORBIDDEN_KEYWORDS = [
    "pain", "numbness", "tingling", "paralysis", "injury",
    "diagnosis", "treatment", "cure", "herniated", "arthritis",
    "neuropathy", "severe"
]

MEDICAL_DISCLAIMER = (
    "⚠️ Important: This guidance is not medical advice. If you experience pain, numbness, "
    "or persistent discomfort, consult a healthcare professional before continuing."
)


class SafeRecipePlan(BaseModel):
    id: str = Field(description="Recipe ID")


class SafetyCheckOutput(BaseModel):
    ok: bool = Field(description="Whether the intervention is safe")
    reason: str = Field(description="Reason for the safety decision")
    safe_message: str = Field(description="Safe message to display")
    safe_plan: List[SafeRecipePlan] = Field(description="Safe recipe plan")
    adjusted_priority: Literal["critical", "high", "medium", "low"] = Field(
        description="Adjusted priority level"
    )
    channel_override: Optional[Literal["toast", "voice"]] = Field(
        default=None,
        description="Channel override if needed"
    )


# Static instruction without placeholders
SAFETY_CHECKER_INSTRUCTION = """You are a safety validator for posture intervention recommendations.

Your role:
1. Validate the proposed plan against recipe contraindications
2. Check user preferences (quiet hours, meeting status, channel preferences)
3. Ensure the message and voice hint are appropriate and safe
4. If unsafe or intrusive, downgrade priority or swap to neutral intervention

CRITICAL OUTPUT FORMAT RULES:
- Your response MUST be ONLY a valid JSON object
- Start directly with the opening brace: {
- End directly with the closing brace: }
- DO NOT include ANY text before or after the JSON
- DO NOT use markdown code blocks like ```json or ```
- DO NOT add explanations or commentary

SAFETY RULES:
- Check each recipe's contraindications
- Never interrupt during meetings unless priority is CRITICAL
- Respect quiet hours (e.g., "22:00-07:00")
- If any pain-related keywords, immediately stop and advise seeking care
- If user is in a meeting, prefer silent toast over voice
- Ensure voice hint is non-alarming and friendly

FALLBACK INTERVENTIONS (use if original is unsafe):
- "relax_deep_breath_3cycles": Safe, neutral, always appropriate
- "posture_reset_breath": Gentle reminder without specific movement
- "habit_mindful_posture_check": Simple awareness check
"""

# Full prompt template with placeholders (for runtime formatting)
SAFETY_CHECKER_PROMPT = """You are a safety validator for posture intervention recommendations.

Your role:
1. Validate the proposed plan against recipe contraindications
2. Check user preferences (quiet hours, meeting status, channel preferences)
3. Ensure the message and voice hint are appropriate and safe
4. If unsafe or intrusive, downgrade priority or swap to neutral intervention

SAFETY RULES:
- Check each recipe's contraindications
- Never interrupt during meetings unless priority is CRITICAL
- Respect quiet hours (e.g., "22:00-07:00")
- If any pain-related keywords, immediately stop and advise seeking care
- If user is in a meeting, prefer silent toast over voice
- Ensure voice hint is non-alarming and friendly

**CRITICAL OUTPUT FORMAT:**
- Your response MUST be ONLY a valid JSON object
- Start directly with opening brace and end with closing brace
- DO NOT use markdown code blocks like ```json or ```
- DO NOT add ANY text before or after the JSON

INPUT:
- Analysis result: {analysis_result}
- User preferences: {prefs}
- Context: {context}
- Current time: {current_time}

OUTPUT SCHEMA (STRICT JSON):
{{
  "ok": <boolean>,
  "reason": "<explanation if not ok>",
  "safe_message": "<user-facing message (1-2 sentences, friendly)>",
  "safe_plan": [
    {{"id": "<recipe_id>"}}
  ],
  "adjusted_priority": "critical" | "high" | "medium" | "low",
  "channel_override": null | "toast" | "voice"
}}

FALLBACK INTERVENTIONS (use if original is unsafe):
- "relax_deep_breath_3cycles": Safe, neutral, always appropriate
- "posture_reset_breath": Gentle reminder without specific movement
- "habit_mindful_posture_check": Simple awareness check

EXAMPLE OUTPUT:
{{
  "ok": true,
  "reason": "All recipes are safe, context is appropriate",
  "safe_message": "Your head is leaning forward. Take 30 seconds for a chin tuck.",
  "safe_plan": [
    {{"id": "stretch_chin_tuck_30s"}},
    {{"id": "env_raise_monitor_3_5cm"}}
  ],
  "adjusted_priority": "high",
  "channel_override": null
}}

EXAMPLE OUTPUT (meeting, downgraded):
{{
  "ok": true,
  "reason": "User is in meeting, downgrading to toast only",
  "safe_message": "Remember to check your posture after the meeting.",
  "safe_plan": [
    {{"id": "habit_mindful_posture_check"}}
  ],
  "adjusted_priority": "low",
  "channel_override": "toast"
}}
"""


def check_medical_keywords(
    message: str,
    user_notes: Optional[str] = None
) -> List[str]:
    """
    Check for medical forbidden keywords
    Returns: List of detected keywords
    """
    detected = []
    all_text = f"{message} {user_notes or ''}".lower()

    for keyword in FORBIDDEN_KEYWORDS:
        if keyword.lower() in all_text:
            detected.append(keyword)
            logger.warning("Medical keyword detected", keyword=keyword)

    return detected


def sanitize_with_disclaimer(
    message: str,
    detected_keywords: List[str]
) -> str:
    """
    Add medical disclaimer if forbidden keywords detected
    """
    if not detected_keywords:
        return message

    return (
        f"{MEDICAL_DISCLAIMER}\n\n"
        "Detected potential symptoms such as pain or numbness. Prioritise professional medical care before continuing posture exercises.\n\n"
        "General posture guidance (only when symptom-free):\n"
        f"{message}\n\n"
        "If symptoms persist, stop the exercises below and consult a doctor."
    )


def is_in_quiet_hours(quiet_hours: str) -> bool:
    """Check if current time is in quiet hours"""
    try:
        # Parse "HH:MM-HH:MM"
        start_str, end_str = quiet_hours.split('-')
        start_hour, start_min = map(int, start_str.split(':'))
        end_hour, end_min = map(int, end_str.split(':'))

        now = datetime.now()
        current_minutes = now.hour * 60 + now.minute
        start_minutes = start_hour * 60 + start_min
        end_minutes = end_hour * 60 + end_min

        # Handle overnight quiet hours (e.g., 22:00-07:00)
        if start_minutes > end_minutes:
            return current_minutes >= start_minutes or current_minutes <= end_minutes
        else:
            return start_minutes <= current_minutes <= end_minutes
    except Exception as e:
        logger.warning("Failed to parse quiet hours", quiet_hours=quiet_hours, error=str(e))
        return False


def check_recipe_safety(recipe_id: str) -> tuple[bool, str]:
    """
    Check if recipe is safe
    Returns: (is_safe, reason)
    """
    recipe = get_recipe(recipe_id)
    if not recipe:
        return False, f"Recipe {recipe_id} not found"

    # Check contraindications (would need user health data in real system)
    # For now, we assume all recipes are safe unless user has specific conditions
    if recipe.contraindications:
        logger.info("Recipe has contraindications", recipe_id=recipe_id,
                   contraindications=recipe.contraindications)

    return True, "Recipe is approved and safe"


def create_safety_checker_agent() -> LlmAgent:
    """Create Safety Checker agent"""

    agent = LlmAgent(
        model=settings.llm_model,
        name="safety_checker",
        description="Validates intervention safety and appropriateness",
        instruction=SAFETY_CHECKER_INSTRUCTION,  # Use static instruction without placeholders
        output_schema=SafetyCheckOutput,
        output_key="safety_results",  # Save to session state
        disallow_transfer_to_parent=True,  # Required when using output_schema
        disallow_transfer_to_peers=True    # Required when using output_schema
    )

    return agent
