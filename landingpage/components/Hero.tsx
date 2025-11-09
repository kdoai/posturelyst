
import React from 'react';

const HeroIllustration: React.FC = () => {
    return (
        <div className="rounded-2xl shadow-xl overflow-hidden bg-white w-[75%] mx-auto">
            <img 
                src="https://storage.googleapis.com/devpost_openimagefile/PostureImage.png" 
                alt="An illustration showing the Posturelyst application analyzing a person's posture as they work on a laptop."
                className="w-full h-auto"
            />
        </div>
    );
};

const Hero: React.FC = () => {
    const GET_STARTED_URL = "https://posture-frontend-*.run.app";
    return (
        <section id="hero" className="pt-24 md:pt-32 pb-16 bg-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid md:grid-cols-2 gap-12 items-center">
                    <div className="text-center md:text-left">
                        <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight">
                            Fix Your Posture.
                            <br />
                            <span className="text-brand-green-600">Feel the Difference.</span>
                        </h1>
                        <p className="mt-6 text-lg md:text-xl text-slate-600 max-w-lg mx-auto md:mx-0">
                            Stop slouching and start living pain-free with Posturelyst, your personal AI posture coach. Get real-time feedback and build healthier habits, right from your browser.
                        </p>
                        <div className="mt-8 flex justify-center md:justify-start">
                            <a
                                href={GET_STARTED_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-block bg-brand-green-500 text-white font-semibold py-3 px-8 rounded-lg hover:bg-brand-green-600 transition-colors duration-300 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
                            >
                                Get Started
                            </a>
                        </div>
                    </div>
                    <div className="mt-12 md:mt-0">
                        <HeroIllustration />
                    </div>
                </div>
            </div>
        </section>
    );
};

export default Hero;
