import React, { useState, useEffect } from 'react';
import { XIcon, CheckIcon } from './icons';

interface Habit {
    habit_id: string;
    user_id: string;
    name: string;
    description: string;
    category: 'ergonomic' | 'exercise' | 'break' | 'awareness';
    frequency: 'daily' | 'weekly' | 'workdays';
    target_days_per_week: number;
    created_at: string;
    current_streak: number;
    longest_streak: number;
    total_completions: number;
    last_completed_date: string | null;
    reminder_enabled: boolean;
    reminder_time: string;
    plan_id: string | null;
    action_id: string | null;
    active: boolean;
}

interface HabitStats {
    habit_id: string;
    completion_rate_7days: number;
    completion_rate_30days: number;
    current_streak: number;
    longest_streak: number;
    total_completions: number;
    last_7_days: boolean[];
    next_reminder: string | null;
}

interface DailySummary {
    date: string;
    total_habits: number;
    completed: number;
    pending: number;
    completion_rate: number;
    completed_habits: Habit[];
    pending_habits: Habit[];
}

interface HabitTrackerViewProps {
    uid: string;
    onClose: () => void;
    apiBaseUrl: string;
}

export const HabitTrackerView: React.FC<HabitTrackerViewProps> = ({
    uid,
    onClose,
    apiBaseUrl
}) => {
    const [habits, setHabits] = useState<Habit[]>([]);
    const [dailySummary, setDailySummary] = useState<DailySummary | null>(null);
    const [selectedHabit, setSelectedHabit] = useState<string | null>(null);
    const [habitStats, setHabitStats] = useState<Record<string, HabitStats>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        loadHabits();
        loadDailySummary();
    }, [uid]);

    const loadHabits = async () => {
        try {
            setLoading(true);
            const response = await fetch(`${apiBaseUrl}/v1/improvements/habits/list?uid=${uid}&active_only=true`);

            if (response.ok) {
                const data = await response.json();
                setHabits(data);

                // Load stats for all habits in parallel
                if (data.length > 0) {
                    await Promise.all(data.map((habit: any) => loadHabitStats(habit.habit_id)));
                }
            } else {
                throw new Error('Failed to load habits');
            }
        } catch (err) {
            console.error('Error loading habits:', err);
            setError('Failed to load habits');
        } finally {
            setLoading(false);
        }
    };

    const loadDailySummary = async () => {
        try {
            const response = await fetch(`${apiBaseUrl}/v1/improvements/habits/daily-summary?uid=${uid}`);

            if (response.ok) {
                const data = await response.json();
                setDailySummary(data);
            }
        } catch (err) {
            console.error('Error loading daily summary:', err);
        }
    };

    const loadHabitStats = async (habitId: string) => {
        try {
            const response = await fetch(`${apiBaseUrl}/v1/improvements/habits/stats?uid=${uid}&habit_id=${habitId}`);

            if (response.ok) {
                const data = await response.json();
                setHabitStats(prev => ({
                    ...prev,
                    [habitId]: data
                }));
            }
        } catch (err) {
            console.error(`Error loading stats for habit ${habitId}:`, err);
        }
    };

    const trackCompletion = async (habitId: string) => {
        try {
            console.log('📝 Tracking habit completion:', { uid, habit_id: habitId });

            const response = await fetch(`${apiBaseUrl}/v1/improvements/habits/track`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    uid,
                    habit_id: habitId,
                    completion_date: null,  // Let backend use today's date
                    notes: null,
                    photo_url: null
                })
            });

            if (response.ok) {
                console.log('✅ Habit tracked successfully');
                // Reload habits and summary
                await loadHabits();
                await loadDailySummary();
                await loadHabitStats(habitId);
            } else {
                const errorText = await response.text();
                console.error('❌ Failed to track habit:', response.status, errorText);
                alert(`Failed to complete habit: ${response.status}\n${errorText}`);
            }
        } catch (err) {
            console.error('❌ Error tracking completion:', err);
            alert(`Error: ${err instanceof Error ? err.message : 'Unknown error'}`);
        }
    };

    const deleteHabit = async (habitId: string) => {
        if (!confirm('Are you sure you want to delete this habit?')) {
            return;
        }

        try {
            const response = await fetch(`${apiBaseUrl}/v1/improvements/habits/${habitId}?uid=${uid}`, {
                method: 'DELETE'
            });

            if (response.ok) {
                // Reload habits and summary
                await loadHabits();
                await loadDailySummary();
            }
        } catch (err) {
            console.error('Error deleting habit:', err);
        }
    };

    const getCategoryColor = (category: string) => {
        switch (category) {
            case 'ergonomic': return 'bg-blue-100 text-blue-800';
            case 'exercise': return 'bg-purple-100 text-purple-800';
            case 'break': return 'bg-green-100 text-green-800';
            case 'awareness': return 'bg-yellow-100 text-yellow-800';
            default: return 'bg-gray-100 text-gray-800';
        }
    };

    const getCategoryIcon = (category: string) => {
        switch (category) {
            case 'ergonomic': return '🪑';
            case 'exercise': return '💪';
            case 'break': return '☕';
            case 'awareness': return '🧠';
            default: return '📋';
        }
    };

    const isCompletedToday = (habit: Habit) => {
        if (!dailySummary) return false;
        return dailySummary.completed_habits.some(h => h.habit_id === habit.habit_id);
    };

    return (
        <div
            className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-labelledby="habit-tracker-title"
        >
            <div
                className="bg-white rounded-xl shadow-2xl w-full max-w-5xl text-gray-700 border border-slate-700 flex flex-col max-h-[90vh]"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <header className="flex justify-between items-center p-4 border-b border-green-200 shrink-0">
                    <h2 id="habit-tracker-title" className="text-xl font-bold text-gray-900">
                        Habit Tracker
                    </h2>
                    <button
                        onClick={onClose}
                        className="p-1 rounded-full hover:bg-green-50 transition-colors"
                        aria-label="Close habit tracker"
                    >
                        <XIcon className="w-6 h-6" />
                    </button>
                </header>

                {/* Content */}
                <main className="flex-grow p-6 overflow-y-auto">
                    {loading ? (
                        <div className="flex items-center justify-center h-64">
                            <div className="text-gray-500 text-lg">Loading habits...</div>
                        </div>
                    ) : error ? (
                        <div className="flex flex-col items-center justify-center h-64">
                            <div className="text-red-500 text-lg mb-4">{error}</div>
                            <button
                                onClick={loadHabits}
                                className="px-4 py-2 bg-sky-600 text-white rounded-lg hover:bg-sky-700"
                            >
                                Retry
                            </button>
                        </div>
                    ) : (
                        <>
                            {/* Daily Summary */}
                            {dailySummary && (
                                <div className="bg-green-50 rounded-lg p-4 mb-6">
                                    <h3 className="text-lg font-bold text-gray-900 mb-3">Today's Progress</h3>
                                    <div className="grid grid-cols-4 gap-4 mb-3">
                                        <div className="text-center">
                                            <div className="text-3xl font-bold text-gray-900">{dailySummary.total_habits}</div>
                                            <div className="text-xs text-gray-500">Total Habits</div>
                                        </div>
                                        <div className="text-center">
                                            <div className="text-3xl font-bold text-green-600">{dailySummary.completed}</div>
                                            <div className="text-xs text-gray-500">Completed</div>
                                        </div>
                                        <div className="text-center">
                                            <div className="text-3xl font-bold text-orange-600">{dailySummary.pending}</div>
                                            <div className="text-xs text-gray-500">Pending</div>
                                        </div>
                                        <div className="text-center">
                                            <div className="text-3xl font-bold text-sky-600">
                                                {Math.round(dailySummary.completion_rate * 100)}%
                                            </div>
                                            <div className="text-xs text-gray-500">Completion Rate</div>
                                        </div>
                                    </div>
                                    <div className="flex-grow bg-gray-200 rounded-full h-2">
                                        <div
                                            className="bg-sky-600 h-2 rounded-full transition-all"
                                            style={{ width: `${dailySummary.completion_rate * 100}%` }}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Habits List */}
                            {habits.length === 0 ? (
                                <div className="text-center text-gray-500 py-12">
                                    <p className="text-lg mb-2">No habits tracked yet</p>
                                    <p className="text-sm">Create an improvement plan to start tracking habits</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {habits.map(habit => {
                                        const stats = habitStats[habit.habit_id];
                                        const completedToday = isCompletedToday(habit);

                                        return (
                                            <div
                                                key={habit.habit_id}
                                                className={`border rounded-lg p-4 transition-all ${
                                                    completedToday
                                                        ? 'bg-green-50 border-green-300'
                                                        : 'bg-white border-gray-200 hover:border-sky-300'
                                                }`}
                                            >
                                                <div className="flex items-start gap-4">
                                                    {/* Checkbox */}
                                                    <button
                                                        onClick={() => !completedToday && trackCompletion(habit.habit_id)}
                                                        disabled={completedToday}
                                                        className={`mt-1 w-8 h-8 rounded-full border-2 flex items-center justify-center transition-colors ${
                                                            completedToday
                                                                ? 'bg-green-500 border-green-500 cursor-default'
                                                                : 'border-gray-300 hover:border-sky-500 cursor-pointer'
                                                        }`}
                                                    >
                                                        {completedToday && <CheckIcon className="w-5 h-5 text-white" />}
                                                    </button>

                                                    {/* Content */}
                                                    <div className="flex-grow">
                                                        {/* Title and category */}
                                                        <div className="flex items-center gap-2 mb-1">
                                                            <span className="text-xl">{getCategoryIcon(habit.category)}</span>
                                                            <h4 className="font-semibold text-gray-900 flex-grow">{habit.name}</h4>
                                                            <span className={`text-xs px-2 py-1 rounded-full ${getCategoryColor(habit.category)}`}>
                                                                {habit.category}
                                                            </span>
                                                            <span className="text-xs text-gray-500">
                                                                {habit.frequency === 'daily' ? '📅 Daily' :
                                                                 habit.frequency === 'weekly' ? '📆 Weekly' :
                                                                 '📋 Workdays'}
                                                            </span>
                                                            <button
                                                                onClick={() => deleteHabit(habit.habit_id)}
                                                                className="ml-2 p-1 text-red-500 hover:bg-red-50 rounded transition-colors"
                                                                title="Delete habit"
                                                            >
                                                                🗑️
                                                            </button>
                                                        </div>

                                                        {/* Description */}
                                                        <p className="text-sm text-gray-600 mb-3">{habit.description}</p>

                                                        {/* Stats */}
                                                        {stats && (
                                                            <div className="grid grid-cols-4 gap-3 mb-2">
                                                                <div className="text-center bg-orange-50 rounded p-2">
                                                                    <div className="text-lg font-bold text-orange-600">
                                                                        {stats.current_streak}
                                                                    </div>
                                                                    <div className="text-xs text-gray-500">Current Streak</div>
                                                                </div>
                                                                <div className="text-center bg-purple-50 rounded p-2">
                                                                    <div className="text-lg font-bold text-purple-600">
                                                                        {stats.longest_streak}
                                                                    </div>
                                                                    <div className="text-xs text-gray-500">Best Streak</div>
                                                                </div>
                                                                <div className="text-center bg-blue-50 rounded p-2">
                                                                    <div className="text-lg font-bold text-blue-600">
                                                                        {Math.round(stats.completion_rate_7days * 100)}%
                                                                    </div>
                                                                    <div className="text-xs text-gray-500">7-Day Rate</div>
                                                                </div>
                                                                <div className="text-center bg-green-50 rounded p-2">
                                                                    <div className="text-lg font-bold text-green-600">
                                                                        {stats.total_completions}
                                                                    </div>
                                                                    <div className="text-xs text-gray-500">Total</div>
                                                                </div>
                                                            </div>
                                                        )}

                                                        {/* Last 7 days visualization */}
                                                        {stats && (
                                                            <div className="flex items-center gap-1">
                                                                <span className="text-xs text-gray-500 mr-2">Last 7 days:</span>
                                                                {stats.last_7_days.map((completed, idx) => (
                                                                    <div
                                                                        key={idx}
                                                                        className={`w-6 h-6 rounded ${
                                                                            completed ? 'bg-green-500' : 'bg-gray-200'
                                                                        }`}
                                                                        title={completed ? 'Completed' : 'Not completed'}
                                                                    />
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </>
                    )}
                </main>
            </div>
        </div>
    );
};
