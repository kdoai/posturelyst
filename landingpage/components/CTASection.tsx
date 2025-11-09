
import React from 'react';

const CTASection: React.FC = () => {
    const GET_STARTED_URL = "https://posture-frontend-*.run.app";
    return (
        <section className="bg-brand-green-600">
            <div className="max-w-4xl mx-auto text-center py-16 px-4 sm:py-20 sm:px-6 lg:px-8">
                <h2 className="text-3xl font-extrabold text-white sm:text-4xl">
                    <span className="block">Ready to improve your posture?</span>
                </h2>
                <p className="mt-4 text-lg leading-6 text-brand-green-100">
                    Start your journey to better health and comfort today. It's free and instant.
                </p>
                <a
                    href={GET_STARTED_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-8 w-full inline-flex items-center justify-center px-8 py-4 border border-transparent rounded-lg shadow-md text-lg font-bold text-brand-green-600 bg-white hover:bg-brand-green-50 sm:w-auto transition-all duration-300 transform hover:scale-105"
                >
                    Get Started Now
                </a>
            </div>
        </section>
    );
};

export default CTASection;
