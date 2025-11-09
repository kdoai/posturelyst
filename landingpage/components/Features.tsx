
import React from 'react';

interface IconProps {
    className?: string;
}

const ClockIcon: React.FC<IconProps> = ({ className = "w-8 h-8" }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
);

const HeartIcon: React.FC<IconProps> = ({ className = "w-8 h-8" }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 016.364 0L12 7.5l1.318-1.182a4.5 4.5 0 116.364 6.364L12 20.064l-7.682-7.682a4.5 4.5 0 010-6.364z" /></svg>
);

const DevicePhoneMobileIcon: React.FC<IconProps> = ({ className = "w-8 h-8" }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>
);

const BellIcon: React.FC<IconProps> = ({ className = "w-8 h-8" }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
);


interface FeatureCardProps {
    icon: React.ReactNode;
    title: string;
    description: string;
}

const FeatureCard: React.FC<FeatureCardProps> = ({ icon, title, description }) => (
    <div className="bg-white p-6 rounded-xl shadow-md hover:shadow-xl transition-shadow duration-300 flex flex-col items-center text-center">
        <div className="w-16 h-16 bg-brand-green-100 text-brand-green-600 rounded-full flex items-center justify-center">
            {icon}
        </div>
        <h3 className="mt-5 text-lg font-semibold text-slate-900">{title}</h3>
        <p className="mt-2 text-base text-slate-500">{description}</p>
    </div>
);

const Features: React.FC = () => {
    const features = [
        { icon: <ClockIcon />, title: "History & Progress Tracking", description: "Review your posture history and see your progress over time." },
        { icon: <HeartIcon />, title: "Guided Stretches & Exercises", description: "Follow guided stretches and exercises to relieve pain and improve your posture." },
        { icon: <DevicePhoneMobileIcon />, title: "Improvement Week Settings", description: "Set up weekly goals and track your progress to build healthier habits." },
        { icon: <BellIcon />, title: "Customizable Notifications", description: "Get real-time alerts to correct your posture, even when the app is in the background." },
    ];

    return (
        <section id="features" className="py-20 bg-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="text-center">
                    <h2 className="text-3xl font-extrabold text-slate-900 sm:text-4xl">
                        Packed with useful features
                    </h2>
                    <p className="mt-4 text-xl text-slate-600">
                        Everything you need to build a healthier sitting habit.
                    </p>
                </div>
                <div className="mt-16 max-w-lg mx-auto grid gap-8 md:grid-cols-2 lg:grid-cols-4 lg:max-w-none">
                    {features.map((feature) => (
                        <FeatureCard key={feature.title} {...feature} />
                    ))}
                </div>
            </div>
        </section>
    );
};

export default Features;
