
import React from 'react';
import type { Settings } from '../types';
import { XIcon } from './icons';
import { PRESET_CONFIGS } from '../utils/degradationDetector';

interface SettingsPanelProps {
    settings: Settings;
    setSettings: React.Dispatch<React.SetStateAction<Settings>>;
    onClose: () => void;
}

const SettingRow: React.FC<{ label: string; description?: string; children: React.ReactNode }> = ({ label, description, children }) => (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-green-200 pb-4">
        <div>
            <h4 className="font-semibold text-gray-900">{label}</h4>
            {description && <p className="text-sm text-gray-700 mt-1">{description}</p>}
        </div>
        <div className="mt-2 sm:mt-0 sm:ml-4 shrink-0">{children}</div>
    </div>
);

export const SettingsPanel: React.FC<SettingsPanelProps> = ({ settings, setSettings, onClose }) => {

    const handleThresholdChange = (key: 'score' | 'sittingTime', value: number) => {
        setSettings(s => ({
            ...s,
            alertThreshold: {
                ...s.alertThreshold,
                [key]: value
            }
        }));
    };

    const handlePresetSelect = (level: 'HIGH' | 'MIDDLE' | 'LOW') => {
        const preset = PRESET_CONFIGS[level];
        setSettings(s => ({
            ...s,
            degradationConfig: preset
        }));
    };

    const handleCustomDegradationChange = (key: 'threshold' | 'durationMinutes', value: number) => {
        setSettings(s => ({
            ...s,
            degradationConfig: {
                ...s.degradationConfig,
                level: 'CUSTOM',
                [key]: value
            }
        }));
    };

    return (
        <div 
            className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
        >
            <div 
                className="bg-white rounded-xl shadow-2xl w-full max-w-lg text-gray-700 border border-slate-700"
                onClick={e => e.stopPropagation()}
            >
                <header className="flex justify-between items-center p-4 border-b border-green-200">
                    <h2 id="settings-title" className="text-xl font-bold text-gray-900">Settings</h2>
                    <button 
                        onClick={onClose} 
                        className="p-1 rounded-full hover:bg-green-50 transition-colors"
                        aria-label="Close settings"
                    >
                        <XIcon className="w-6 h-6" />
                    </button>
                </header>

                <div className="p-6 space-y-6">
                     <SettingRow label="Sitting Time Alert" description="Get a reminder to stretch after this long.">
                         <div className="flex items-center space-x-3 w-full sm:w-48">
                           <input
                                type="range"
                                min="15"
                                max="120"
                                step="15"
                                value={settings.alertThreshold.sittingTime}
                                onChange={e => handleThresholdChange('sittingTime', parseInt(e.target.value, 10))}
                                className="w-full h-2 bg-green-50 rounded-lg appearance-none cursor-pointer accent-sky-500"
                                aria-label="Sitting time threshold in minutes"
                            />
                            <span className="font-mono text-sm bg-green-50 px-2 py-1 rounded w-16 text-center">{settings.alertThreshold.sittingTime} min</span>
                        </div>
                    </SettingRow>

                    <SettingRow label="Degradation Detection" description="Configure when AI detects posture deterioration and provides advice">
                        <div className="flex flex-col space-y-2 w-full">
                            <div className="grid grid-cols-4 gap-2">
                                {(['HIGH', 'MIDDLE', 'LOW', 'CUSTOM'] as const).map((level) => (
                                    <button
                                        key={level}
                                        onClick={() => level === 'CUSTOM' ? setSettings(s => ({...s, degradationConfig: {...s.degradationConfig, level: 'CUSTOM'}})) : handlePresetSelect(level)}
                                        className={`px-3 py-2 text-sm font-semibold rounded transition-colors ${
                                            settings.degradationConfig.level === level
                                                ? 'bg-sky-500 text-white'
                                                : 'bg-green-50 text-gray-600 hover:bg-green-100'
                                        }`}
                                    >
                                        {level}
                                    </button>
                                ))}
                            </div>
                            <div className="text-xs text-gray-500">
                                {settings.degradationConfig.level === 'HIGH' && '⚡ Score < 90 for 1 min → Alert'}
                                {settings.degradationConfig.level === 'MIDDLE' && '⚖️ Score < 85 for 3 min → Alert'}
                                {settings.degradationConfig.level === 'LOW' && '🌙 Score < 80 for 5 min → Alert'}
                                {settings.degradationConfig.level === 'CUSTOM' &&
                                    `⚙️ Score < ${settings.degradationConfig.threshold} for ${settings.degradationConfig.durationMinutes} min → Alert`}
                            </div>
                            {settings.degradationConfig.level === 'CUSTOM' && (
                                <div className="space-y-2 pt-2 border-t border-green-200">
                                    <div className="flex items-center space-x-3">
                                        <label className="text-xs text-gray-600 w-24">Threshold:</label>
                                        <input
                                            type="range"
                                            min="70"
                                            max="95"
                                            step="5"
                                            value={settings.degradationConfig.threshold}
                                            onChange={e => handleCustomDegradationChange('threshold', parseInt(e.target.value, 10))}
                                            className="flex-1 h-2 bg-green-50 rounded-lg appearance-none cursor-pointer accent-sky-500"
                                            aria-label="Degradation detection threshold"
                                        />
                                        <span className="font-mono text-xs bg-green-50 px-2 py-1 rounded w-12 text-center">
                                            {settings.degradationConfig.threshold}
                                        </span>
                                    </div>
                                    <div className="flex items-center space-x-3">
                                        <label className="text-xs text-gray-600 w-24">Duration:</label>
                                        <input
                                            type="range"
                                            min="1"
                                            max="10"
                                            step="1"
                                            value={settings.degradationConfig.durationMinutes}
                                            aria-label="Degradation detection duration in minutes"
                                            onChange={e => handleCustomDegradationChange('durationMinutes', parseInt(e.target.value, 10))}
                                            className="flex-1 h-2 bg-green-50 rounded-lg appearance-none cursor-pointer accent-sky-500"
                                        />
                                        <span className="font-mono text-xs bg-green-50 px-2 py-1 rounded w-12 text-center">
                                            {settings.degradationConfig.durationMinutes}m
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </SettingRow>
                </div>
            </div>
        </div>
    );
};