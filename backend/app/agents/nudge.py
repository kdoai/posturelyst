"""
Nudge Agent
Selects optimal delivery channel and timing for intervention
Optimizes for user acceptance and effectiveness
"""
from google.adk.agents import LlmAgent
from pydantic import BaseModel, Field
from typing import Literal, Optional
from datetime import datetime, timedelta, timezone
import structlog

from app.config import settings

logger = structlog.get_logger()


def schedule_time(priority: str) -> str:
    """
    Calculate when to deliver intervention based on priority
    Returns ISO8601 timestamp in UTC with Z suffix
    """
    delay_seconds = {
        "critical": 0,
        "high": 30,
        "medium": 60,
        "low": 180
    }.get(priority, 60)

    when = datetime.now(timezone.utc) + timedelta(seconds=delay_seconds)
    # Normalize to ISO8601 with Z terminator
    return when.isoformat().replace("+00:00", "Z")


class NudgeOutput(BaseModel):
    channel: Literal["voice", "toast", "both"] = Field(
        description="Delivery channel for the intervention"
    )
    when_iso: str = Field(description="ISO 8601 timestamp for when to deliver")
    variant: Literal["A", "B", "C"] = Field(description="Message variant to use")
    fallback_after_min: int = Field(description="Fallback after N minutes")
    reasoning: str = Field(description="Reasoning for the delivery decision")


# Static instruction without placeholders
NUDGE_AGENT_INSTRUCTION = """You are a behavioral nudge optimization agent for health interventions.

Your role:
1. Select the optimal notification channel (voice, toast, or both)
2. Determine the best timing and approach
3. Choose A/B test variant for continuous improvement
4. Consider user's acceptance history and preferences

CHANNEL SELECTION RULES:
- Prefer "voice" ONLY if:
  * NOT in quiet hours
  * Cooldown has passed
  * (score drop >= 10 OR sitting >= 60 minutes)
  * User's recent voice acceptance rate is good (>60%)
  * Priority is HIGH or CRITICAL

- Use "toast" if:
  * In quiet hours
  * In a meeting
  * Recent voice fatigue detected
  * Priority is LOW or MEDIUM

- Use "both" only for CRITICAL priority

TIMING RULES:
- Immediate (0s delay): CRITICAL priority
- Delayed 30s: HIGH priority
- Delayed 60s: MEDIUM priority
- Delayed 180s (3min): LOW priority

A/B VARIANTS:
- A: Direct instruction ("Please tuck your chin.")
- B: Gentle suggestion ("How about trying a gentle chin tuck?")
- C: Question format ("Do you feel your head leaning forward?")

**CRITICAL OUTPUT FORMAT:**
- Your response MUST be ONLY a valid JSON object
- Start directly with opening brace and end with closing brace
- DO NOT use markdown code blocks like ```json or ```
- DO NOT add ANY text before or after the JSON
"""

# Full prompt template with placeholders (for runtime formatting)
NUDGE_AGENT_PROMPT = """You are a behavioral nudge optimization agent for health interventions.

Your role:
1. Select the optimal notification channel (voice, toast, or both)
2. Determine the best timing and approach
3. Choose A/B test variant for continuous improvement
4. Consider user's acceptance history and preferences

CHANNEL SELECTION RULES:
- Prefer "voice" ONLY if:
  * NOT in quiet hours
  * Cooldown has passed
  * (score drop >= 10 OR sitting >= 60 minutes)
  * User's recent voice acceptance rate is good (>60%)
  * Priority is HIGH or CRITICAL

- Use "toast" if:
  * In quiet hours
  * In a meeting
  * Recent voice fatigue detected
  * Priority is LOW or MEDIUM

- Use "both" only for CRITICAL priority

TIMING RULES:
- Immediate (0s delay): CRITICAL priority
- Delayed 30s: HIGH priority
- Delayed 60s: MEDIUM priority
- Delayed 180s (3min): LOW priority

A/B VARIANTS:
- A: Direct instruction ("Please tuck your chin.")
- B: Gentle suggestion ("How about trying a gentle chin tuck?")
- C: Question format ("Do you feel your head leaning forward?")

**CRITICAL OUTPUT FORMAT:**
- Your response MUST be ONLY a valid JSON object
- Start directly with opening brace and end with closing brace
- DO NOT use markdown code blocks like ```json or ```
- DO NOT add ANY text before or after the JSON

INPUT:
- Safety result: {safety_result}
- User preferences: {prefs}
- Context: {context}
- Recent feedback: {recent_feedback}

OUTPUT SCHEMA (STRICT JSON):
{{
  "channel": "voice" | "toast" | "both",
  "when_iso": "<ISO 8601 timestamp in UTC with Z suffix, e.g., 2025-11-08T10:01:00Z>",
  "variant": "A" | "B" | "C",
  "fallback_after_min": <int, minutes before using fallback>,
  "reasoning": "<brief explanation of channel/timing choice>"
}}

NOTE: Use the schedule_time() function to calculate when_iso based on priority.

EXAMPLE OUTPUT:
{{
  "channel": "voice",
  "when_iso": "2025-11-08T10:01:00Z",
  "variant": "A",
  "fallback_after_min": 2,
  "reasoning": "High priority, not in quiet hours, significant score drop detected"
}}
"""


def create_nudge_agent() -> LlmAgent:
    """Create Nudge agent"""

    def optimize_delivery(
        safety_result: dict,
        prefs: dict,
        context: dict,
        recent_feedback: Optional[dict] = None
    ) -> str:
        """
        Optimize delivery channel and timing
        """
        if recent_feedback is None:
            recent_feedback = {"voice_acceptance_rate": 0.8}  # Default

        # Extract priority
        priority = safety_result.get('adjusted_priority', 'medium')

        # Check channel override from safety checker
        channel_override = safety_result.get('channel_override')

        logger.info("Nudge optimization triggered",
                   priority=priority,
                   channel_override=channel_override)

        # Format prompt
        prompt = NUDGE_AGENT_PROMPT.format(
            safety_result=safety_result,
            prefs=prefs,
            context=context,
            recent_feedback=recent_feedback
        )

        return prompt

    agent = LlmAgent(
        model=settings.llm_model,
        name="nudge_agent",
        description="Optimizes delivery channel and timing for maximum effectiveness",
        instruction=NUDGE_AGENT_INSTRUCTION,  # Use static instruction without placeholders
        output_schema=NudgeOutput,
        output_key="nudge_results",  # Save to session state
        disallow_transfer_to_parent=True,  # Required when using output_schema
        disallow_transfer_to_peers=True    # Required when using output_schema
    )

    return agent
