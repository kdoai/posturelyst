"""
Insights AI Agent
Generates deeper insights and answers user questions about their posture data
"""
from typing import Dict, List, Optional, Any
from datetime import datetime, timedelta
from pydantic import BaseModel, Field
import google.generativeai as genai
from app.config import settings


class PostureInsight(BaseModel):
    """AI-generated insight about posture"""
    insight_id: str = Field(..., description="Unique insight ID")
    title: str = Field(..., description="Insight title")
    message: str = Field(..., description="Detailed insight message")
    category: str = Field(..., description="e.g., pattern, trend, recommendation")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence level")
    actionable: bool = Field(False, description="Does this require user action?")
    action_items: List[str] = Field(default_factory=list, description="Suggested actions")
    generated_at: datetime = Field(default_factory=datetime.utcnow)


class InsightsAgent:
    """
    AI agent that generates insights and answers questions about posture data
    Uses Gemini 2.5 Flash for natural language generation
    """

    def __init__(self, firebase_service):
        self.firebase = firebase_service
        self.model_name = settings.analysis_model  # gemini-2.5-flash

    async def generate_auto_insights(self, uid: str) -> List[PostureInsight]:
        """
        Generate automatic insights based on user's recent data
        Analyzes past 30 days to find patterns
        """
        try:
            # Fetch past 30 days of data
            cutoff_date = datetime.utcnow() - timedelta(days=30)

            # Get daily stats
            stats_ref = self.firebase.db.collection('users').document(uid).collection('stats_daily')
            query = stats_ref.where('date', '>=', cutoff_date.date().isoformat()).order_by('date', direction='DESCENDING').limit(30)
            stats_docs = list(query.stream())

            daily_stats = [doc.to_dict() for doc in stats_docs]

            # Get recent alerts
            alerts_ref = self.firebase.db.collection('users').document(uid).collection('alerts')
            alerts_query = alerts_ref.where('created_at', '>=', cutoff_date).order_by('created_at', direction='DESCENDING').limit(100)
            alert_docs = list(alerts_query.stream())

            alerts = [doc.to_dict() for doc in alert_docs]

            # Get root causes
            root_causes_ref = self.firebase.db.collection('users').document(uid).collection('root_cause_analysis')
            root_causes_query = root_causes_ref.where('triggered_at', '>=', cutoff_date).order_by('triggered_at', direction='DESCENDING')
            root_cause_docs = list(root_causes_query.stream())

            root_causes = [doc.to_dict() for doc in root_cause_docs]

            # Generate insights using AI
            insights = await self._generate_insights_with_ai(daily_stats, alerts, root_causes)

            return insights

        except Exception as e:
            print(f"[InsightsAgent] Error generating auto insights: {e}")
            return []

    async def answer_question(self, uid: str, question: str) -> str:
        """
        Answer user's question about their posture data
        """
        try:
            # Fetch relevant data (past 30 days)
            cutoff_date = datetime.utcnow() - timedelta(days=30)

            # Get daily stats
            stats_ref = self.firebase.db.collection('users').document(uid).collection('stats_daily')
            query = stats_ref.where('date', '>=', cutoff_date.date().isoformat()).order_by('date', direction='DESCENDING')
            stats_docs = list(query.stream())

            daily_stats = [doc.to_dict() for doc in stats_docs]

            # Get recent alerts (sample)
            alerts_ref = self.firebase.db.collection('users').document(uid).collection('alerts')
            alerts_query = alerts_ref.where('created_at', '>=', cutoff_date).order_by('created_at', direction='DESCENDING').limit(50)
            alert_docs = list(alerts_query.stream())

            alerts = [doc.to_dict() for doc in alert_docs]

            # Generate answer using AI
            answer = await self._answer_with_ai(question, daily_stats, alerts)

            return answer

        except Exception as e:
            print(f"[InsightsAgent] Error answering question: {e}")
            return "I'm having trouble accessing your data right now. Please try again later."

    async def _generate_insights_with_ai(
        self,
        daily_stats: List[Dict],
        alerts: List[Dict],
        root_causes: List[Dict]
    ) -> List[PostureInsight]:
        """Use Gemini to generate insights"""
        from uuid import uuid4

        # Prepare data summary
        data_summary = self._prepare_data_summary(daily_stats, alerts, root_causes)

        prompt = f"""You are a posture analysis AI assistant. Analyze the following data and generate 3-5 key insights.

DATA SUMMARY:
{data_summary}

Generate insights that are:
1. Specific and actionable
2. Based on clear patterns in the data
3. Helpful for improving posture
4. Easy to understand

For each insight, provide:
- Title (short, clear)
- Message (2-3 sentences explaining the insight)
- Category (pattern/trend/recommendation)
- Confidence (0.0-1.0)
- Is actionable? (yes/no)
- Action items (if actionable)

Return ONLY valid JSON in this exact format:
{{
  "insights": [
    {{
      "title": "string",
      "message": "string",
      "category": "string",
      "confidence": 0.85,
      "actionable": true,
      "action_items": ["action1", "action2"]
    }}
  ]
}}
"""

        try:
            # Configure Gemini
            genai.configure(api_key=settings.gemini_api_key)
            model = genai.GenerativeModel(self.model_name)

            # Generate response
            response = model.generate_content(prompt)

            # Parse JSON response
            import json
            response_text = response.text.strip()

            # Remove markdown code blocks if present
            if response_text.startswith('```'):
                response_text = response_text.split('```')[1]
                if response_text.startswith('json'):
                    response_text = response_text[4:]
                response_text = response_text.strip()

            result = json.loads(response_text)

            # Convert to PostureInsight objects
            insights = []
            for insight_data in result.get('insights', []):
                insight = PostureInsight(
                    insight_id=f"insight_{uuid4().hex[:12]}",
                    title=insight_data['title'],
                    message=insight_data['message'],
                    category=insight_data['category'],
                    confidence=insight_data['confidence'],
                    actionable=insight_data.get('actionable', False),
                    action_items=insight_data.get('action_items', [])
                )
                insights.append(insight)

            return insights

        except Exception as e:
            print(f"[InsightsAgent] Error generating insights with AI: {e}")
            # Return empty list on error
            return []

    async def _answer_with_ai(self, question: str, daily_stats: List[Dict], alerts: List[Dict]) -> str:
        """Use Gemini to answer user's question"""

        # Prepare data context
        data_context = self._prepare_data_summary(daily_stats, alerts, [])

        prompt = f"""You are a helpful posture analysis assistant. Answer the user's question based on their data.

USER'S DATA:
{data_context}

USER'S QUESTION:
{question}

Provide a clear, concise answer (2-4 sentences) based on the data. If you can't answer based on the available data, say so politely and suggest what data would help.

Answer directly without preamble:"""

        try:
            # Configure Gemini
            genai.configure(api_key=settings.gemini_api_key)
            model = genai.GenerativeModel(self.model_name)

            # Generate response
            response = model.generate_content(prompt)

            return response.text.strip()

        except Exception as e:
            print(f"[InsightsAgent] Error answering with AI: {e}")
            return "I encountered an error while analyzing your data. Please try again."

    def _prepare_data_summary(
        self,
        daily_stats: List[Dict],
        alerts: List[Dict],
        root_causes: List[Dict]
    ) -> str:
        """Prepare human-readable data summary"""
        lines = []

        # Daily stats summary
        if daily_stats:
            lines.append(f"DAILY STATS (past {len(daily_stats)} days):")

            # Calculate averages
            avg_score = sum(s.get('avg_score', 0) for s in daily_stats) / len(daily_stats)
            total_alerts = sum(s.get('alert_count', 0) for s in daily_stats)
            days_met_goal = sum(1 for s in daily_stats if s.get('goal_met', False))

            lines.append(f"- Average score: {avg_score:.1f}")
            lines.append(f"- Total alerts: {total_alerts}")
            lines.append(f"- Days met goal (score >= 80): {days_met_goal}/{len(daily_stats)}")

            # Most common cause
            all_causes = []
            for stat in daily_stats:
                cause_breakdown = stat.get('cause_breakdown', {})
                for cause, count in cause_breakdown.items():
                    all_causes.extend([cause] * count)

            if all_causes:
                from collections import Counter
                most_common = Counter(all_causes).most_common(3)
                lines.append(f"- Most common causes: {', '.join([f'{c}({cnt})' for c, cnt in most_common])}")

            lines.append("")

        # Alerts summary
        if alerts:
            lines.append(f"RECENT ALERTS: {len(alerts)} in past 30 days")

            # Group by cause
            from collections import Counter
            causes = [a.get('cause') for a in alerts if a.get('cause')]
            cause_counts = Counter(causes)

            for cause, count in cause_counts.most_common(5):
                lines.append(f"- {cause}: {count} times")

            lines.append("")

        # Root causes
        if root_causes:
            lines.append(f"ROOT CAUSES DETECTED: {len(root_causes)}")
            for rc in root_causes[:3]:
                primary_cause = rc.get('primary_root_cause', 'unknown')
                confidence = rc.get('confidence', 0)
                lines.append(f"- {primary_cause} (confidence: {confidence:.0%})")

            lines.append("")

        return "\n".join(lines)

    async def save_insight(self, uid: str, insight: PostureInsight):
        """Save insight to Firestore"""
        try:
            insight_ref = self.firebase.db.collection('users').document(uid).collection('insights').document(insight.insight_id)

            insight_ref.set(insight.model_dump())

            print(f"[InsightsAgent] Saved insight {insight.insight_id} for user {uid}")

        except Exception as e:
            print(f"[InsightsAgent] Error saving insight: {e}")
