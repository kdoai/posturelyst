/**
 * Session Detail Component
 * P1.2: Session detail UI component
 *
 * Displays detailed information for a selected session
 */

import React from 'react';
import { PostureSession } from '../types';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';

interface SessionDetailProps {
    session: PostureSession;
    onClose?: () => void;
}

export const SessionDetail: React.FC<SessionDetailProps> = ({ session, onClose }) => {
    const formatDate = (timestamp: number): string => {
        return new Date(timestamp).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const formatDuration = (seconds: number): string => {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const secs = seconds % 60;

        if (hours > 0) {
            return `${hours}h ${minutes}m ${secs}s`;
        } else if (minutes > 0) {
            return `${minutes}m ${secs}s`;
        } else {
            return `${secs}s`;
        }
    };

    // Prepare data for the charts
    const chartData = session.dataPoints.map((point, idx) => ({
        index: idx,
        score: point.score,
        normalizedScore: point.normalizedScore || point.score,
        timestamp: point.timestamp,
    }));

    const getScoreColor = (score: number): string => {
        if (score >= 85) return 'text-green-400';
        if (score >= 70) return 'text-yellow-400';
        return 'text-red-400';
    };

    const getTrendIcon = (trend?: 'improving' | 'stable' | 'deteriorating'): string => {
        switch (trend) {
            case 'improving':
                return '📈';
            case 'stable':
                return '➡️';
            case 'deteriorating':
                return '📉';
            default:
                return '📊';
        }
    };

    const getTrendColor = (trend?: 'improving' | 'stable' | 'deteriorating'): string => {
        switch (trend) {
            case 'improving':
                return 'text-green-400';
            case 'stable':
                return 'text-yellow-400';
            case 'deteriorating':
                return 'text-red-400';
            default:
                return 'text-gray-500';
        }
    };

    // Pie chart data preparation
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

    const pieChartData = session.stats?.statusBreakdown
        ? Object.entries(session.stats.statusBreakdown)
            .filter(([_, count]) => count > 0)
            .map(([status, count]) => ({
                name: statusLabels[status] || status,
                value: count,
                percentage: session.stats.dataPointsCount > 0
                    ? ((count / session.stats.dataPointsCount) * 100).toFixed(1)
                    : '0.0',
                color: statusColors[status] || '#6b7280'
            }))
        : [];

    // Find the most frequent bad posture (excluding GOOD and NOT_DETECTED)
    const worstPosture = session.stats?.statusBreakdown
        ? Object.entries(session.stats.statusBreakdown)
            .filter(([status, count]) => status !== 'GOOD' && status !== 'NOT_DETECTED' && count > 0)
            .sort((a, b) => b[1] - a[1])[0]
        : null;

    return (
        <div className="bg-white rounded-lg p-6">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h2 className="text-2xl font-bold text-gray-700">
                        {session.label || 'Session Details'}
                    </h2>
                    <p className="text-sm text-gray-500 mt-1">
                        {formatDate(session.startTime)}
                    </p>
                </div>
                {onClose && (
                    <button
                        onClick={onClose}
                        className="text-gray-500 hover:text-gray-700 text-2xl"
                    >
                        ×
                    </button>
                )}
            </div>

            {/* Statistics Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <div className="bg-green-50 rounded-lg p-4">
                    <div className="text-sm text-gray-500 mb-1">Average Score</div>
                    <div className={`text-3xl font-bold ${getScoreColor(session.stats.avgScore)}`}>
                        {Math.round(session.stats.avgScore)}
                    </div>
                </div>

                <div className="bg-green-50 rounded-lg p-4">
                    <div className="text-sm text-gray-500 mb-1">Duration</div>
                    <div className="text-2xl font-bold text-gray-700">
                        {formatDuration(session.duration)}
                    </div>
                </div>

                <div className="bg-green-50 rounded-lg p-4">
                    <div className="text-sm text-gray-500 mb-1">Data Points</div>
                    <div className="text-2xl font-bold text-gray-700">
                        {session.stats.dataPointsCount}
                    </div>
                </div>

                <div className="bg-green-50 rounded-lg p-4">
                    <div className="text-sm text-gray-500 mb-1">Main Issue</div>
                    {worstPosture ? (
                        <>
                            <div className="text-lg font-bold text-red-400">
                                {statusLabels[worstPosture[0]] || worstPosture[0]}
                            </div>
                            <div className="text-xs text-gray-400 mt-1">
                                {worstPosture[1]}x ({((worstPosture[1] / session.stats.dataPointsCount) * 100).toFixed(1)}%)
                            </div>
                        </>
                    ) : (
                        <div className="text-lg font-bold text-green-400">
                            None
                        </div>
                    )}
                </div>
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                {/* Score Chart */}
                <div className="bg-green-50 rounded-lg p-4">
                    <h3 className="text-lg font-bold text-gray-700 mb-4">Score Trend</h3>
                    <ResponsiveContainer width="100%" height={250}>
                        <LineChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#d1fae5" />
                            <XAxis
                                dataKey="index"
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
                                    backgroundColor: '#ffffff',
                                    border: '1px solid #d1fae5',
                                    borderRadius: '8px',
                                }}
                                labelStyle={{ color: '#374151' }}
                            />
                            <Line
                                type="monotone"
                                dataKey="score"
                                stroke="#10b981"
                                strokeWidth={2}
                                dot={false}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>

                {/* Status Breakdown Pie Chart */}
                <div className="bg-green-50 rounded-lg p-4">
                    <h3 className="text-lg font-bold text-gray-700 mb-4">Posture Status Breakdown</h3>
                    {pieChartData.length > 0 ? (
                        <ResponsiveContainer width="100%" height={250}>
                            <PieChart>
                                <Pie
                                    data={pieChartData}
                                    cx="50%"
                                    cy="50%"
                                    labelLine={true}
                                    label={({ percentage }) => `${percentage}%`}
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
                                        backgroundColor: '#ffffff',
                                        border: '1px solid #d1fae5',
                                        borderRadius: '8px',
                                    }}
                                    formatter={(value: number) => [`${value} times`, 'Count']}
                                />
                                <Legend
                                    verticalAlign="bottom"
                                    height={36}
                                    wrapperStyle={{ fontSize: '12px' }}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="flex items-center justify-center h-[250px] text-gray-500">
                            No data available
                        </div>
                    )}
                </div>
            </div>

            {/* Insights */}
            {session.insights && (
                <div className="bg-green-50 rounded-lg p-4 mb-6">
                    <div className="flex items-center gap-2 mb-3">
                        <span className="text-2xl">{getTrendIcon(session.insights.trend)}</span>
                        <h3 className="text-lg font-bold text-gray-700">AI Analysis Results</h3>
                    </div>

                    {/* Summary */}
                    <div className="mb-4">
                        <p className="text-gray-600">{session.insights.summary}</p>
                    </div>

                    {/* Trend */}
                    <div className="mb-4">
                        <span className="text-sm text-gray-500">Trend: </span>
                        <span className={`font-medium ${getTrendColor(session.insights.trend)}`}>
                            {session.insights.trend === 'improving' && 'Improving'}
                            {session.insights.trend === 'stable' && 'Stable'}
                            {session.insights.trend === 'deteriorating' && 'Deteriorating'}
                        </span>
                    </div>

                    {/* Key Findings */}
                    {session.insights.keyFindings.length > 0 && (
                        <div className="mb-4">
                            <h4 className="text-sm font-bold text-gray-600 mb-2">Key Findings</h4>
                            <ul className="list-disc list-inside space-y-1">
                                {session.insights.keyFindings.map((finding, idx) => (
                                    <li key={idx} className="text-sm text-gray-500">
                                        {finding}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Recommendations */}
                    {session.insights.recommendations.length > 0 && (
                        <div className="mb-4">
                            <h4 className="text-sm font-bold text-gray-600 mb-2">Recommendations</h4>
                            <ul className="list-disc list-inside space-y-1">
                                {session.insights.recommendations.map((rec, idx) => (
                                    <li key={idx} className="text-sm text-gray-500">
                                        {rec}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Evidence List */}
                    {session.insights.evidenceList && session.insights.evidenceList.length > 0 && (
                        <div className="mb-4">
                            <h4 className="text-sm font-bold text-gray-600 mb-2">Evidence Data</h4>
                            <div className="space-y-2">
                                {session.insights.evidenceList.map((evidence, idx) => (
                                    <div key={idx} className="bg-green-100 rounded p-2">
                                        <div className="text-sm text-gray-600">
                                            <span className="font-medium">{evidence.metric}</span>:
                                            {' '}
                                            {evidence.delta > 0 ? '+' : ''}
                                            {evidence.delta}
                                            {evidence.unit}
                                            {' '}
                                            ({evidence.comparison})
                                        </div>
                                        {evidence.note && (
                                            <div className="text-xs text-gray-500 mt-1">
                                                {evidence.note}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Comparison */}
                    {session.insights.comparison && (
                        <div className="bg-green-100 rounded-lg p-3">
                            <h4 className="text-sm font-bold text-gray-600 mb-2">
                                Comparison with {session.insights.comparison.comparedTo}
                            </h4>
                            <div className="text-sm text-gray-600 mb-2">
                                {session.insights.comparison.message}
                            </div>
                            <div className="text-xs text-gray-500">
                                {session.insights.comparison.metrics.interpretation}
                            </div>
                        </div>
                    )}

                    {/* Confidence */}
                    <div className="mt-4 pt-4 border-t border-green-200">
                        <div className="flex items-center justify-between text-sm">
                            <span className="text-gray-500">Confidence:</span>
                            <span className="text-gray-600 font-medium">
                                {Math.round(session.insights.confidence * 100)}%
                            </span>
                        </div>
                        <div className="text-xs text-gray-400 mt-1">
                            {session.insights.confidenceReason}
                        </div>
                    </div>
                </div>
            )}

            {/* Baseline Info */}
            <div className="bg-green-50 rounded-lg p-4">
                <h3 className="text-lg font-bold text-gray-700 mb-3">Baseline Information</h3>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <div className="text-sm text-gray-500">Session Start</div>
                        <div className="text-xl font-bold text-gray-700">
                            {Math.round(session.baseline.sessionStartScore)}
                        </div>
                    </div>
                    <div>
                        <div className="text-sm text-gray-500">Time of Day Baseline</div>
                        <div className="text-xl font-bold text-gray-700">
                            {Math.round(session.baseline.timeOfDayBaseline)}
                        </div>
                    </div>
                    <div>
                        <div className="text-sm text-gray-500">Change from Start</div>
                        <div className={`text-xl font-bold ${
                            session.stats.driftFromSessionStart > 0 ? 'text-green-400' : 'text-red-400'
                        }`}>
                            {session.stats.driftFromSessionStart > 0 ? '+' : ''}
                            {session.stats.driftFromSessionStart.toFixed(1)}
                        </div>
                    </div>
                    <div>
                        <div className="text-sm text-gray-500">vs Time of Day</div>
                        <div className={`text-xl font-bold ${
                            session.stats.driftFromTimeOfDayBaseline > 0 ? 'text-green-400' : 'text-red-400'
                        }`}>
                            {session.stats.driftFromTimeOfDayBaseline > 0 ? '+' : ''}
                            {session.stats.driftFromTimeOfDayBaseline.toFixed(1)}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
