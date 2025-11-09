
import React from 'react';

interface IconProps {
    className?: string;
}

const ChartBarIcon: React.FC<IconProps> = ({ className = "w-8 h-8" }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
);

const SparklesIcon: React.FC<IconProps> = ({ className = "w-8 h-8" }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.293 2.293a1 1 0 01-1.414 1.414L12 6.414l-2.293 2.293a1 1 0 01-1.414-1.414L10 5m-4 7v4m2-2h-4m14-4l2.293 2.293a1 1 0 01-1.414 1.414L16 14.414l-2.293 2.293a1 1 0 01-1.414-1.414L14 13m5 4v4m2-2h-4" /></svg>
);

const EyeIcon: React.FC<IconProps> = ({ className = "w-8 h-8" }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
);

const ShieldCheckIcon: React.FC<IconProps> = ({ className = "w-8 h-8" }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
);


interface ValuePropCardProps {
    icon: React.ReactNode;
    title: string;
    description: string;
}

const ValuePropCard: React.FC<ValuePropCardProps> = ({ icon, title, description }) => (
    <div className="flex flex-col items-center text-center md:items-start md:text-left">
        <div className="flex-shrink-0 w-16 h-16 bg-brand-green-100 text-brand-green-600 rounded-xl flex items-center justify-center">
            {icon}
        </div>
        <h3 className="mt-4 text-xl font-bold text-slate-900">{title}</h3>
        <p className="mt-2 text-slate-600">{description}</p>
    </div>
);

const ValueProps: React.FC = () => {
    const props = [
        {
            icon: <ChartBarIcon />,
            title: 'Real-time Scoring',
            description: 'Get instant feedback on your posture with a live score. Understand your habits and see your progress over time.',
        },
        {
            icon: <SparklesIcon />,
            title: 'AI Coaching',
            description: 'Receive personalized tips and reminders from our AI coach to help you correct your posture and build healthier habits.',
        },
        {
            icon: <EyeIcon />,
            title: 'Visual Feedback',
            description: 'An intuitive on-screen overlay shows you exactly how to adjust your position for optimal alignment.',
        },
        {
            icon: <ShieldCheckIcon />,
            title: 'Privacy First',
            description: 'All video processing happens directly in your browser. Your camera data never leaves your computer.',
        },
    ];

    return (
        <section id="value-props" className="py-20 bg-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12">
                    {props.map((prop) => (
                        <ValuePropCard key={prop.title} {...prop} />
                    ))}
                </div>
            </div>
        </section>
    );
};

export default ValueProps;
