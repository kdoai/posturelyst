
import React from 'react';

const TermsOfService: React.FC = () => {
    return (
        <section className="py-24 md:py-32 bg-white">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-slate-700">
                <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 mb-8">Terms of Service</h1>
                <p className="mb-6">These Terms of Service (hereinafter referred to as the “Terms”) set forth the conditions for the use of “Posturelyst” (hereinafter referred to as the “App”). By using this App, you are deemed to have agreed to these Terms.</p>

                <div className="space-y-8">
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 1 (Scope of Application)</h2>
                        <p className="mb-2">These Terms shall apply to all relationships between the provider of this App (hereinafter referred to as the “Company”) and users of the App.</p>
                        <p className="mb-2">Any rules, guidelines, or other conditions posted by the Company regarding the use of the App shall constitute part of these Terms.</p>
                        <p>In the event of any inconsistency between these Terms and the rules or guidelines described above, such rules or guidelines shall prevail unless otherwise specified.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 2 (Definitions)</h2>
                        <p className="mb-4">The definitions of terms used in these Terms are as follows:</p>
                        <ul className="list-disc list-inside space-y-2 pl-4">
                            <li><strong>App:</strong> The web application named “Posturelyst” provided by the Company.</li>
                            <li><strong>User:</strong> An individual who uses this App.</li>
                            <li><strong>Registration Information:</strong> Information registered by a user within the App.</li>
                            <li><strong>Service:</strong> The various features provided through the App, including posture analysis, AI-generated suggestions, and activity history management.</li>
                        </ul>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 3 (Purpose of the App)</h2>
                        <p className="mb-2">The App is designed to analyze a user’s posture and provide information to help improve it.</p>
                        <p className="mb-2">The App is not a medical device and is not intended for diagnosis, treatment, or prevention of any medical condition.</p>
                        <p>Users acknowledge that this App does not replace medical consultation or professional healthcare. If users experience any health issues, they should consult a medical professional.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 4 (User Registration)</h2>
                        <p className="mb-2">Individuals wishing to use the App shall register in accordance with the procedures specified by the Company, after agreeing to these Terms.</p>
                        <p className="mb-2">Registration may be completed through one of the following methods:</p>
                        <ul className="list-disc list-inside ml-6 mt-2 mb-4 space-y-1">
                            <li>By email address and password</li>
                            <li>By signing in with a Google account</li>
                        </ul>
                        <p className="mb-2">The Company may refuse registration if:</p>
                        <ul className="list-disc list-inside ml-6 mt-2 space-y-1">
                            <li>The applicant has previously violated these Terms;</li>
                            <li>The registration contains false, incorrect, or missing information;</li>
                            <li>The applicant is, or is involved with, antisocial forces (such as organized crime groups or similar organizations); or</li>
                            <li>The Company otherwise deems registration inappropriate.</li>
                        </ul>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 5 (Management of Registration Information)</h2>
                        <p className="mb-2">Users shall manage their registration information responsibly.</p>
                        <p className="mb-2">Users shall not transfer or lend their registration credentials to any third party.</p>
                        <p className="mb-2">If the combination of login credentials matches registered information, the Company will regard that use as the user’s own.</p>
                        <p>The Company bears no responsibility for any damages arising from insufficient management, misuse, or unauthorized use of registration information.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 6 (Usage Fees)</h2>
                        <p className="mb-2">The basic functions of this App are provided free of charge.</p>
                        <p className="mb-2">If paid features are introduced in the future, the Company will notify users in advance and obtain their consent.</p>
                        <p>Users are responsible for any internet or data communication fees incurred when using the App.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 7 (Prohibited Conduct)</h2>
                        <p className="mb-4">Users shall not engage in any of the following acts while using the App:</p>
                        <ul className="list-disc list-inside space-y-2 pl-4">
                            <li>Violating laws or public order and morals</li>
                            <li>Conduct related to criminal activity</li>
                            <li>Infringing upon the intellectual property, portrait rights, privacy, reputation, or other rights or interests of the Company or third parties</li>
                            <li>Damaging or interfering with the servers or network functions of the App</li>
                            <li>Engaging in conduct that could disrupt the operation of the App</li>
                            <li>Unauthorized access or attempts thereof</li>
                            <li>Collecting or storing personal information of other users</li>
                            <li>Impersonating other users</li>
                            <li>Providing benefits, directly or indirectly, to antisocial forces in relation to the Service</li>
                            <li>Harassing, defaming, or causing discomfort to other users or third parties</li>
                            <li>Reverse engineering, decompiling, or disassembling the App or its source code</li>
                            <li>Using the App for commercial purposes without the Company’s prior written consent</li>
                            <li>Any other acts the Company deems inappropriate</li>
                        </ul>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 8 (Suspension or Interruption of the App)</h2>
                        <p className="mb-4">The Company may suspend or interrupt all or part of the App without prior notice if:</p>
                        <ul className="list-disc list-inside space-y-2 pl-4 mb-4">
                            <li>Maintenance or updates are being performed on the App’s system;</li>
                            <li>Operation becomes difficult due to force majeure (e.g., earthquakes, lightning, fire, power outages, or natural disasters);</li>
                            <li>Computers or communication lines stop due to accidents;</li>
                            <li>External services (e.g., Google Cloud Platform, Firebase) experience disruptions; or</li>
                            <li>The Company otherwise determines that provision of the App is difficult.</li>
                        </ul>
                        <p>The Company shall not be liable for any loss or damage incurred by users or third parties due to such suspension or interruption.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 9 (Usage Restrictions and Deregistration)</h2>
                        <p className="mb-4">The Company may restrict use of the App or delete a user’s registration without prior notice if:</p>
                        <ul className="list-disc list-inside space-y-2 pl-4 mb-4">
                            <li>The user violates any provision of these Terms;</li>
                            <li>False information is found in the registration;</li>
                            <li>The user does not respond to communications for a certain period;</li>
                            <li>The App is unused for an extended period; or</li>
                            <li>The Company deems continued use inappropriate.</li>
                        </ul>
                        <p>The Company shall not be liable for any damages arising from actions taken under this Article.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 10 (Withdrawal)</h2>
                        <p className="mb-2">Users may withdraw from the App following the procedure prescribed by the Company.</p>
                        <p className="mb-2">Articles 11 (Disclaimer) and 12 (Intellectual Property Rights) shall remain in effect after withdrawal.</p>
                        <p>Upon withdrawal, user data stored in Firestore will be deleted, but data stored in the browser’s local storage must be deleted manually by the user.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 11 (Disclaimer)</h2>
                        <p className="mb-2">The Company makes no warranties regarding the completeness, accuracy, reliability, or usefulness of the content or information provided by the App.</p>
                        <p className="mb-2">The App is a posture-support tool and not a medical device or medical service. Users should consult healthcare professionals for any medical concerns.</p>
                        <p className="mb-2">The Company shall not be liable for any physical discomfort, injuries, or health issues resulting from the use of the App.</p>
                        <p className="mb-2">The Company does not guarantee the absence of defects, errors, bugs, or infringements in the App.</p>
                        <p className="mb-2">The Company shall not be liable for any damages arising from the use of the App, except as required under the Consumer Contract Act of Japan.</p>
                        <p className="mb-2">Even in cases where liability is not excluded under the preceding paragraph, the Company shall not be liable for any special or consequential damages arising from unforeseeable circumstances.</p>
                        <p>The Company assumes no responsibility for any transactions, communications, or disputes between users or between a user and a third party.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 12 (Intellectual Property Rights)</h2>
                        <p className="mb-2">All intellectual property rights related to the App belong to the Company or its licensors. These Terms do not grant any license to such rights.</p>
                        <p className="mb-2">Intellectual property rights of data (e.g., session notes or labels) submitted by users belong to the users.</p>
                        <p>Users grant the Company a worldwide, non-exclusive, royalty-free, transferable, and sublicensable license to use such data for purposes limited to service improvement and feature enhancement.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 13 (Handling of Personal Information)</h2>
                        <p>The Company shall handle personal information obtained through the App appropriately in accordance with its Privacy Policy.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 14 (Amendments to the Terms)</h2>
                        <p className="mb-2">The Company may revise these Terms at any time without prior notice if deemed necessary.</p>
                        <p className="mb-2">Revised Terms shall become effective when displayed within the App.</p>
                        <p>Continued use of the App after changes constitutes acceptance of the revised Terms.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 15 (Notices and Communications)</h2>
                        <p className="mb-2">All notices or communications between the user and the Company shall be conducted by methods designated by the Company.</p>
                        <p>Unless users submit a change request following the prescribed method, the Company may assume the registered contact information is valid, and any notices sent to it shall be deemed received at the time of dispatch.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 16 (Modification or Termination of the Service)</h2>
                        <p>The Company may change the content of the App or discontinue its provision at any time without notice and shall not be liable for any damages resulting therefrom.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 17 (Transfer of the Service)</h2>
                        <p className="mb-2">If the Company transfers the App or its business to another entity, it may also transfer its rights and obligations under these Terms, as well as user registration and other customer information, to the transferee. Users are deemed to have agreed to such transfer in advance.</p>
                        <p>The above shall also apply to mergers, corporate splits, or other organizational restructurings involving the transfer of business operations.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 18 (Severability)</h2>
                        <p>If any provision of these Terms is found to be invalid or unenforceable, the remaining provisions shall remain in full force and effect.</p>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-4">Article 19 (Governing Law and Jurisdiction)</h2>
                        <p className="mb-2">These Terms shall be governed by and construed in accordance with the laws of Japan.</p>
                        <p>Any disputes arising in connection with the App shall be subject to the exclusive jurisdiction of the court having jurisdiction over the location of the Company’s head office.</p>
                    </div>
                    <div className="pt-8 text-sm text-slate-500">
                        <p>Date of Enactment: November 6, 2025</p>
                        <p>Date of Last Revision: November 6, 2025</p>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default TermsOfService;
