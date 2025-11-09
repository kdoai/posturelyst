
import React from 'react';

interface IconProps {
    className?: string;
}

const CameraIcon: React.FC<IconProps> = ({ className = "w-10 h-10" }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
);

const CogIcon: React.FC<IconProps> = ({ className = "w-10 h-10" }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
);

const PresentationChartBarIcon: React.FC<IconProps> = ({ className = "w-10 h-10" }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 13v-1m4 1v-3m4 3V8M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z" /></svg>
);


interface StepProps {
    step: number;
    icon: React.ReactNode;
    title: string;
    description: string;
}

const StepCard: React.FC<StepProps> = ({ step, icon, title, description }) => (
    <div className="relative text-center">
        <div className="flex flex-col items-center">
            <div className="w-20 h-20 bg-brand-green-500 text-white rounded-full flex items-center justify-center text-2xl font-bold shadow-lg">
                {step}
            </div>
            <div className="mt-6 text-brand-green-500">{icon}</div>
            <h3 className="mt-4 text-xl font-bold text-slate-900">{title}</h3>
            <p className="mt-2 text-slate-600">{description}</p>
        </div>
    </div>
);


const HowItWorks: React.FC = () => {
    return (
        <section id="how-it-works" className="py-20 bg-slate-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="text-center">
                    <h2 className="text-3xl font-extrabold text-slate-900 sm:text-4xl">
                        Getting started is easy
                    </h2>
                    <p className="mt-4 text-xl text-slate-600">
                        Just three simple steps to better posture.
                    </p>
                </div>

                <div className="mt-16 grid md:grid-cols-3 gap-12 items-start">
                    <StepCard 
                        step={1} 
                        icon={<CameraIcon />}
                        title="Allow Camera"
                        description="Grant browser permission to access your webcam. Your privacy is protected as no data is sent to our servers."
                    />
                     <StepCard 
                        step={2} 
                        icon={<CogIcon />}
                        title="Start Analysis"
                        description="Our AI gets to work, analyzing your posture in real time through your webcam feed, right in your browser."
                    />
                     <StepCard 
                        step={3} 
                        icon={<PresentationChartBarIcon />}
                        title="Get Score & Advice"
                        description="Receive your live posture score and actionable advice to make immediate improvements and build lasting habits."
                    />
                </div>
            </div>
        </section>
    );
};

export default HowItWorks;
