
import React from 'react';

const PrivacyPolicy: React.FC = () => {
    return (
        <section className="py-24 md:py-32 bg-white">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-slate-700">
                <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 mb-8">Privacy Policy</h1>
                <p className="mb-6 text-lg">This Privacy Policy (“Policy”) explains how we (“we,” “us,” or “our”) handle users’ personal information and collected data in connection with the “Posturelyst” application (“App”). Please read this Policy carefully before using the App.</p>
                
                <div className="space-y-8">
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">1. Information We Collect</h2>
                        <p className="mb-4">We may collect the following types of information.</p>
                        
                        <h3 className="text-xl font-semibold text-slate-800 mt-6 mb-3">Information You Provide</h3>
                        <ul className="list-disc list-inside space-y-2 mb-4 pl-4">
                            <li><strong>Authentication Information:</strong> Email address, password (stored in encrypted form), display name</li>
                            <li><strong>Google Account Information:</strong> When using Google Sign-In, your email address, display name, and profile photo URL</li>
                        </ul>

                        <h3 className="text-xl font-semibold text-slate-800 mt-6 mb-3">Information Collected or Stored Automatically</h3>
                        <ul className="list-disc list-inside space-y-2 mb-4 pl-4">
                            <li><strong>Posture Analysis Data:</strong> Posture score, neck angle, shoulder tilt, posture status (only session-level statistics are stored)</li>
                            <li><strong>Session Information:</strong> Analysis start time, end time, session duration, average score</li>
                            <li><strong>App Settings:</strong> Display preferences, alert preferences, detection sensitivity</li>
                            <li><strong>Improvement Plans:</strong> AI-generated posture improvement suggestions and habit-tracker records</li>
                        </ul>

                        <h3 className="text-xl font-semibold text-slate-800 mt-6 mb-3">Information We Do Not Collect</h3>
                        <ul className="list-disc list-inside space-y-2 mb-4 pl-4">
                            <li><strong>Camera Video/Images:</strong> All video processing is completed in your browser. No video or image data is ever sent to our servers.</li>
                            <li><strong>Real-Time Posture Data:</strong> Detailed posture data points are stored only in your local storage; only aggregated statistics are saved to Firestore.</li>
                        </ul>
                    </div>
                
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">2. Purposes of Use</h2>
                        <p className="mb-4">We use collected information for the following purposes:</p>
                        <ul className="list-disc list-inside space-y-2 mb-4 pl-4">
                            <li><strong>Providing and Maintaining the App:</strong> Running posture analysis, saving session history, preserving user settings</li>
                            <li><strong>AI Features:</strong> Generating personalized posture-improvement advice and voice notifications</li>
                            <li><strong>User Experience Improvements:</strong> Suggestions based on usage patterns and long-term trend analysis</li>
                            <li><strong>Service Improvement:</strong> Bug fixes, new features, and performance optimization</li>
                            <li><strong>Legal and Policy Compliance:</strong> Preventing misuse and protecting rights</li>
                        </ul>
                    </div>

                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">3. Where Data Is Stored</h2>
                        <h3 className="text-xl font-semibold text-slate-800 mt-6 mb-3">Local Storage (In-Browser)</h3>
                        <ul className="list-disc list-inside space-y-2 mb-4 pl-4">
                            <li>Detailed posture data points (timestamps, scores, posture metrics)</li>
                            <li>Complete session history</li>
                            <li>User settings</li>
                        </ul>
                        <h3 className="text-xl font-semibold text-slate-800 mt-6 mb-3">Firestore (Cloud Database)</h3>
                        <ul className="list-disc list-inside space-y-2 mb-4 pl-4">
                            <li>Session metadata (start time, end time, statistical summaries)</li>
                            <li>Improvement plans and habit-tracker records</li>
                            <li>AI alert history</li>
                        </ul>
                    </div>

                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">4. Sharing with Third Parties</h2>
                        <p className="mb-4">We do not share or provide your information to third parties except in the following cases:</p>
                        <ul className="list-disc list-inside space-y-2 mb-4 pl-4">
                            <li>With Your Consent</li>
                            <li><strong>Legal Requirements:</strong> When required by law or in response to lawful requests by public authorities (e.g., police, courts)</li>
                            <li><strong>Service Providers (Processors) as Necessary to Operate the App:</strong>
                                <ul className="list-disc list-inside ml-6 mt-2 space-y-1">
                                    <li>Google Cloud Platform (data hosting)</li>
                                    <li>Firebase (authentication and database)</li>
                                    <li>Google Gemini API (AI analysis)</li>
                                </ul>
                            </li>
                        </ul>
                        <p>These providers are engaged under contracts that require appropriate security and confidentiality measures.</p>
                    </div>

                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">5. Security Measures</h2>
                        <p className="mb-4">We implement the following measures to help protect your information from unauthorized access, loss, or damage:</p>
                        <ul className="list-disc list-inside space-y-2 mb-4 pl-4">
                            <li><strong>Encryption:</strong> Encryption in transit (HTTPS) and at rest</li>
                            <li><strong>Access Controls:</strong> Per-user data isolation via Firestore Security Rules</li>
                            <li><strong>Authentication:</strong> Secure authentication via Firebase Authentication</li>
                            <li><strong>Privacy by Design:</strong> Camera video is processed in the browser and never transmitted to servers</li>
                        </ul>
                    </div>

                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">6. Your Rights</h2>
                        <p className="mb-4">You have the following rights:</p>
                        <ul className="list-disc list-inside space-y-2 mb-4 pl-4">
                            <li><strong>Access:</strong> View your posture history and settings within the App</li>
                            <li><strong>Correction and Deletion:</strong>
                                <ul className="list-disc list-inside ml-6 mt-2 space-y-1">
                                    <li>Edit session labels, tags, and notes</li>
                                    <li>Clear local storage</li>
                                    <li>Delete your account to remove associated Firestore data</li>
                                </ul>
                            </li>
                            <li><strong>Discontinue Use:</strong> Stop data collection by logging out or deleting your account</li>
                        </ul>
                    </div>

                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">7. Data Retention</h2>
                        <ul className="list-disc list-inside space-y-2 mb-4 pl-4">
                            <li><strong>Session Data:</strong> Session metadata stored in Firestore is automatically deleted after 90 days.</li>
                            <li><strong>Local Data:</strong> Data stored in your browser’s local storage is retained until you delete it.</li>
                        </ul>
                    </div>
                    
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">8. Cookies and Similar Technologies</h2>
                        <p className="mb-4">The App uses the following technologies:</p>
                        <ul className="list-disc list-inside space-y-2 mb-4 pl-4">
                            <li><strong>Local Storage:</strong> To save user settings and session history</li>
                            <li><strong>Firebase Authentication Tokens:</strong> To maintain login status</li>
                            <li><strong>Service Workers:</strong> To enable offline features and browser notifications</li>
                        </ul>
                        <p>These are essential to the App’s core functionality. Disabling them may prevent the App from working properly.</p>
                    </div>
                    
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">9. Use of External Services</h2>
                        <p className="mb-4">We use the following external services. Please also review their privacy terms:</p>
                        <ul className="list-disc list-inside space-y-2 mb-4 pl-4">
                            <li>Google Cloud Platform — Privacy Notice: <a href="https://cloud.google.com/terms/cloud-privacy-notice" target="_blank" rel="noopener noreferrer" className="text-brand-green-600 hover:underline">https://cloud.google.com/terms/cloud-privacy-notice</a></li>
                            <li>Firebase — Privacy & Security: <a href="https://firebase.google.com/support/privacy" target="_blank" rel="noopener noreferrer" className="text-brand-green-600 hover:underline">https://firebase.google.com/support/privacy</a></li>
                            <li>Google Gemini API — Terms/Privacy: <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noopener noreferrer" className="text-brand-green-600 hover:underline">https://ai.google.dev/gemini-api/terms</a></li>
                        </ul>
                    </div>

                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">10. Changes to This Policy</h2>
                        <p className="mb-4">We may update this Policy from time to time to reflect changes in laws or our services. Updates take effect when posted in the App or on our website. For material changes, we will notify you within the App or by other reasonable means.</p>
                    </div>

                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">11. Contact</h2>
                        <p className="mb-4">If you have questions or requests regarding this Policy, please contact:</p>
                        <ul className="list-none space-y-1">
                            <li><strong>App Name:</strong> Posturelyst</li>
                            <li><strong>Email:</strong> kyohei.doai@gmail.com</li>
                        </ul>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default PrivacyPolicy;
