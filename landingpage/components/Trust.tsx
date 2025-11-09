import React, { useState } from 'react';

const ShieldCheckIcon: React.FC = () => (
    <svg className="h-12 w-12 text-brand-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
);

const ChevronDownIcon: React.FC<{className?: string}> = ({ className }) => (
     <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
);


interface FAQItemProps {
    question: string;
    answer: string;
    isOpen: boolean;
    onClick: () => void;
}

const FAQItem: React.FC<FAQItemProps> = ({ question, answer, isOpen, onClick }) => (
    <div className="border-b border-slate-200">
        <button
            className="w-full flex justify-between items-center text-left py-4"
            onClick={onClick}
        >
            <span className="text-lg font-medium text-slate-800">{question}</span>
            <ChevronDownIcon className={`w-6 h-6 text-brand-green-500 transform transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
        </button>
        <div className={`overflow-hidden transition-all duration-300 ease-in-out ${isOpen ? 'max-h-96' : 'max-h-0'}`}>
             <div className="pb-4 text-slate-600">
                {answer}
            </div>
        </div>
    </div>
);


const Trust: React.FC = () => {
    const [openIndex, setOpenIndex] = useState<number | null>(null);

    const faqs = [
        {
            question: "Is my camera data safe?",
            answer: "Absolutely. All video processing is done entirely within your web browser. Your camera feed is never sent to our servers or stored anywhere. Your privacy is our top priority."
        },
        {
            question: "What technology does it use?",
            answer: "Posturelyst uses on-device machine learning (MediaPipe Pose) that runs entirely in your browser to analyze your posture from your webcam in real time—no video ever leaves your device."
        },
        {
            question: "Do I need to install any software?",
            answer: "No installation is required! Posturelyst is a web application that runs in modern browsers like Chrome, Firefox, and Edge."
        },
        {
            question: "Is it completely free?",
            answer: "Yes, Posturelyst is currently free to use. Our goal is to make health and wellness tools accessible to everyone."
        }
    ];

    const handleToggle = (index: number) => {
        setOpenIndex(openIndex === index ? null : index);
    };


    return (
        <section id="trust" className="py-20 bg-slate-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-16 items-start">
                <div id="privacy" className="bg-white p-8 rounded-xl shadow-lg">
                    <div className="flex items-center gap-4">
                        <ShieldCheckIcon />
                        <h2 className="text-3xl font-extrabold text-slate-900">
                            Your Privacy, Guaranteed
                        </h2>
                    </div>
                    <p className="mt-6 text-slate-600">
                        We believe that your health data is your own. That's why Posturelyst was built with a "privacy-first" approach.
                    </p>
                     <p className="mt-4 text-slate-600">
                        The AI-powered posture analysis happens entirely on your device, within your web browser. <strong>No images, video, or personal data are ever uploaded, saved, or transmitted to any server.</strong> What happens on your computer stays on your computer.
                    </p>
                </div>

                <div id="faq">
                    <h2 className="text-3xl font-extrabold text-slate-900 mb-6">
                        Frequently Asked Questions
                    </h2>
                    <div className="space-y-2">
                        {faqs.map((faq, index) => (
                           <FAQItem 
                                key={index}
                                question={faq.question}
                                answer={faq.answer}
                                isOpen={openIndex === index}
                                onClick={() => handleToggle(index)}
                            />
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
};

export default Trust;