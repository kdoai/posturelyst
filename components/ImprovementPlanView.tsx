import React, { useState, useEffect } from 'react';
import { XIcon, CheckIcon } from './icons';

interface ActionItem {
    id: string;
    title: string;
    description: string;
    priority: 'high' | 'medium' | 'low';
    category: 'ergonomic_setup' | 'habit' | 'exercise' | 'awareness';
    completed: boolean;
    due_date: string | null;
    verification_method: string;
    estimated_impact: string;
}

interface ImprovementPlan {
    plan_id: string;
    user_id: string;
    goal: string;
    current_baseline: Record<string, number>;
    target_metrics: Record<string, number>;
    action_items: ActionItem[];
    tracking_frequency: string;
    estimated_duration_weeks: number;
    created_at: string;
    target_completion_date: string;
    status: 'active' | 'completed' | 'abandoned';
}

interface ImprovementPlanViewProps {
    uid: string;
    onClose: () => void;
    apiBaseUrl: string;
}

export const ImprovementPlanView: React.FC<ImprovementPlanViewProps> = ({
    uid,
    onClose,
    apiBaseUrl
}) => {
    const [plan, setPlan] = useState<ImprovementPlan | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [generating, setGenerating] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    const [planHistory, setPlanHistory] = useState<ImprovementPlan[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [habitsCreated, setHabitsCreated] = useState(false);
    const [createdHabitActionIds, setCreatedHabitActionIds] = useState<Set<string>>(new Set());

    useEffect(() => {
        loadActivePlan();
    }, [uid]);

    const loadActivePlan = async () => {
        try {
            setLoading(true);
            const response = await fetch(`${apiBaseUrl}/v1/improvements/plan/active?uid=${uid}`);

            if (response.ok) {
                const data = await response.json();
                setPlan(data);
            } else if (response.status === 404 || response.status === 204) {
                setPlan(null);
            } else {
                throw new Error('Failed to load plan');
            }
        } catch (err) {
            console.error('Error loading plan:', err);
            setError('Failed to load improvement plan');
        } finally {
            setLoading(false);
        }
    };

    const generateNewPlan = async () => {
        try {
            setGenerating(true);
            setError(null);

            const response = await fetch(`${apiBaseUrl}/v1/improvements/plan/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    uid,
                    duration_weeks: 2
                })
            });

            if (response.ok) {
                const data = await response.json();
                setPlan(data);
            } else {
                throw new Error('Failed to generate plan');
            }
        } catch (err) {
            console.error('Error generating plan:', err);
            setError('Failed to generate improvement plan');
        } finally {
            setGenerating(false);
        }
    };

    const loadPlanHistory = async () => {
        try {
            setHistoryLoading(true);
            const response = await fetch(`${apiBaseUrl}/v1/improvements/plan/history?uid=${uid}&limit=10`);

            if (response.ok) {
                const data = await response.json();
                setPlanHistory(data);
            } else {
                throw new Error('Failed to load plan history');
            }
        } catch (err) {
            console.error('Error loading plan history:', err);
        } finally {
            setHistoryLoading(false);
        }
    };

    const toggleActionCompletion = async (actionId: string, currentStatus: boolean) => {
        if (!plan) return;

        try {
            const response = await fetch(`${apiBaseUrl}/v1/improvements/plan/action/update`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    uid,
                    plan_id: plan.plan_id,
                    action_id: actionId,
                    completed: !currentStatus
                })
            });

            if (response.ok) {
                // Update local state
                setPlan({
                    ...plan,
                    action_items: plan.action_items.map(item =>
                        item.id === actionId ? { ...item, completed: !currentStatus } : item
                    )
                });
            }
        } catch (err) {
            console.error('Error updating action:', err);
        }
    };

    const viewPlanFromHistory = (historicalPlan: ImprovementPlan) => {
        setPlan(historicalPlan);
        setShowHistory(false);
    };

    const createHabitFromAction = async (actionId: string, actionTitle: string, actionDescription: string, actionCategory: string) => {
        if (!plan) return;

        try {
            // Map action category to habit category
            const categoryMap: Record<string, string> = {
                'ergonomic_setup': 'ergonomic',
                'habit': 'awareness',
                'exercise': 'exercise',
                'awareness': 'awareness',
                'awareness_training': 'awareness',
                'posture_training': 'exercise',
                'stretching': 'exercise',
                'break_reminder': 'break'
            };

            const habitCategory = categoryMap[actionCategory] || 'awareness';

            const response = await fetch(`${apiBaseUrl}/v1/improvements/habits/create`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    uid,
                    name: actionTitle,
                    description: actionDescription,
                    category: habitCategory,
                    frequency: 'daily',
                    reminder_time: '09:00',
                    plan_id: plan.plan_id,
                    action_id: actionId
                })
            });

            if (response.ok) {
                setHabitsCreated(true);
                setTimeout(() => setHabitsCreated(false), 3000);
                // Track that this action's habit has been created
                setCreatedHabitActionIds(prev => new Set(prev).add(actionId));
            } else {
                throw new Error('Failed to create habit');
            }
        } catch (err) {
            console.error('Error creating habit:', err);
            setError('Failed to create habit');
        }
    };

    const getPriorityColor = (priority: string) => {
        switch (priority) {
            case 'high': return 'bg-red-100 text-red-800 border-red-300';
            case 'medium': return 'bg-yellow-100 text-yellow-800 border-yellow-300';
            case 'low': return 'bg-green-100 text-green-800 border-green-300';
            default: return 'bg-gray-100 text-gray-800 border-gray-300';
        }
    };

    const getCategoryIcon = (category: string) => {
        switch (category) {
            case 'ergonomic_setup': return '🪑';
            case 'habit': return '📅';
            case 'exercise': return '💪';
            case 'awareness': return '🧠';
            default: return '📋';
        }
    };

    const completedActions = plan?.action_items.filter(a => a.completed).length || 0;
    const totalActions = plan?.action_items.length || 0;
    const progressPct = totalActions > 0 ? (completedActions / totalActions) * 100 : 0;

    return (
        <div
            className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-labelledby="improvement-plan-title"
        >
            <div
                className="bg-white rounded-xl shadow-2xl w-full max-w-4xl text-gray-700 border border-slate-700 flex flex-col max-h-[90vh]"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <header className="flex justify-between items-center p-4 border-b border-green-200 shrink-0">
                    <h2 id="improvement-plan-title" className="text-xl font-bold text-gray-900">
                        Personal Improvement Plan
                    </h2>
                    <button
                        onClick={onClose}
                        className="p-1 rounded-full hover:bg-green-50 transition-colors"
                        aria-label="Close improvement plan"
                    >
                        <XIcon className="w-6 h-6" />
                    </button>
                </header>

                {/* Content */}
                <main className="flex-grow p-6 overflow-y-auto">
                    {loading ? (
                        <div className="flex items-center justify-center h-64">
                            <div className="text-gray-500 text-lg">Loading plan...</div>
                        </div>
                    ) : error ? (
                        <div className="flex flex-col items-center justify-center h-64">
                            <div className="text-red-500 text-lg mb-4">{error}</div>
                            <button
                                onClick={loadActivePlan}
                                className="px-4 py-2 bg-sky-600 text-white rounded-lg hover:bg-sky-700"
                            >
                                Retry
                            </button>
                        </div>
                    ) : !plan ? (
                        <div className="flex flex-col items-center justify-center h-64">
                            <p className="text-gray-500 text-lg mb-4">No active improvement plan</p>
                            <button
                                onClick={generateNewPlan}
                                disabled={generating}
                                className="px-6 py-3 bg-sky-600 text-white rounded-lg hover:bg-sky-700 disabled:opacity-50"
                            >
                                {generating ? 'Generating...' : 'Generate Improvement Plan'}
                            </button>
                        </div>
                    ) : (
                        <>
                            {/* Goal & Progress */}
                            <div className="bg-green-50 rounded-lg p-4 mb-6">
                                <h3 className="text-lg font-bold text-gray-900 mb-2">
                                    🎯 {plan.goal}
                                </h3>
                                <div className="flex items-center gap-4 mb-2">
                                    <div className="flex-grow bg-gray-200 rounded-full h-3">
                                        <div
                                            className="bg-sky-600 h-3 rounded-full transition-all"
                                            style={{ width: `${progressPct}%` }}
                                        />
                                    </div>
                                    <span className="text-sm font-semibold text-gray-700">
                                        {completedActions}/{totalActions} completed
                                    </span>
                                </div>
                                <div className="text-sm text-gray-600">
                                    Duration: {plan.estimated_duration_weeks} weeks •
                                    Target: {new Date(plan.target_completion_date).toLocaleDateString()}
                                </div>
                            </div>

                            {/* Baseline vs Target */}
                            <div className="grid grid-cols-2 gap-4 mb-6">
                                <div className="bg-orange-50 rounded-lg p-4">
                                    <h4 className="font-semibold text-gray-700 mb-2">Current Baseline</h4>
                                    {Object.entries(plan.current_baseline).map(([key, value]) => (
                                        <div key={key} className="text-sm text-gray-600">
                                            {key.replace(/_/g, ' ')}: <span className="font-semibold">{typeof value === 'number' ? value.toFixed(1) : value}</span>
                                        </div>
                                    ))}
                                </div>
                                <div className="bg-green-50 rounded-lg p-4">
                                    <h4 className="font-semibold text-gray-700 mb-2">Target Metrics</h4>
                                    {Object.entries(plan.target_metrics).map(([key, value]) => (
                                        <div key={key} className="text-sm text-gray-600">
                                            {key.replace(/_/g, ' ')}: <span className="font-semibold text-green-600">{typeof value === 'number' ? value.toFixed(1) : value}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Action Items */}
                            <h3 className="text-lg font-bold text-gray-900 mb-3">Action Items</h3>
                            <div className="space-y-3">
                                {plan.action_items.map(action => (
                                    <div
                                        key={action.id}
                                        className={`border-l-4 rounded-lg p-4 transition-all ${
                                            action.completed
                                                ? 'bg-green-50 border-green-500 opacity-75'
                                                : 'bg-white border-sky-500 shadow-sm'
                                        }`}
                                    >
                                        <div className="flex items-start gap-3">
                                            {/* Checkbox */}
                                            <button
                                                onClick={() => toggleActionCompletion(action.id, action.completed)}
                                                className={`mt-1 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${
                                                    action.completed
                                                        ? 'bg-green-500 border-green-500'
                                                        : 'border-gray-300 hover:border-sky-500'
                                                }`}
                                                aria-label={action.completed ? `Mark "${action.title}" as incomplete` : `Mark "${action.title}" as complete`}
                                            >
                                                {action.completed && <CheckIcon className="w-4 h-4 text-white" />}
                                            </button>

                                            <div className="flex-grow">
                                                {/* Title with category icon */}
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="text-xl">{getCategoryIcon(action.category)}</span>
                                                    <h4 className={`font-semibold ${action.completed ? 'line-through text-gray-500' : 'text-gray-900'}`}>
                                                        {action.title}
                                                    </h4>
                                                    <span className={`text-xs px-2 py-1 rounded-full border ${getPriorityColor(action.priority)}`}>
                                                        {action.priority}
                                                    </span>
                                                </div>

                                                {/* Description */}
                                                <p className="text-sm text-gray-600 mb-2">
                                                    {action.description}
                                                </p>

                                                {/* Meta info */}
                                                <div className="flex flex-wrap gap-4 text-xs text-gray-500 mb-2">
                                                    <span>📊 {action.estimated_impact}</span>
                                                    <span>✅ {action.verification_method}</span>
                                                    {action.due_date && (
                                                        <span>📅 Due: {new Date(action.due_date).toLocaleDateString()}</span>
                                                    )}
                                                </div>

                                                {/* Action Button */}
                                                <div className="flex gap-2 mt-2">
                                                    {createdHabitActionIds.has(action.id) ? (
                                                        <button
                                                            disabled
                                                            className="text-xs px-3 py-1 bg-gray-200 text-gray-500 rounded-md cursor-not-allowed"
                                                        >
                                                            ✓ Habit Created
                                                        </button>
                                                    ) : (
                                                        <button
                                                            onClick={() => createHabitFromAction(action.id, action.title, action.description, action.category)}
                                                            className="text-xs px-3 py-1 bg-purple-50 text-purple-700 rounded-md hover:bg-purple-100 transition-colors"
                                                        >
                                                            📋 Create Habit
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Success Message */}
                            {habitsCreated && (
                                <div className="mb-4 p-3 bg-green-100 border border-green-300 rounded-lg text-green-800 text-sm">
                                    ✓ Habits created successfully! Check the Habit Tracker to view them.
                                </div>
                            )}

                            {/* Footer Actions */}
                            <div className="mt-6 flex flex-wrap gap-3">
                                <button
                                    onClick={generateNewPlan}
                                    disabled={generating}
                                    className="px-4 py-2 bg-green-50 text-gray-700 rounded-lg hover:bg-green-100 disabled:opacity-50"
                                >
                                    Generate New Plan
                                </button>
                                <button
                                    onClick={() => {
                                        setShowHistory(true);
                                        loadPlanHistory();
                                    }}
                                    className="px-4 py-2 bg-sky-50 text-gray-700 rounded-lg hover:bg-sky-100"
                                >
                                    View History
                                </button>
                            </div>
                        </>
                    )}

                    {/* Plan History Modal */}
                    {showHistory && (
                        <div className="fixed inset-0 bg-black/50 z-10 flex items-center justify-center p-4">
                            <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[80vh] overflow-y-auto">
                                <div className="sticky top-0 bg-white border-b border-gray-200 p-4 flex justify-between items-center">
                                    <h3 className="text-lg font-bold text-gray-900">Plan History</h3>
                                    <button
                                        onClick={() => setShowHistory(false)}
                                        className="p-1 rounded-full hover:bg-gray-100"
                                        aria-label="Close plan history"
                                    >
                                        <XIcon className="w-5 h-5" />
                                    </button>
                                </div>

                                <div className="p-4">
                                    {historyLoading ? (
                                        <div className="text-center text-gray-500 py-8">Loading history...</div>
                                    ) : planHistory.length === 0 ? (
                                        <div className="text-center text-gray-500 py-8">No plan history found</div>
                                    ) : (
                                        <div className="space-y-3">
                                            {planHistory.map((historicalPlan) => (
                                                <div
                                                    key={historicalPlan.plan_id}
                                                    className={`border rounded-lg p-4 cursor-pointer transition-colors hover:bg-gray-50 ${
                                                        historicalPlan.status === 'active'
                                                            ? 'border-green-500 bg-green-50'
                                                            : 'border-gray-200'
                                                    }`}
                                                    onClick={() => viewPlanFromHistory(historicalPlan)}
                                                >
                                                    <div className="flex items-start justify-between mb-2">
                                                        <div className="flex-grow">
                                                            <h4 className="font-semibold text-gray-900">{historicalPlan.goal}</h4>
                                                            <p className="text-sm text-gray-600 mt-1">
                                                                Created: {new Date(historicalPlan.created_at).toLocaleDateString()}
                                                            </p>
                                                        </div>
                                                        <span
                                                            className={`text-xs px-2 py-1 rounded-full ${
                                                                historicalPlan.status === 'active'
                                                                    ? 'bg-green-100 text-green-800'
                                                                    : historicalPlan.status === 'completed'
                                                                    ? 'bg-blue-100 text-blue-800'
                                                                    : 'bg-gray-100 text-gray-800'
                                                            }`}
                                                        >
                                                            {historicalPlan.status}
                                                        </span>
                                                    </div>
                                                    <div className="text-sm text-gray-600">
                                                        {historicalPlan.action_items.filter(a => a.completed).length}/
                                                        {historicalPlan.action_items.length} actions completed
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
};
