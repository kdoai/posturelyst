import React, { useState, useRef, useEffect, useCallback } from 'react';
import type {
    PostureData,
    Advice,
    Settings,
    PostureMetrics,
    HeadOrientation,
    BaselineMetrics,
    PostureSession,
} from './types';
import { PostureStatus } from './types';
import { getAIAdvice } from './services/geminiService';
import { INITIAL_SETTINGS, STRETCHES } from './constants';
import { HistoryView } from './components/HistoryView';
import { SessionList } from './components/SessionList';
import { SessionDetail } from './components/SessionDetail';
import { SettingsPanel } from './components/SettingsPanel';
import { ImprovementPlanView } from './components/ImprovementPlanView';
import { HabitTrackerView } from './components/HabitTrackerView';
import { ChevronDownIcon, ClockIcon, HistoryIcon, PersonStandingIcon, SettingsIcon, VideoIcon, XIcon } from './components/icons';
import { signInWithGoogle, signInWithEmail, signUpWithEmail, signOutUser, onAuthChange, type AuthUser } from './services/authService';
import { DegradationDetector, type ScoreDataPoint, type DegradationEvent } from './utils/degradationDetector';
import { sessionManager } from './services/sessionManager';
import { getSessionsFromFirestore } from './services/firestoreSessionService';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import {
    calculateHeadOrientation,
    calculateNeckAngle,
    calculateRelativeHeadMetrics,
    calculateScore,
    calculateShoulderTilt,
    type FaceLandmark,
    type PoseLandmark,
} from './utils/postureCalculations';

type PoseSolution = {
    send: (input: { image: HTMLVideoElement }) => Promise<void>;
    close?: () => void;
    reset?: () => void;
};

const debugLog = (...args: unknown[]) => {
    if (import.meta.env.DEV) {
        console.log(...args);
    }
};

const App: React.FC = () => {
    // Authentication state
    const [user, setUser] = useState<AuthUser | null>(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [sessions, setSessions] = useState<PostureSession[]>([]);

    // Login form state
    const [isSignUp, setIsSignUp] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [authError, setAuthError] = useState('');

    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [isCameraReady, setIsCameraReady] = useState(false);
    const [isPoseReady, setIsPoseReady] = useState(false);
    const [showTutorial, setShowTutorial] = useState(true);
    const [showSettings, setShowSettings] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    const [showSessions, setShowSessions] = useState(false);
    const [showImprovementPlan, setShowImprovementPlan] = useState(false);
    const [showHabitTracker, setShowHabitTracker] = useState(false);
    const [selectedSession, setSelectedSession] = useState<PostureSession | null>(null);
    const [baselineMetrics, setBaselineMetrics] = useState<BaselineMetrics | null>(null);
    const [isCalibrated, setIsCalibrated] = useState(false);
    const baselineMetricsRef = useRef<BaselineMetrics | null>(null);
    const [settings, setSettings] = useState<Settings>(() => {
        try {
            const saved = localStorage.getItem('postureSettings');
            if (saved) {
                const parsed = JSON.parse(saved);
                // Merge with INITIAL_SETTINGS to ensure new fields have defaults
                return {
                    ...INITIAL_SETTINGS,
                    ...parsed,
                    // Ensure degradationConfig exists (for backward compatibility)
                    degradationConfig: parsed.degradationConfig || INITIAL_SETTINGS.degradationConfig,
                };
            }
            return INITIAL_SETTINGS;
        } catch {
            return INITIAL_SETTINGS;
        }
    });
    const [postureData, setPostureData] = useState<PostureData | null>(null);
    const [adviceHistory, setAdviceHistory] = useState<Advice[]>([]);
    const [historySessions, setHistorySessions] = useState<PostureSession[]>([]);
    const [realtimeScores, setRealtimeScores] = useState<Array<{ time: string; score: number }>>([]);

    // Notification state
    const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');
    const [toast, setToast] = useState<{message: string; visible: boolean}>({message: '', visible: false});
    
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const poseRef = useRef<PoseSolution | null>(null);
    const currentHeadOrientationRef = useRef<HeadOrientation | null>(null);
    const settingsRef = useRef<Settings>(settings);
    const isCalibratedRef = useRef<boolean>(false);
    const sittingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const analysisTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const analysisElapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const [sittingMinutes, setSittingMinutes] = useState(0);
    const [analysisElapsedSeconds, setAnalysisElapsedSeconds] = useState(0);
    const degradationDetectorRef = useRef<DegradationDetector | null>(null);

    const loadHistoryFromFirestore = useCallback(async (uid: string) => {
        try {
            const firestoreSessions = await getSessionsFromFirestore(uid);
            setHistorySessions(firestoreSessions);
        } catch (error) {
            console.error('[App] Failed to load history from Firestore:', error);
        }
    }, []);

    // Authentication listener
    useEffect(() => {
        const unsubscribe = onAuthChange(async (authUser) => {
            setUser(authUser);
            setAuthLoading(false);

            // Assign the Firebase UID to the session manager so it can sync
            if (authUser) {
                debugLog('[App] User logged in:', authUser.uid);
                await sessionManager.setUserId(authUser.uid);
                const loadedSessions = sessionManager.getSessions();
                debugLog('[App] Loaded sessions from localStorage:', loadedSessions.length);
                // Refresh UI once sessions load
                setSessions(loadedSessions);
                await loadHistoryFromFirestore(authUser.uid);
            } else {
                debugLog('[App] User logged out');
                await sessionManager.setUserId(null);
                setSessions(sessionManager.getSessions());
                setHistorySessions([]);
            }
        });
        return () => unsubscribe();
    }, [loadHistoryFromFirestore]);

    // Check initial notification permission status
    useEffect(() => {
        if ('Notification' in window) {
            setNotificationPermission(Notification.permission);
        }
    }, []);

    // Update settingsRef whenever settings change
    useEffect(() => {
        settingsRef.current = settings;

        // Update degradation detector config
        if (degradationDetectorRef.current && settings.degradationConfig) {
            degradationDetectorRef.current.updateConfig(settings.degradationConfig);
        }
    }, [settings]);

    // Update isCalibratedRef whenever isCalibrated changes
    useEffect(() => {
        isCalibratedRef.current = isCalibrated;
    }, [isCalibrated]);

    // Update baselineMetricsRef whenever baselineMetrics changes
    useEffect(() => {
        baselineMetricsRef.current = baselineMetrics;
    }, [baselineMetrics]);

    const setupCamera = useCallback(async (): Promise<boolean> => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            alert("Camera access is not supported by your browser.");
            return false;
        }

        const video = videoRef.current;
        if (!video) return false;

        try {
            if ('permissions' in navigator) {
                const permission = await navigator.permissions.query({ name: 'camera' as any });
                if (permission.state === 'denied') {
                    alert("Camera access has been denied. Please enable it in your browser settings to use this feature.");
                    return false;
                }
            }
            
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 640, height: 480 } });
            
            if (video.srcObject !== stream) {
                 video.srcObject = stream;
            }

            return new Promise((resolve) => {
                const playVideo = () => {
                    if (videoRef.current) {
                        videoRef.current.play().then(() => {
                            setIsCameraReady(true);
                            resolve(true);
                        }).catch(err => {
                            console.error("Video auto-play failed.", err);
                            alert("Could not start the camera. Please check browser permissions and ensure no other application is using it.");
                            resolve(false);
                        });
                    } else {
                        resolve(false);
                    }
                };

                if (video.readyState >= video.HAVE_METADATA) {
                    playVideo();
                } else {
                    video.addEventListener('loadedmetadata', playVideo, { once: true });
                }
            });

        } catch (err) {
            console.error("Error accessing camera: ", err);
            if (err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")) {
                alert("Camera access is required for this app. Please grant permission to continue.");
            } else {
                alert("An error occurred while trying to access the camera. Please check your device and browser settings.");
            }
            return false;
        }
    }, []);
    
    useEffect(() => {
        // Initialize MediaPipe Holistic in main thread
        const initializeHolistic = async () => {
            if (typeof window.Holistic === 'undefined') {
                console.error('MediaPipe Holistic not loaded');
                return;
            }

            const holistic = new window.Holistic({
                locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/holistic/${file}`,
            });

            holistic.setOptions({
                modelComplexity: 1,
                smoothLandmarks: true,
                enableSegmentation: false,
                smoothSegmentation: false,
                refineFaceLandmarks: true,
                minDetectionConfidence: 0.5,
                minTrackingConfidence: 0.5,
            });

            holistic.onResults((results: { poseLandmarks?: PoseLandmark[]; faceLandmarks?: FaceLandmark[] }) => {
                const poseLandmarks = results.poseLandmarks;
                const faceLandmarks = results.faceLandmarks;

                if (!poseLandmarks) {
                    setPostureData({
                        score: 0,
                        status: 'NOT_DETECTED',
                        metrics: {}
                    });
                    return;
                }

                // Calculate all primary metrics
                const headOrientation = calculateHeadOrientation(faceLandmarks);
                currentHeadOrientationRef.current = headOrientation;
                const neckAngle = calculateNeckAngle(poseLandmarks);
                const shoulderTilt = calculateShoulderTilt(poseLandmarks);

                // Auto-calibration: Set the first valid posture as the baseline
                if (!isCalibratedRef.current && headOrientation && neckAngle !== null && shoulderTilt !== null) {
                    const autoBaseline: BaselineMetrics = {
                        neckAngle: neckAngle,
                        shoulderTilt: shoulderTilt,
                        headOrientation: headOrientation
                    };
                    setBaselineMetrics(autoBaseline);
                    setIsCalibrated(true);
                    debugLog('==== AUTO-CALIBRATION PERFORMED ====');
                    debugLog('Initial posture set as baseline:', autoBaseline);
                    debugLog('====================================');
                }

                const headMetrics = calculateRelativeHeadMetrics(
                    headOrientation,
                    baselineMetricsRef.current,
                    isCalibratedRef.current,
                );

                const metrics: PostureMetrics = {
                    neckAngle: neckAngle,
                    shoulderTilt: shoulderTilt,
                    ...headMetrics,
                };

                const { score, status } = calculateScore(metrics, baselineMetricsRef.current, settingsRef.current.weights);

                setPostureData({
                    score: score,
                    status: status,
                    metrics: metrics
                });

                if (canvasRef.current) {
                    drawLandmarks(poseLandmarks, faceLandmarks);
                }

                if (score > 0) {
                    // Add to realtime score chart (keep last 60 data points, ~1 minute)
                    const now = new Date();
                    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
                    setRealtimeScores(prev => {
                        const updated = [...prev, { time: timeStr, score }];
                        return updated.slice(-60); // Keep last 60 points
                    });

                    // Add data point to SessionManager
                    try {
                        sessionManager.addDataPoint(score, metrics, status);
                    } catch (error) {
                        console.error('[App] Error adding data point to session:', error);
                    }

                    // Add data point to degradation detector
                    if (degradationDetectorRef.current) {
                        const dataPoint: ScoreDataPoint = {
                            timestamp: Date.now(),
                            score: score,
                            status: status,  // Use the calculated status instead of postureData.status
                            metrics: {
                                neckAngle: metrics.neckAngle,
                                shoulderTilt: metrics.shoulderTilt,
                                headYaw: metrics.headYaw || null,
                                headPitch: metrics.headPitch || null,
                                headRoll: metrics.headRoll || null,
                            }
                        };
                        degradationDetectorRef.current.addDataPoint(dataPoint);

                        // Check for degradation event
                        const degradationEvent = degradationDetectorRef.current.checkDegradation();
                        if (degradationEvent) {
                            handleDegradationEvent(degradationEvent);
                        }
                    }
                }

                checkForAlerts({ score, status, metrics });
            });

            try {
                await holistic.initialize();
                poseRef.current = holistic as PoseSolution;
                setIsPoseReady(true);
                debugLog('Holistic initialized successfully');
            } catch (error) {
                console.error('Holistic initialization failed:', error);
            }
        };

        initializeHolistic();

        return () => {
            if (videoRef.current && videoRef.current.srcObject) {
                 const stream = videoRef.current.srcObject as MediaStream;
                 stream.getTracks().forEach(track => track.stop());
            }
            if (sittingTimerRef.current) clearInterval(sittingTimerRef.current);
            if (analysisTimerRef.current) clearInterval(analysisTimerRef.current);
            if (analysisElapsedTimerRef.current) clearInterval(analysisElapsedTimerRef.current);
        };
    }, []);

    useEffect(() => {
        try {
            localStorage.setItem('postureSettings', JSON.stringify(settings));
        } catch (error) {
            console.error("Could not save settings to localStorage", error);
        }
    }, [settings]);

    const drawLandmarks = (poseLandmarks?: PoseLandmark[], faceLandmarks?: FaceLandmark[]) => {
        const canvas = canvasRef.current;
        const video = videoRef.current;
        if (!canvas || !video || !window.drawConnectors || !window.drawLandmarks) {
            return;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Use settingsRef.current to get the latest settings value
        if (settingsRef.current.showSkeleton) {
            // Draw pose landmarks and connections
            if (poseLandmarks) {
                // @ts-ignore
                window.drawConnectors(ctx, poseLandmarks, window.POSE_CONNECTIONS, { color: '#0ea5e9', lineWidth: 2 });
                // @ts-ignore
                window.drawLandmarks(ctx, poseLandmarks, { color: '#fb923c', lineWidth: 1, radius: 3 });
            }

            // Draw face mesh if available
            if (faceLandmarks) {
                // Draw face mesh tesselation (full mesh)
                if (window.FACEMESH_TESSELATION) {
                    // @ts-ignore
                    window.drawConnectors(ctx, faceLandmarks, window.FACEMESH_TESSELATION, {
                        color: '#22d3ee',
                        lineWidth: 0.5
                    });
                }

                // Draw face contours for better visibility
                if (window.FACEMESH_FACE_OVAL) {
                    // @ts-ignore
                    window.drawConnectors(ctx, faceLandmarks, window.FACEMESH_FACE_OVAL, {
                        color: '#10b981',
                        lineWidth: 1
                    });
                }

                // Draw lips outline
                if (window.FACEMESH_LIPS) {
                    // @ts-ignore
                    window.drawConnectors(ctx, faceLandmarks, window.FACEMESH_LIPS, {
                        color: '#ef4444',
                        lineWidth: 1
                    });
                }

                // Draw key facial landmarks as points
                // MediaPipe Face Mesh indices: 1=nose tip, 33=left eye, 263=right eye,
                // 61=left mouth corner, 291=right mouth corner, 0=upper lip, 17=lower lip, 152=chin bottom
                const keyPoints = [1, 33, 263, 61, 291, 0, 17, 152]; // nose, eyes, mouth corners, lip edges, chin
                const keyLandmarks = keyPoints.map(i => faceLandmarks[i]).filter(p => p);
                // @ts-ignore
                window.drawLandmarks(ctx, keyLandmarks, { color: '#fbbf24', lineWidth: 1, radius: 3 });
            }
        }
    };

    const captureAndAnalyze = useCallback(async () => {
        if (!videoRef.current || !poseRef.current || videoRef.current.paused || videoRef.current.ended) {
            return;
        }

        try {
            await poseRef.current.send({ image: videoRef.current });
        } catch (error) {
            console.error('Error processing frame:', error);
        }
    }, []);


    const startAnalysis = async () => {
        if (!isCameraReady) {
            const cameraStarted = await setupCamera();
            if (!cameraStarted) {
                console.error("Failed to start camera, aborting analysis.");
                return;
            }
        }

        if (analysisTimerRef.current) clearInterval(analysisTimerRef.current);

        // Start new session
        try {
            const newSession = sessionManager.startSession();
            debugLog('[App] Started new session:', newSession.id);
        } catch (error) {
            console.error('[App] Error starting session:', error);
        }

        // Initialize degradation detector
        degradationDetectorRef.current = new DegradationDetector(
            settings.degradationConfig || INITIAL_SETTINGS.degradationConfig
        );
        debugLog('🔍 Degradation detector initialized with config:',
            settings.degradationConfig || INITIAL_SETTINGS.degradationConfig);

        setIsAnalyzing(true);
        setSittingMinutes(0);
        setAnalysisElapsedSeconds(0);

        sittingTimerRef.current = setInterval(() => {
            setSittingMinutes(prev => prev + 1);
        }, 60000);
        if (analysisElapsedTimerRef.current) clearInterval(analysisElapsedTimerRef.current);
        analysisElapsedTimerRef.current = setInterval(() => {
            setAnalysisElapsedSeconds(prev => prev + 1);
        }, 1000);

        analysisTimerRef.current = setInterval(captureAndAnalyze, 100); // Increased frequency for smoother live feel
    };


    const stopAnalysis = async () => {
        setIsAnalyzing(false);
        if (sittingTimerRef.current) clearInterval(sittingTimerRef.current);
        if (analysisTimerRef.current) clearInterval(analysisTimerRef.current);
        if (analysisElapsedTimerRef.current) clearInterval(analysisElapsedTimerRef.current);
        setPostureData(null);
        setSittingMinutes(0);
        setAnalysisElapsedSeconds(0);

        // End current session
        try {
            const completedSession = await sessionManager.endSession();
            debugLog('[App] Ended session:', completedSession.id);
            // Refresh the in-memory session list for the UI
            setSessions(sessionManager.getSessions());
            if (user?.uid) {
                loadHistoryFromFirestore(user.uid);
            }
        } catch (error) {
            console.error('[App] Error ending session:', error);
        }

        // Clear degradation detector
        if (degradationDetectorRef.current) {
            degradationDetectorRef.current.clearHistory();
            degradationDetectorRef.current = null;
            debugLog('🔍 Degradation detector cleared');
        }

        // Reset calibration when stopping analysis
        setBaselineMetrics(null);
        setIsCalibrated(false);
        currentHeadOrientationRef.current = null;
        debugLog('Analysis stopped. Calibration reset.');

        const canvas = canvasRef.current;
         if (canvas) {
            const ctx = canvas.getContext('2d');
            ctx?.clearRect(0, 0, canvas.width, canvas.height);
        }

        if (videoRef.current && videoRef.current.srcObject) {
            const stream = videoRef.current.srcObject as MediaStream;
            stream.getTracks().forEach(track => track.stop());
            videoRef.current.srcObject = null;
            setIsCameraReady(false);
        }

        // Show Improvement Plan after stopping analysis
        setShowImprovementPlan(true);
    };

    const calibrateBaseline = () => {
        if (currentHeadOrientationRef.current && postureData?.metrics) {
            const metrics = postureData.metrics as PostureMetrics;
    
            if (typeof metrics.neckAngle === 'number' && typeof metrics.shoulderTilt === 'number') {
                const newBaseline: BaselineMetrics = {
                    neckAngle: metrics.neckAngle,
                    shoulderTilt: metrics.shoulderTilt,
                    headOrientation: currentHeadOrientationRef.current
                };
    
                setBaselineMetrics(newBaseline);
                setIsCalibrated(true);
                debugLog('==== CALIBRATION PERFORMED ====');
                debugLog('New baseline:', newBaseline);
                debugLog('Current posture set as reference (100 score baseline)');
                debugLog('===============================');
            } else {
                alert('Posture data is incomplete. Please ensure your upper body is clearly visible to the camera.');
            }
        } else {
            alert('Please ensure your face and body are visible to the camera before calibrating.');
        }
    };

    const handleDegradationEvent = async (event: DegradationEvent) => {
        const eventWithContext: DegradationEvent = {
            ...event,
            sittingMinutes,
        };
        debugLog('🚨 Degradation event detected:', event);

        try {
            // Get AI advice with period data
            const newAdvice = await getAIAdvice(eventWithContext);
            if (newAdvice) {
                setAdviceHistory(prev => [newAdvice, ...prev.slice(0, 4)]);

                // Play TTS voice if available
                if (newAdvice.voiceUrl) {
                    try {
                        debugLog('🔊 Playing TTS audio...');
                        const audio = new Audio(newAdvice.voiceUrl);
                        audio.play().catch(err => {
                            console.error('Failed to play TTS audio:', err);
                        });
                    } catch (error) {
                        console.error('Error creating audio element:', error);
                    }
                }

                // Try browser notification first, fallback to toast
                if (Notification.permission === 'granted') {
                    try {
                        await navigator.serviceWorker.ready.then(registration => {
                            return registration.showNotification('Posture Companion', {
                                body: newAdvice.text,
                                icon: '/icons/icon-192x192.svg',
                            });
                        });
                    } catch (error) {
                        console.error('Failed to show browser notification:', error);
                        showToast(`🧘 Posture Alert: ${newAdvice.text}`);
                    }
                } else {
                    showToast(`🧘 Posture Alert: ${newAdvice.text}`);
                }
            }
        } catch (error) {
            console.error('Error handling degradation event:', error);
        }
    };

    const lastAlertTime = useRef(0);
    const checkForAlerts = async (currentData: Omit<PostureData, 'metrics'> & { metrics: any }) => {
        const now = Date.now();
        if (now - lastAlertTime.current < 60000) return;

        let triggerReason: string | null = null;

        // Keep sitting time alert only (degradation detection replaces score alert)
        if (sittingMinutes >= settingsRef.current.alertThreshold.sittingTime) {
            triggerReason = `You've been sitting for ${sittingMinutes} minutes.`;
        }

        if (triggerReason) {
            lastAlertTime.current = now;
            // Create a simple degradation event for sitting time alert
            const sittingEvent: DegradationEvent = {
                triggeredAt: now,
                config: settingsRef.current.degradationConfig,
                scoreBelowThreshold: 0,
                avgScore: currentData.score,
                minScore: currentData.score,
                dataPoints: [{
                    timestamp: now,
                    score: currentData.score,
                    status: currentData.status || 'NOT_DETECTED',
                    metrics: {
                        neckAngle: currentData.metrics.neckAngle,
                        shoulderTilt: currentData.metrics.shoulderTilt,
                        headYaw: currentData.metrics.headYaw || null,
                        headPitch: currentData.metrics.headPitch || null,
                        headRoll: currentData.metrics.headRoll || null,
                    }
                }],
                sittingMinutes,
            };
            const newAdvice = await getAIAdvice(sittingEvent);
            if (newAdvice) {
                setAdviceHistory(prev => [newAdvice, ...prev.slice(0, 4)]);

                // Play TTS voice if available
                if (newAdvice.voiceUrl) {
                    try {
                        debugLog('🔊 Playing TTS audio...');
                        const audio = new Audio(newAdvice.voiceUrl);
                        audio.play().catch(err => {
                            console.error('Failed to play TTS audio:', err);
                        });
                    } catch (error) {
                        console.error('Error creating audio element:', error);
                    }
                }

                // Try browser notification first, fallback to toast
                if (Notification.permission === 'granted') {
                    try {
                        await navigator.serviceWorker.ready.then(registration => {
                            return registration.showNotification('Posture Companion', {
                                body: newAdvice.text,
                                icon: '/icons/icon-192x192.svg',
                            });
                        });
                    } catch (error) {
                        console.error('Failed to show browser notification:', error);
                        // Fallback to toast if browser notification fails
                        showToast(`🧘 Posture Alert: ${newAdvice.text}`);
                    }
                } else {
                    // Permission not granted - use toast notification
                    showToast(`🧘 Posture Alert: ${newAdvice.text}`);
                }
            }
        }
    };
    
    // Show toast notification (fallback for browser notifications)
    const showToast = (message: string) => {
        setToast({message, visible: true});
        setTimeout(() => {
            setToast(prev => ({...prev, visible: false}));
        }, 5000);
    };

    const requestNotificationPermission = async () => {
        if (!('Notification' in window)) {
            showToast('Your browser does not support notifications. In-app notifications will be shown instead.');
            return;
        }

        try {
            const permission = await Notification.requestPermission();
            setNotificationPermission(permission);

            if (permission === 'granted') {
                debugLog('Notification permission granted.');
                showToast('Notifications enabled! You will receive posture alerts.');
            } else if (permission === 'denied') {
                debugLog('Notification permission denied.');
                showToast('Notifications blocked. Please enable them in your browser settings if you want browser notifications. In-app notifications will be shown instead.');
            } else {
                // 'default' - user dismissed the prompt
                debugLog('Notification permission dismissed.');
                showToast('You can enable notifications later in your browser settings.');
            }
        } catch (error) {
            console.error('Error requesting notification permission:', error);
            showToast('Could not request notification permission. In-app notifications will be shown.');
        }
    };
    
    const getStatusInfo = (status: PostureStatus | 'NOT_DETECTED' | 'IDLE') =>
{
    switch (status) {
        case 'GOOD':
            return { text: "Good", color: "bg-emerald-500" };
        case 'FORWARD_HEAD':
            return { text: "Forward Head", color: "bg-rose-400" };
        case 'LOOKING_DOWN':
            return { text: "Looking Down", color: "bg-orange-400" };
        case 'UNEVEN_SHOULDERS':
            return { text: "Uneven Shoulders", color: "bg-amber-400" };
        case 'HEAD_TILT_LEFT':
            return { text: "Head Tilt Left", color: "bg-amber-300" };
        case 'HEAD_TILT_RIGHT':
            return { text: "Head Tilt Right", color: "bg-amber-300" };
        case 'LOOKING_LEFT':
            return { text: "Looking Left", color: "bg-teal-400" };
        case 'LOOKING_RIGHT':
            return { text: "Looking Right", color: "bg-teal-400" };
        case 'NOT_DETECTED':
            return { text: "Not Detected", color: "bg-gray-400" };
        default:
            return { text: "Idle", color: "bg-gray-300" };
    }
};
    
    const statusInfo = getStatusInfo(isAnalyzing ? (postureData?.status ?? 'NOT_DETECTED') : 'IDLE');

    // Show loading while checking auth
    if (authLoading) {
        return (
            <div className="min-h-screen bg-gradient-to-br from-green-50 to-emerald-100 flex items-center justify-center">
                <div className="text-white text-xl">Loading...</div>
            </div>
        );
    }

    // Show login screen if not authenticated
    if (!user) {
        const handleEmailAuth = async (e: React.FormEvent) => {
            e.preventDefault();
            setAuthError('');

            try {
                if (isSignUp) {
                    if (!displayName.trim()) {
                        setAuthError('Please enter your name');
                        return;
                    }
                    await signUpWithEmail(email, password, displayName);
                } else {
                    await signInWithEmail(email, password);
                }
            } catch (error: any) {
                console.error('Auth error:', error);
                setAuthError(error.message || 'Authentication failed. Please try again.');
            }
        };

        return (
            <div className="min-h-screen bg-gradient-to-br from-green-50 to-emerald-100 flex items-center justify-center p-4">
                <div className="bg-white rounded-lg shadow-xl p-8 max-w-md w-full">
                    <div className="text-center mb-6">
                        <PersonStandingIcon className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
                        <h1 className="text-3xl font-bold text-emerald-600 mb-4">Posturelyst</h1>
                        <p className="text-gray-600">
                            AI-powered posture analysis to help you maintain better ergonomics while working.
                        </p>
                    </div>

                    <div className="bg-green-50 border border-green-200 text-green-700 p-4 rounded-lg text-sm mb-6">
                        <p className="font-bold mb-1">Privacy First:</p>
                        <p>Your camera feed stays local. Sign in to save your progress and receive personalized recommendations.</p>
                    </div>

                    {/* Email/Password Form */}
                    <form onSubmit={handleEmailAuth} className="space-y-4 mb-4">
                        {isSignUp && (
                            <div>
                                <label htmlFor="displayName" className="block text-sm font-medium text-gray-700 mb-1">
                                    Name
                                </label>
                                <input
                                    id="displayName"
                                    type="text"
                                    value={displayName}
                                    onChange={(e) => setDisplayName(e.target.value)}
                                    placeholder="Your name"
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-gray-900"
                                    required
                                />
                            </div>
                        )}
                        <div>
                            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                                Email
                            </label>
                            <input
                                id="email"
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="your@email.com"
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-gray-900"
                                required
                            />
                        </div>
                        <div>
                            <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                                Password
                            </label>
                            <input
                                id="password"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••"
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-gray-900"
                                required
                                minLength={6}
                            />
                        </div>

                        {authError && (
                            <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-sm">
                                {authError}
                            </div>
                        )}

                        <button
                            type="submit"
                            className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-3 px-8 rounded-lg transition-colors"
                        >
                            {isSignUp ? 'Sign Up' : 'Sign In'}
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setIsSignUp(!isSignUp);
                                setAuthError('');
                            }}
                            className="w-full text-emerald-600 hover:text-emerald-700 text-sm font-medium"
                        >
                            {isSignUp ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
                        </button>
                    </form>

                    {/* Divider */}
                    <div className="relative mb-4">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-gray-300"></div>
                        </div>
                        <div className="relative flex justify-center text-sm">
                            <span className="px-2 bg-white text-gray-500">Or continue with</span>
                        </div>
                    </div>

                    {/* Google Sign In */}
                    <button type="button"
                        onClick={async () => {
                            setAuthError('');
                            try {
                                await signInWithGoogle();
                            } catch (error: any) {
                                console.error('Login error:', error);
                                setAuthError(error.message || 'Failed to sign in with Google. Please try again.');
                            }
                        }}
                        className="bg-white hover:bg-gray-50 text-gray-700 font-bold py-3 px-8 rounded-lg transition-colors w-full flex items-center justify-center space-x-2 border border-gray-300"
                    >
                        <svg className="w-6 h-6" viewBox="0 0 24 24">
                            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                        </svg>
                        <span>Google</span>
                    </button>
                </div>
            </div>
        );
    }

    if (showTutorial) {
        return (
             <div className="fixed inset-0 bg-green-100 bg-opacity-95 z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-lg shadow-xl p-8 max-w-2xl w-full text-center">
                    <h1 className="text-3xl font-bold text-emerald-600 mb-4">Welcome to Posture Companion!</h1>
                    <p className="text-gray-600 mb-6">Your friendly AI partner for better posture and a healthier back.</p>
                    <div className="text-left bg-green-50 p-4 rounded-lg mb-6 space-y-3">
                        <h2 className="font-semibold text-lg text-emerald-600">Quick Tips for Best Results:</h2>
                         <p className="flex items-start text-gray-900"><span className="text-emerald-500 mr-2 mt-1">✓</span> Ensure good lighting, with the light source in front of you.</p>
                         <p className="flex items-start text-gray-900"><span className="text-emerald-500 mr-2 mt-1">✓</span> Position yourself so your upper body is clearly visible in the frame.</p>
                         <p className="flex items-start text-gray-900"><span className="text-emerald-500 mr-2 mt-1">✓</span> Wear clothing that contrasts with your background.</p>
                    </div>
                    <div className="bg-green-50 border border-green-200 text-green-700 p-4 rounded-lg text-sm mb-8">
                        <p className="font-bold mb-1">Privacy First  Privacy Always:</p>
                        <p>Your camera is only used for real-time analysis in your browser. No images or videos are ever stored or sent to any server.</p>
                    </div>
                    <button type="button" onClick={() => { setShowTutorial(false); requestNotificationPermission(); }} className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-3 px-8 rounded-full transition-colors text-lg">
                        Let's Get Started
                    </button>
                </div>
            </div>
        )
    }

    return (
        <>
            {/* Fixed/Modal Elements (outside grid) */}
            {showSettings && (
                <SettingsPanel
                    settings={settings}
                    setSettings={setSettings}
                    onClose={() => setShowSettings(false)}
                />
            )}

            {showHistory && (
                <HistoryView
                    sessions={historySessions}
                    onClose={() => setShowHistory(false)}
                />
            )}

            {showSessions && !selectedSession && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
                        <SessionList
                            onSessionSelect={(session) => setSelectedSession(session)}
                        />
                        <button
                            type="button"
                            onClick={() => setShowSessions(false)}
                            className="mt-4 w-full px-4 py-2 bg-slate-700 text-white rounded hover:bg-slate-600"
                        >
                            Close
                        </button>
                    </div>
                </div>
            )}

            {selectedSession && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <div className="w-full max-w-6xl max-h-[90vh] overflow-y-auto">
                        <SessionDetail
                            session={selectedSession}
                            onClose={() => {
                                setSelectedSession(null);
                                setShowSessions(false);
                            }}
                        />
                    </div>
                </div>
            )}

            {showImprovementPlan && user && (
                <ImprovementPlanView
                    uid={user.uid}
                    onClose={() => setShowImprovementPlan(false)}
                    apiBaseUrl={import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:8080'}
                />
            )}

            {showHabitTracker && user && (
                <HabitTrackerView
                    uid={user.uid}
                    onClose={() => setShowHabitTracker(false)}
                    apiBaseUrl={import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:8080'}
                />
            )}

            {/* Main 3-Column Layout */}
            <div className="min-h-screen bg-gradient-to-br from-green-50 to-emerald-100 flex font-sans">
                {/* Left Sidebar */}
            <aside className="bg-white shadow-lg flex flex-col p-3 w-[200px] flex-shrink-0">
                <div className="flex items-center space-x-2 mb-6">
                    <PersonStandingIcon className="w-6 h-6 text-emerald-500" />
                    <h1 className="text-base font-bold text-emerald-600">Posturelyst</h1>
                </div>

                {/* User Profile */}
                {user && (
                    <div className="mb-8 pb-6 border-b border-green-200">
                        <div className="flex items-center space-x-3">
                            {user.photoURL && (
                                <img src={user.photoURL} alt="Profile" className="w-12 h-12 rounded-full" />
                            )}
                            <div className="flex-1 min-w-0">
                                <div className="text-sm font-semibold text-gray-900 truncate">{user.displayName}</div>
                                <div className="text-xs text-gray-500 truncate">{user.email}</div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Navigation Menu */}
                <nav className="flex-1 space-y-1">
                    <button type="button"
                        onClick={() => setShowHistory(true)}
                        className="w-full flex items-center space-x-2 px-2 py-2 rounded-lg hover:bg-emerald-50 transition-colors text-left text-gray-700 hover:text-emerald-600 text-sm"
                    >
                        <HistoryIcon className="w-4 h-4" />
                        <span className="font-medium">History</span>
                    </button>
                    <button type="button"
                        onClick={() => setShowSessions(true)}
                        className="w-full flex items-center space-x-2 px-2 py-2 rounded-lg hover:bg-emerald-50 transition-colors text-left text-gray-700 hover:text-emerald-600 text-sm"
                    >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                        </svg>
                        <span className="font-medium">Sessions</span>
                    </button>
                    <button type="button"
                        onClick={() => setShowImprovementPlan(true)}
                        className="w-full flex items-center space-x-2 px-2 py-2 rounded-lg hover:bg-emerald-50 transition-colors text-left text-gray-700 hover:text-emerald-600 text-sm"
                    >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span className="font-medium">Improvement Plan</span>
                    </button>
                    <button type="button"
                        onClick={() => setShowHabitTracker(true)}
                        className="w-full flex items-center space-x-2 px-2 py-2 rounded-lg hover:bg-emerald-50 transition-colors text-left text-gray-700 hover:text-emerald-600 text-sm"
                    >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4m0-6h.01" />
                        </svg>
                        <span className="font-medium">Habits</span>
                    </button>
                    <button type="button"
                        onClick={() => setShowSettings(true)}
                        className="w-full flex items-center space-x-2 px-2 py-2 rounded-lg hover:bg-emerald-50 transition-colors text-left text-gray-700 hover:text-emerald-600 text-sm"
                    >
                        <SettingsIcon className="w-4 h-4" />
                        <span className="font-medium">Settings</span>
                    </button>
                </nav>

                {/* Logout Button */}
                {user && (
                    <button type="button"
                        onClick={async () => {
                            try {
                                await signOutUser();
                            } catch (error) {
                                console.error('Logout error:', error);
                            }
                        }}
                        className="w-full flex items-center space-x-3 px-4 py-3 rounded-lg hover:bg-red-50 transition-colors text-left text-red-600 hover:text-red-700 mt-4"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                        </svg>
                        <span className="font-medium">Sign Out</span>
                    </button>
                )}
            </aside>

            {/* Main Content Area - Center Column */}
            <div className="flex-1 flex flex-col p-4 overflow-auto">
                <div className="flex flex-col space-y-4 min-w-0">
                    {/* Score and Status Cards */}
                    <div className="bg-white rounded-xl shadow-lg p-4">
                        <div className="flex items-center justify-around gap-4 flex-wrap sm:flex-nowrap">
                            <div className="text-center flex-shrink-0">
                                <div className={`text-3xl sm:text-4xl font-bold mb-1 ${postureData && postureData.score > 75 ? 'text-emerald-500' : postureData && postureData.score > 50 ? 'text-amber-500' : 'text-rose-500'}`}>
                                    {isAnalyzing ? (postureData?.score ?? '--') : '--'}
                                </div>
                                <div className="text-xs text-gray-500 uppercase">SCORE</div>
                            </div>
                            <div className="text-center flex-shrink-0">
                                <div className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white rounded-full ${statusInfo.color} mb-1`}>{statusInfo.text}</div>
                                <div className="text-xs text-gray-500 uppercase">STATUS</div>
                            </div>
                        </div>
                    </div>

                    {/* Video Area */}
                    <div className="bg-white rounded-xl shadow-lg p-4 flex flex-col">
                    <div className="relative w-full aspect-video bg-black rounded-lg overflow-hidden flex items-center justify-center mb-4 border-4 border-gray-900">
                        <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover transform -scale-x-100"></video>
                        <canvas ref={canvasRef} className="absolute top-0 left-0 w-full h-full transform -scale-x-100"></canvas>
                        {!isCameraReady &&
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900">
                                <img src="/posture-guide.png" alt="Posture Guide" className="max-w-[90%] max-h-[90%] object-contain" />
                            </div>
                        }
                    </div>
                    <div className="flex flex-col gap-2 mt-auto">
                        {isAnalyzing && (
                            <div className="text-sm text-emerald-600 bg-emerald-50 px-3 py-2 rounded border border-emerald-200">
                                💡 Your starting posture is auto-calibrated. Click "Calibrate" to reset the baseline.
                            </div>
                        )}
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                             <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                               <button type="button"
                                    onClick={isAnalyzing ? stopAnalysis : startAnalysis}
                                    disabled={!isPoseReady && !isAnalyzing}
                                    className={`px-4 sm:px-6 lg:px-8 py-2 sm:py-3 text-sm sm:text-base lg:text-lg font-bold rounded-full transition-all text-white flex-shrink-0 ${
                                        isAnalyzing
                                            ? 'bg-rose-500 hover:bg-rose-600'
                                            : 'bg-emerald-500 hover:bg-emerald-600'
                                    } disabled:bg-gray-400 disabled:cursor-not-allowed`}
                                >
                                    {!isPoseReady && !isAnalyzing ? 'Initializing AI...' : isAnalyzing ? 'Stop Analysis' : 'Start Analysis'}
                                </button>
                                <button type="button"
                                    onClick={calibrateBaseline}
                                    disabled={!isAnalyzing}
                                    className="px-3 sm:px-4 lg:px-6 py-2 sm:py-3 text-sm sm:text-base lg:text-lg font-bold rounded-full transition-all text-white bg-teal-500 hover:bg-teal-600 disabled:bg-gray-400 disabled:cursor-not-allowed relative flex-shrink-0"
                                    title="Calibrate head tracking baseline (click to set current posture as reference)"
                                >
                                    Calibrate
                                    {isCalibrated && (
                                        <span className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-400 rounded-full border-2 border-white"></span>
                                    )}
                                </button>
                                 <div className="flex items-center text-gray-700 text-sm sm:text-base leading-tight">
                                    <ClockIcon className="w-4 h-4 sm:w-5 sm:h-5 mr-1 sm:mr-2" />
                                    <span className="whitespace-nowrap">
                                        Sitting: {sittingMinutes} min
                                    </span>
                                </div>
                            </div>

                         <div className="flex items-center justify-end">
                            <label className="flex items-center space-x-2 cursor-pointer">
                                <input type="checkbox" checked={settings.showSkeleton} onChange={e => setSettings(s => ({ ...s, showSkeleton: e.target.checked }))} className="form-checkbox h-4 w-4 sm:h-5 sm:w-5 rounded bg-white border-green-300 text-emerald-500 focus:ring-emerald-500" />
                                <span className="text-gray-700 text-sm sm:text-base whitespace-nowrap">Show Skeleton</span>
                            </label>
                        </div>
                        </div>
                    </div>
                    </div>
                </div>
            </div>

            {/* Right Sidebar - Score Trend and Advice */}
            <aside className="flex flex-col space-y-4 p-4 overflow-y-auto w-[350px] flex-shrink-0">
                    {/* Posture Score Trend - Real-time Chart Card */}
                    <div className="bg-white rounded-xl shadow-lg p-4">
                        <h2 className="text-lg font-bold text-emerald-600 mb-3">Posture Score Trend</h2>
                        {realtimeScores.length === 0 ? (
                            <div className="flex items-center justify-center h-[180px] text-gray-500 text-sm">
                                Start analysis to see real-time score trend
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height={180}>
                                <AreaChart data={realtimeScores}>
                                    <defs>
                                        <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.8}/>
                                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.1}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#d1fae5" />
                                    <XAxis
                                        dataKey="time"
                                        stroke="#6b7280"
                                        tick={{ fill: '#6b7280', fontSize: 10 }}
                                        interval="preserveStartEnd"
                                    />
                                    <YAxis
                                        domain={[0, 100]}
                                        stroke="#6b7280"
                                        tick={{ fill: '#6b7280', fontSize: 10 }}
                                    />
                                    <Tooltip
                                        contentStyle={{
                                            backgroundColor: '#ffffff',
                                            border: '1px solid #d1fae5',
                                            borderRadius: '8px',
                                        }}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="score"
                                        stroke="#10b981"
                                        strokeWidth={2}
                                        fillOpacity={1}
                                        fill="url(#colorScore)"
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        )}
                    </div>

                    {/* Gentle Reminders Card */}
                    <div className="bg-white rounded-xl shadow-lg p-4">
                        <h2 className="text-lg font-bold text-emerald-600 mb-3">Gentle Reminders</h2>
                        {adviceHistory.length === 0 ? (
                            <div className="text-center text-gray-500 py-3 text-sm">
                                <p>Start an analysis session to get personalized advice.</p>
                            </div>
                        ) : (
                            <div className="space-y-2 max-h-[300px] overflow-y-auto">
                                {adviceHistory.map((advice, index) => (
                                    <div key={index} className="bg-green-50 rounded-lg p-3 border border-green-200">
                                        <p className="text-gray-700 text-sm mb-1">{advice.text}</p>
                                        {advice.stretchSuggestion && (
                                            <p className="text-xs text-emerald-600 font-medium">Try: "{advice.stretchSuggestion}"</p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Quick Stretches Card */}
                    <div className="bg-white rounded-xl shadow-lg p-4">
                        <h2 className="text-lg font-bold text-emerald-600 mb-3">Quick Stretches</h2>
                        <div className="space-y-2">
                            {Object.entries(STRETCHES).map(([key, stretch]) => (
                                <details key={key} className="bg-green-50 rounded-lg group border border-green-200">
                                    <summary className="p-3 flex justify-between items-center cursor-pointer font-semibold text-gray-700 text-sm">
                                        {stretch.name}
                                        <ChevronDownIcon className="w-4 h-4 transition-transform group-open:rotate-180 text-emerald-500" />
                                    </summary>
                                    <div className="p-3 pt-0 border-t border-green-200 mt-2">
                                        <p className="text-sm text-gray-600">{stretch.description}</p>
                                    </div>
                                </details>
                            ))}
                        </div>
                    </div>
            </aside>
            </div>

            {/* Toast Notification */}
            {toast.visible && (
                <div className="fixed top-4 left-1/2 transform -translate-x-1/2 z-50 transition-all duration-300 ease-in-out">
                    <div className="bg-emerald-500 text-white px-6 py-4 rounded-lg shadow-xl max-w-md animate-bounce">
                        <div className="flex items-start space-x-3">
                            <div className="flex-1">
                                <p className="text-sm font-medium">{toast.message}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setToast(prev => ({...prev, visible: false}))}
                                className="text-white hover:text-gray-100 transition-colors flex-shrink-0"
                                aria-label="Close notification"
                            >
                                <XIcon className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default App;
