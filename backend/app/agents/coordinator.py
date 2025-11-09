"""
Coordinator Agent
Orchestrates the multi-agent workflow:
1. Cause Analyst → identifies root cause
2. Safety Checker → validates safety
3. Nudge Agent → optimizes delivery
"""
from google.adk.agents import LlmAgent, SequentialAgent
from google.adk.runners import InMemoryRunner
from google.genai import types
import structlog
from datetime import datetime, timedelta, timezone

from app.config import settings
from .cause_analyst import create_cause_analyst_agent
from .safety_checker import create_safety_checker_agent
from .nudge import create_nudge_agent, schedule_time
from .personalization import PersonalizationAgent

logger = structlog.get_logger()


def create_coordinator_agent() -> SequentialAgent:
    """
    Create the coordinator agent that orchestrates the workflow
    Uses SequentialAgent to run sub-agents in order
    """

    # Create sub-agents
    cause_analyst = create_cause_analyst_agent()
    safety_checker = create_safety_checker_agent()
    nudge_agent = create_nudge_agent()

    # Create sequential workflow
    # Each agent reads/writes to shared session state via InvocationContext
    coordinator = SequentialAgent(
        name="posture_intervention_coordinator",
        description="Coordinates posture analysis and intervention delivery",
        sub_agents=[
            cause_analyst,      # Output: analysis_results
            safety_checker,     # Input: analysis_results, Output: safety_results
            nudge_agent,        # Input: safety_results, Output: nudge_results
        ]
    )

    logger.info("Coordinator agent created with sequential workflow")

    return coordinator


async def process_degradation_event(
    event_data: dict,
    user_prefs: dict,
    context: dict,
    firebase_service=None
) -> dict:
    """
    Process a degradation event through the agent workflow
    Returns the final intervention recommendation

    Args:
        event_data: Degradation event data (scores, metrics)
        user_prefs: User preferences
        context: Context information (time of day, meeting, etc.)
        firebase_service: Firebase service for personalization (optional)

    Returns:
        dict with keys: cause, message, voice_hint, plan, channel, priority, etc.
    """
    try:
        user_id = event_data.get('user_id', 'unknown')
        print(f"[COORDINATOR] Processing degradation event for user_id={user_id}")
        logger.info("Processing degradation event", user_id=user_id)

        # Get user profile for personalization
        user_profile = None
        if firebase_service:
            print(f"[COORDINATOR] Fetching user profile for personalization")
            personalization_agent = PersonalizationAgent(firebase_service)
            user_profile = await personalization_agent.get_user_profile(user_id)
            print(f"[COORDINATOR] User profile loaded: {user_profile.data_points_analyzed} alerts analyzed over {user_profile.days_of_data} days")
        else:
            print(f"[COORDINATOR] No Firebase service provided, skipping personalization")

        # Create coordinator
        print(f"[COORDINATOR] Creating coordinator agent")
        coordinator = create_coordinator_agent()
        print(f"[COORDINATOR] Coordinator agent created")

        # Create runner
        print(f"[COORDINATOR] Creating InMemoryRunner")
        runner = InMemoryRunner(coordinator)
        print(f"[COORDINATOR] Runner created")

        # Prepare input data as text prompt
        print(f"[COORDINATOR] Preparing workflow input")

        # Check if period data is available (new trend-based analysis)
        period_data = event_data.get('period_data')

        # Build personalization context if available
        personalization_context = ""
        if user_profile and user_profile.data_points_analyzed > 0:
            personalization_context = f"""
USER PROFILE (Past {user_profile.days_of_data} days - {user_profile.data_points_analyzed} alerts analyzed):
- Frequent Causes: {', '.join(user_profile.dominant_causes) if user_profile.dominant_causes else 'None identified yet'}
- Risk Periods: {', '.join([f'{k}({v:.0%})' for k, v in sorted(user_profile.time_of_day_risk.items(), key=lambda x: x[1], reverse=True)[:2]]) if user_profile.time_of_day_risk else 'No pattern yet'}
- Effective Recipes (PRIORITIZE THESE): {', '.join(user_profile.effective_recipes[:3]) if user_profile.effective_recipes else 'None rated yet'}
- Ineffective Recipes (AVOID THESE): {', '.join(user_profile.ineffective_recipes[:3]) if user_profile.ineffective_recipes else 'None'}
- Known Asymmetry Pattern: {user_profile.posture_asymmetry if user_profile.posture_asymmetry else 'None detected'}
- Improvement Trend: {'+' if user_profile.improvement_rate > 0 else ''}{user_profile.improvement_rate:.1%} weekly change
- Average Sitting Time: {user_profile.avg_sitting_mins:.0f} minutes when alerts trigger
- Most Problematic Metric: {user_profile.worst_metric if user_profile.worst_metric else 'Unknown'}

PERSONALIZATION INSTRUCTIONS:
- If this is a recurring cause from "Frequent Causes", suggest a DIFFERENT approach than usual
- Prioritize recipes from the "Effective" list when available
- If improvement_rate > 0, acknowledge progress: "You've improved {user_profile.improvement_rate:.0%} this week!"
- If known asymmetry exists, mention it specifically in your analysis
- Consider time-of-day patterns when setting priority
"""

        status_breakdown = context.get('statusBreakdown') or context.get('status_breakdown') or {}
        most_frequent_status = context.get('mostFrequentStatus') or context.get('most_frequent_status') or 'unknown'
        recent_status = context.get('recentStatus') or context.get('recent_status')
        status_breakdown_text = "\n".join(
            f"  * {status}: {count} samples" for status, count in status_breakdown.items()
        ) if status_breakdown else "  * No posture status samples available"

        if period_data:
            # New format: Period data with trend analysis
            workflow_input_text = f"""Analyze this posture degradation event with PERIOD DATA:

PERIOD ANALYSIS (Trend-based Detection):
- Duration Monitored: {period_data.get('durationMinutes', 0)} minutes
- Threshold: Score < {period_data.get('threshold', 0)}
- Data Points Collected: {period_data.get('dataPointsCount', 0)}
- Trend: {period_data.get('trend', 'unknown').upper()}
- Average Score: {period_data.get('avgScore', 0):.1f}
- Minimum Score: {period_data.get('minScore', 0):.1f}
- Score Distribution:
  * Min: {period_data.get('scoreDistribution', {}).get('min', 0):.1f}
  * Median: {period_data.get('scoreDistribution', {}).get('median', 0):.1f}
  * Max: {period_data.get('scoreDistribution', {}).get('max', 0):.1f}

CURRENT vs PREVIOUS METRICS (Average over period):
Current (Recent 10s avg):
- Neck Angle: {event_data.get('metrics_now', {}).get('neckAngle', 0):.1f}°
- Shoulder Difference: {event_data.get('metrics_now', {}).get('shoulderDiff', 0):.1f}%
- Sitting Minutes: {event_data.get('metrics_now', {}).get('sittingMins', 0)}

Previous (Earlier period avg):
- Neck Angle: {event_data.get('metrics_prev', {}).get('neckAngle', 0):.1f}°
- Shoulder Difference: {event_data.get('metrics_prev', {}).get('shoulderDiff', 0):.1f}%
- Sitting Minutes: {event_data.get('metrics_prev', {}).get('sittingMins', 0)}

POSTURE STATUS SUMMARY (Head / Neck / Shoulders only):
- Most Frequent Status: {most_frequent_status}
- Most Recent Status: {recent_status or 'unknown'}
- Breakdown:
{status_breakdown_text}

INTERPRETATION GUIDANCE:
- If trend is DETERIORATING: Posture is getting worse over time → URGENT intervention needed
- If trend is STABLE: Posture remains consistently poor → Habit correction needed
- If trend is IMPROVING: Minor encouragement, user is self-correcting
{personalization_context}
Context:
- Time of Day: {context.get('timeOfDay', 'unknown')}
- In Meeting: {context.get('meeting', False)}
- Device: {context.get('device', 'unknown')}
- Lighting: {context.get('lighting', 'unknown')}

User Preferences:
- Quiet Hours: {user_prefs.get('quietHours', 'none')}
- Preferred Channels: {', '.join(user_prefs.get('channelPref', []))}
- Locale: {user_prefs.get('locale', 'en')}
"""
        else:
            # Fallback: Legacy point-based analysis
            workflow_input_text = f"""Analyze this posture degradation event:

Current Metrics:
- Neck Angle: {event_data.get('metrics_now', {}).get('neckAngle', 0)}
- Shoulder Difference: {event_data.get('metrics_now', {}).get('shoulderDiff', 0)}
- Sitting Minutes: {event_data.get('metrics_now', {}).get('sittingMins', 0)}

Previous Metrics:
- Neck Angle: {event_data.get('metrics_prev', {}).get('neckAngle', 0)}
- Shoulder Difference: {event_data.get('metrics_prev', {}).get('shoulderDiff', 0)}
- Sitting Minutes: {event_data.get('metrics_prev', {}).get('sittingMins', 0)}

Score Drop: {abs(event_data.get('score', {}).get('drop5min', 0))}
{personalization_context}
POSTURE STATUS SUMMARY (Head / Neck / Shoulders only):
- Most Frequent Status: {most_frequent_status}
- Most Recent Status: {recent_status or 'unknown'}
- Breakdown:
{status_breakdown_text}

Context:
- Time of Day: {context.get('timeOfDay', 'unknown')}
- In Meeting: {context.get('meeting', False)}
- Device: {context.get('device', 'unknown')}
- Lighting: {context.get('lighting', 'unknown')}

User Preferences:
- Quiet Hours: {user_prefs.get('quietHours', 'none')}
- Preferred Channels: {', '.join(user_prefs.get('channelPref', []))}
- Locale: {user_prefs.get('locale', 'en')}
"""

        # Create session (await since it's a coroutine)
        print(f"[COORDINATOR] Creating session for user_id={user_id}")
        session = runner.session_service.create_session(
            app_name=runner.app_name,
            user_id=user_id
        )
        print(f"[COORDINATOR] Session created: session_id={session.id}")

        # Set initial state after session creation
        print(f"[COORDINATOR] Setting session state")
        session.state.update({
            "metrics_now": event_data.get('metrics_now', {}),
            "metrics_prev": event_data.get('metrics_prev', {}),
            "score_drop": abs(event_data.get('score', {}).get('drop5min', 0)),
            "context": context,
            "prefs": user_prefs
        })

        # Create user content
        user_content = types.Content(
            role='user',
            parts=[types.Part.from_text(text=workflow_input_text)]
        )

        # Run the agent workflow
        print(f"[COORDINATOR] Running agent workflow")
        events_async_gen = runner.run_async(
            user_id=user_id,
            session_id=session.id,
            new_message=user_content
        )

        # Collect all events and extract results directly from state_delta
        print(f"[COORDINATOR] Collecting agent events and extracting results")
        event_count = 0
        analysis_results = {}
        safety_results = {}
        nudge_results = {}

        async for event in events_async_gen:
            event_count += 1
            print(f"[COORDINATOR] Event {event_count}: {type(event).__name__}, author={getattr(event, 'author', 'unknown')}")

            # Extract results from state_delta (this is where ADK puts the output_schema results)
            if hasattr(event, 'actions') and event.actions and hasattr(event.actions, 'state_delta'):
                state_delta = event.actions.state_delta
                if state_delta:
                    print(f"[COORDINATOR] Event {event_count} state_delta: {state_delta}")

                    # Extract each agent's results
                    if 'analysis_results' in state_delta:
                        analysis_results = state_delta['analysis_results']
                        print(f"[COORDINATOR] Found analysis_results: {analysis_results}")

                    if 'safety_results' in state_delta:
                        safety_results = state_delta['safety_results']
                        print(f"[COORDINATOR] Found safety_results: {safety_results}")

                    if 'nudge_results' in state_delta:
                        nudge_results = state_delta['nudge_results']
                        print(f"[COORDINATOR] Found nudge_results: {nudge_results}")

        print(f"[COORDINATOR] Agent workflow completed, processed {event_count} events")
        print(f"[COORDINATOR] Final results extracted:")
        print(f"  - analysis_results: {analysis_results}")
        print(f"  - safety_results: {safety_results}")
        print(f"  - nudge_results: {nudge_results}")

        logger.info("Workflow completed",
                   cause=analysis_results.get('cause'),
                   priority=safety_results.get('adjusted_priority'),
                   channel=nudge_results.get('channel'))

        # Combine results
        print(f"[COORDINATOR] Combining results into intervention")

        # Calculate correct when_iso based on priority (UTC time + delay)
        priority = safety_results.get('adjusted_priority', 'medium')
        when_iso = schedule_time(priority)
        print(f"[COORDINATOR] Calculated when_iso={when_iso} for priority={priority}")

        intervention = {
            # From cause analyst
            "cause": analysis_results.get('cause', 'unknown'),
            "confidence": analysis_results.get('confidence', 0.5),
            "evidence": analysis_results.get('evidence', 'Analysis completed'),
            "voice_hint": analysis_results.get('voice_hint', 'Please be mindful of your posture'),

            # From safety checker
            "message": safety_results.get('safe_message', 'Please be mindful of your posture'),
            "plan": safety_results.get('safe_plan', [{"id": "relax_deep_breath_3cycles"}]),
            "priority": priority,

            # From nudge agent
            "channel": nudge_results.get('channel', 'toast'),
            "when": when_iso,  # Use calculated timestamp
            "variant": nudge_results.get('variant', 'A'),
            "fallback_after_min": nudge_results.get('fallback_after_min', 5),

            # Metadata
            "reasoning": {
                "analysis": analysis_results.get('evidence', ''),
                "safety": safety_results.get('reason', ''),
                "nudge": nudge_results.get('reasoning', '')
            }
        }

        print(f"[COORDINATOR] Intervention created successfully: {intervention}")
        return intervention

    except Exception as e:
        print(f"[COORDINATOR ERROR] Workflow execution failed: {type(e).__name__}: {str(e)}")
        import traceback
        print(f"[COORDINATOR ERROR] Traceback: {traceback.format_exc()}")
        logger.error("Workflow execution failed", error=str(e), exc_info=True)

        # Return fallback intervention
        print(f"[COORDINATOR] Returning fallback intervention")
        fallback_when = schedule_time("low")  # Low priority fallback
        return {
            "cause": "unknown",
            "confidence": 0.0,
            "evidence": "Error during analysis",
            "message": "Please stay mindful of your posture.",
            "voice_hint": "Please stay mindful of your posture.",
            "plan": [{"id": "relax_deep_breath_3cycles"}],
            "priority": "low",
            "channel": "toast",
            "when": fallback_when,  # Use calculated UTC timestamp
            "variant": "A",
            "fallback_after_min": 5,
            "error": str(e)
        }
