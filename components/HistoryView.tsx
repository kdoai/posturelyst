import React, { useState, useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import type { PostureSession, PostureStatus } from '../types';
import { XIcon } from './icons';

interface HistoryViewProps {
    sessions: PostureSession[];
    onClose: () => void;
}

type PeriodFilter = 'all' | 'week' | 'month' | '3months';

export const HistoryView: React.FC<HistoryViewProps> = ({ sessions, onClose }) => {
    const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all');
    const [excludeGood, setExcludeGood] = useState(false);

    // Filter sessions by selected period
    const filteredSessions = useMemo(() => {
        const now = Date.now();
        const periods: Record<PeriodFilter, number> = {
            all: Infinity,
            week: 7 * 24 * 60 * 60 * 1000,
            month: 30 * 24 * 60 * 60 * 1000,
            '3months': 90 * 24 * 60 * 60 * 1000,
        };

        const cutoff = now - periods[periodFilter];
        return sessions.filter(s => s.startTime >= cutoff);
    }, [sessions, periodFilter]);

    // Calculate max, average, and min values for each session
    const chartData = filteredSessions.map((session, index) => {
        const sessionDate = new Date(session.startTime).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });

        return {
            name: `#${filteredSessions.length - index}`,
            fullDate: sessionDate,
            label: session.label || sessionDate,
            max: Math.round(session.stats.maxScore),
            avg: Math.round(session.stats.avgScore),
            min: Math.round(session.stats.minScore),
        };
    }).reverse(); // Display oldest first

    const overallAverage = filteredSessions.length > 0
        ? Math.round(filteredSessions.reduce((acc, s) => acc + s.stats.avgScore, 0) / filteredSessions.length)
        : 0;

    // Aggregate counts for every posture status
    const aggregatedStatusBreakdown = useMemo(() => {
        const breakdown: Record<PostureStatus | 'NOT_DETECTED', number> = {
            GOOD: 0,
            FORWARD_HEAD: 0,
            UNEVEN_SHOULDERS: 0,
            LOOKING_DOWN: 0,
            HEAD_TILT_LEFT: 0,
            HEAD_TILT_RIGHT: 0,
            LOOKING_LEFT: 0,
            LOOKING_RIGHT: 0,
            NOT_DETECTED: 0,
        };

        filteredSessions.forEach(session => {
            if (session.stats?.statusBreakdown) {
                Object.entries(session.stats.statusBreakdown).forEach(([status, count]) => {
                    const key = status as PostureStatus | 'NOT_DETECTED';
                    if (breakdown[key] !== undefined && typeof count === 'number') {
                        breakdown[key] = (breakdown[key] as number) + count;
                    }
                });
            }
        });

        return breakdown;
    }, [filteredSessions]);

    // Pie chart data
    const statusLabels: Record<string, string> = {
        GOOD: 'Good',
        FORWARD_HEAD: 'Forward Head',
        UNEVEN_SHOULDERS: 'Uneven Shoulders',
        LOOKING_DOWN: 'Looking Down',
        HEAD_TILT_LEFT: 'Head Tilt Left',
        HEAD_TILT_RIGHT: 'Head Tilt Right',
        LOOKING_LEFT: 'Looking Left',
        LOOKING_RIGHT: 'Looking Right',
        NOT_DETECTED: 'Not Detected',
    };

    const statusColors: Record<string, string> = {
        GOOD: '#10b981',
        FORWARD_HEAD: '#ef4444',
        UNEVEN_SHOULDERS: '#f59e0b',
        LOOKING_DOWN: '#f97316',
        HEAD_TILT_LEFT: '#eab308',
        HEAD_TILT_RIGHT: '#eab308',
        LOOKING_LEFT: '#3b82f6',
        LOOKING_RIGHT: '#3b82f6',
        NOT_DETECTED: '#6b7280',
    };

    const totalDataPoints = Object.values(aggregatedStatusBreakdown).reduce((sum, count) => (sum as number) + (count as number), 0);

    // Calculate total usage days
    const uniqueDays = useMemo(() => {
        const daySet = new Set<string>();
        filteredSessions.forEach(session => {
            const date = new Date(session.startTime);
            const dayKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
            daySet.add(dayKey);
        });
        return daySet.size;
    }, [filteredSessions]);

    // Calculate total usage time
    const totalUsageTime = useMemo(() => {
        const totalSeconds = filteredSessions.reduce((sum, session) => sum + session.duration, 0);
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);

        if (hours > 0) {
            return `${hours}h ${minutes}m`;
        } else {
            return `${minutes}m`;
        }
    }, [filteredSessions]);

    // Calculate pie chart data with optional Good exclusion
    const pieChartData = useMemo(() => {
        const filteredBreakdown = excludeGood
            ? Object.entries(aggregatedStatusBreakdown).filter(([status]) => status !== 'GOOD')
            : Object.entries(aggregatedStatusBreakdown);

        const filteredTotal = filteredBreakdown.reduce((sum, [_, count]) => sum + (count as number), 0);

        return filteredBreakdown
            .filter(([_, count]) => (count as number) > 0)
            .map(([status, count]) => ({
                name: statusLabels[status] || status,
                value: count as number,
                percentage: filteredTotal > 0 ? (((count as number) / filteredTotal) * 100).toFixed(1) : '0.0',
                color: statusColors[status] || '#6b7280'
            }));
    }, [aggregatedStatusBreakdown, excludeGood]);

    return (
        <div 
            className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-labelledby="history-title"
        >
            <div
                className="bg-white rounded-xl shadow-2xl w-full max-w-6xl text-gray-700 border border-slate-700 flex flex-col max-h-[90vh]"
                onClick={e => e.stopPropagation()}
            >
                <header className="flex justify-between items-center p-4 border-b border-green-200 shrink-0">
                    <h2 id="history-title" className="text-xl font-bold text-gray-900">Posture History Dashboard</h2>
                    <button
                        onClick={onClose}
                        className="p-1 rounded-full hover:bg-green-50 transition-colors"
                        aria-label="Close history"
                    >
                        <XIcon className="w-6 h-6" />
                    </button>
                </header>

                <main className="w-full flex-grow p-6 overflow-y-auto">
                     {sessions.length === 0 ? (
                        <div className="flex items-center justify-center h-full">
                            <p className="text-gray-500 text-lg">No session data available. Start analyzing to record your posture!</p>
                        </div>
                    ) : (
                        <>
                        {/* Period Filter */}
                        <div className="flex justify-center gap-2 mb-6">
                            {[
                                { key: 'all' as PeriodFilter, label: 'All Time' },
                                { key: 'week' as PeriodFilter, label: '1 Week' },
                                { key: 'month' as PeriodFilter, label: '1 Month' },
                                { key: '3months' as PeriodFilter, label: '3 Months' },
                            ].map(({ key, label }) => (
                                <button
                                    key={key}
                                    onClick={() => setPeriodFilter(key)}
                                    className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                                        periodFilter === key
                                            ? 'bg-sky-600 text-white'
                                            : 'bg-green-50 text-gray-600 hover:bg-green-100'
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>

                        {/* Summary Cards */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                            <div className="bg-green-50 rounded-lg p-4 text-center">
                                <p className="text-gray-500 text-sm mb-1">Average Score</p>
                                <p className={`text-4xl font-bold ${overallAverage > 75 ? 'text-green-400' : overallAverage > 50 ? 'text-yellow-400' : 'text-red-400'}`}>
                                    {overallAverage}
                                </p>
                            </div>
                            <div className="bg-green-50 rounded-lg p-4 text-center">
                                <p className="text-gray-500 text-sm mb-1">Usage Days</p>
                                <p className="text-4xl font-bold text-emerald-400">
                                    {uniqueDays}
                                </p>
                            </div>
                            <div className="bg-green-50 rounded-lg p-4 text-center">
                                <p className="text-gray-500 text-sm mb-1">Sessions</p>
                                <p className="text-4xl font-bold text-emerald-500">
                                    {filteredSessions.length}
                                </p>
                            </div>
                            <div className="bg-green-50 rounded-lg p-4 text-center">
                                <p className="text-gray-500 text-sm mb-1">Total Usage Time</p>
                                <p className="text-3xl font-bold text-purple-400">
                                    {totalUsageTime}
                                </p>
                            </div>
                        </div>

                        {/* Charts Grid */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
                            {/* Line Chart */}
                            <div className="bg-green-50 rounded-lg p-4">
                                <h3 className="text-lg font-bold text-gray-700 mb-2">Score Trend</h3>
                                <ResponsiveContainer width="100%" height={200}>
                                    <LineChart
                                        data={chartData}
                                        margin={{
                                            top: 5, right: 30, left: 20, bottom: 5,
                                        }}
                                    >
                                        <CartesianGrid strokeDasharray="3 3" stroke="#d1fae5" />
                                        <XAxis
                                            dataKey="name"
                                            stroke="#6b7280"
                                            tick={{ fill: '#6b7280', fontSize: 12 }}
                                        />
                                        <YAxis
                                            domain={[0, 100]}
                                            stroke="#6b7280"
                                            tick={{ fill: '#6b7280', fontSize: 12 }}
                                        />
                                        <Tooltip
                                            contentStyle={{
                                                backgroundColor: '#1e293b',
                                                border: '1px solid #334155',
                                                color: '#e2e8f0',
                                                borderRadius: '8px',
                                            }}
                                            labelFormatter={(label, payload) => {
                                                if (payload && payload.length > 0) {
                                                    const item = payload[0].payload;
                                                    return `${item.label}`;
                                                }
                                                return label;
                                            }}
                                        />
                                        <Line
                                            type="monotone"
                                            dataKey="avg"
                                            stroke="#3b82f6"
                                            strokeWidth={3}
                                            dot={{ r: 4, fill: '#3b82f6' }}
                                            activeDot={{ r: 6 }}
                                            name="Average Score"
                                        />
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>

                            {/* Pie Chart */}
                            <div className="bg-green-50 rounded-lg p-4">
                                <div className="flex justify-between items-center mb-2">
                                    <h3 className="text-lg font-bold text-gray-700">Posture Status Breakdown</h3>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={excludeGood}
                                            onChange={(e) => setExcludeGood(e.target.checked)}
                                            className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
                                        />
                                        <span className="text-sm text-gray-600">Exclude "Good" posture</span>
                                    </label>
                                </div>
                                {pieChartData.length > 0 ? (
                                    <ResponsiveContainer width="100%" height={280}>
                                        <PieChart>
                                            <Pie
                                                data={pieChartData}
                                                cx="50%"
                                                cy="45%"
                                                labelLine={true}
                                                label={({ cx, cy, midAngle, innerRadius, outerRadius, percentage }) => {
                                                    const RADIAN = Math.PI / 180;
                                                    const percentNum = parseFloat(percentage);

                                                    // Adjust radius based on percentage size
                                                    const radius = percentNum < 5 ? outerRadius + 35 : outerRadius + 30;
                                                    const x = cx + radius * Math.cos(-midAngle * RADIAN);
                                                    const y = cy + radius * Math.sin(-midAngle * RADIAN);

                                                    return (
                                                        <text
                                                            x={x}
                                                            y={y}
                                                            fill="#1f2937"
                                                            textAnchor={x > cx ? 'start' : 'end'}
                                                            dominantBaseline="central"
                                                            style={{
                                                                fontSize: percentNum < 5 ? '11px' : '13px',
                                                                fontWeight: '600'
                                                            }}
                                                        >
                                                            {`${percentage}%`}
                                                        </text>
                                                    );
                                                }}
                                                outerRadius={80}
                                                fill="#8884d8"
                                                dataKey="value"
                                            >
                                                {pieChartData.map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                                ))}
                                            </Pie>
                                            <Tooltip
                                                contentStyle={{
                                                    backgroundColor: '#1e293b',
                                                    border: '1px solid #334155',
                                                    borderRadius: '8px',
                                                    color: 'white',
                                                }}
                                                itemStyle={{
                                                    color: 'white',
                                                }}
                                                labelStyle={{
                                                    color: 'white',
                                                }}
                                                formatter={(value: number, name: string, props: any) => [
                                                    `${value} times (${props.payload.percentage}%)`,
                                                    name
                                                ]}
                                            />
                                            <Legend
                                                verticalAlign="bottom"
                                                height={50}
                                                wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }}
                                            />
                                        </PieChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="flex items-center justify-center h-[300px] text-gray-500">
                                        No data available
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="text-sm text-gray-500 bg-green-50 rounded-lg p-4">
                            <p>💡 Displaying aggregated data from all sessions within the selected period.</p>
                            <p className="mt-1">The pie chart shows the frequency of each posture status.</p>
                        </div>
                        </>
                     )}
                </main>
            </div>
        </div>
    );
};
