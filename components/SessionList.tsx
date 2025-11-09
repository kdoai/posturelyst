/**
 * Session List Component
 * P1.2: Session list UI component
 *
 * Displays session history list and enables selection and detail viewing
 */

import React, { useState, useEffect } from 'react';
import { PostureSession, SessionState } from '../types';
import { sessionManager } from '../services/sessionManager';

interface SessionListProps {
    onSessionSelect?: (session: PostureSession) => void;
    limit?: number;
}

export const SessionList: React.FC<SessionListProps> = ({ onSessionSelect, limit = 10 }) => {
    const [sessions, setSessions] = useState<PostureSession[]>([]);
    const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

    useEffect(() => {
        loadSessions();
    }, [limit]);

    const loadSessions = () => {
        const loadedSessions = sessionManager.getSessions(limit);
        setSessions(loadedSessions);
    };

    const handleSessionClick = (session: PostureSession) => {
        setSelectedSessionId(session.id);
        if (onSessionSelect) {
            onSessionSelect(session);
        }
    };

    const formatDate = (timestamp: number): string => {
        const date = new Date(timestamp);
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        if (date.toDateString() === today.toDateString()) {
            return 'Today';
        } else if (date.toDateString() === yesterday.toDateString()) {
            return 'Yesterday';
        } else {
            return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        }
    };

    const formatTime = (timestamp: number): string => {
        return new Date(timestamp).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const formatDuration = (seconds: number): string => {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);

        if (hours > 0) {
            return `${hours}h ${minutes}m`;
        } else {
            return `${minutes}m`;
        }
    };

    const getStateEmoji = (state: SessionState): string => {
        switch (state) {
            case SessionState.ACTIVE:
                return '⏱️';
            case SessionState.COMPLETED:
                return '✅';
            case SessionState.ANALYZING:
                return '🔄';
            case SessionState.PAUSED:
                return '⏸️';
            case SessionState.FAILED:
                return '❌';
            default:
                return '📝';
        }
    };

    const getScoreTrend = (score: number): string => {
        if (score >= 85) return '📈';
        if (score >= 70) return '➡️';
        return '📉';
    };

    const getScoreColor = (score: number): string => {
        if (score >= 85) return 'text-green-400';
        if (score >= 70) return 'text-yellow-400';
        return 'text-red-400';
    };

    if (sessions.length === 0) {
        return (
            <div className="bg-white rounded-lg p-6 text-center">
                <p className="text-gray-500">No session history</p>
                <p className="text-gray-400 text-sm mt-2">
                    Start a session with "Start Analysis"
                </p>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-lg p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-gray-900">Session History</h2>
                <button
                    onClick={loadSessions}
                    className="text-sm text-emerald-600 hover:text-blue-300"
                >
                    🔄 Refresh
                </button>
            </div>

            <div className="space-y-3">
                {sessions.map((session) => (
                    <div
                        key={session.id}
                        onClick={() => handleSessionClick(session)}
                        className={`
                            bg-green-50 rounded-lg p-4 cursor-pointer
                            transition-all duration-200
                            hover:bg-green-100 hover:shadow-lg
                            ${selectedSessionId === session.id ? 'ring-2 ring-blue-500' : ''}
                        `}
                    >
                        {/* Header */}
                        <div className="flex items-start justify-between mb-2">
                            <div className="flex items-center gap-2">
                                <span className="text-2xl">{getStateEmoji(session.state)}</span>
                                <div>
                                    <div className="text-sm text-gray-500">
                                        {formatDate(session.startTime)}
                                    </div>
                                    <div className="text-gray-700 font-medium">
                                        {session.label || 'Session'}
                                    </div>
                                </div>
                            </div>
                            <div className="text-right">
                                <div className={`text-2xl font-bold ${getScoreColor(session.stats.avgScore)}`}>
                                    {Math.round(session.stats.avgScore)}
                                </div>
                                <div className="text-xs text-gray-500">
                                    Average
                                </div>
                            </div>
                        </div>

                        {/* Details */}
                        <div className="flex items-center gap-4 text-sm text-gray-500">
                            <span>
                                🕐 {formatTime(session.startTime)}
                                {session.endTime && ` - ${formatTime(session.endTime)}`}
                            </span>
                            <span>
                                ⏱️ {formatDuration(session.duration)}
                            </span>
                            <span>
                                📊 {session.stats.dataPointsCount} pts
                            </span>
                        </div>

                        {/* Tags */}
                        {session.tags.length > 0 && (
                            <div className="flex gap-2 mt-2">
                                {session.tags.map((tag, idx) => (
                                    <span
                                        key={idx}
                                        className="text-xs bg-green-100 text-gray-600 px-2 py-1 rounded"
                                    >
                                        {tag}
                                    </span>
                                ))}
                            </div>
                        )}

                        {/* Trend indicator */}
                        {session.insights && (
                            <div className="mt-2 pt-2 border-t border-green-200">
                                <div className="flex items-center gap-2 text-sm">
                                    <span className="text-gray-500">Trend:</span>
                                    <span className={`
                                        ${session.insights.trend === 'improving' ? 'text-green-400' : ''}
                                        ${session.insights.trend === 'stable' ? 'text-yellow-400' : ''}
                                        ${session.insights.trend === 'deteriorating' ? 'text-red-400' : ''}
                                    `}>
                                        {session.insights.trend === 'improving' && '📈 Improving'}
                                        {session.insights.trend === 'stable' && '➡️ Stable'}
                                        {session.insights.trend === 'deteriorating' && '📉 Declining'}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>
                ))}
            </div>

            {sessions.length >= limit && (
                <div className="mt-4 text-center">
                    <p className="text-sm text-gray-500">
                        Showing latest {limit} sessions
                    </p>
                </div>
            )}
        </div>
    );
};
