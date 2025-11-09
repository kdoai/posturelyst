import React from 'react';

const Logo: React.FC = () => (
    <div className="flex items-center space-x-2">
        <svg aria-hidden="true" width="32" height="32" viewBox="0 0 40 40" className="text-brand-green-600">
            <path d="M35 20C35 11.7157 28.2843 5 20 5C11.7157 5 5 11.7157 5 20C5 28.2843 11.7157 35 20 35" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" transform="rotate(-135 20 20)" />
            <path d="M14 30V22H22" stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="flex flex-col">
            <span className="font-bold text-lg text-slate-800 tracking-tight leading-tight">POSTURELYST</span>
            <span className="text-xs text-slate-500 leading-tight -mt-0.5">Your Posture Companion</span>
        </div>
    </div>
);

const Footer: React.FC = () => {
    const year = new Date().getFullYear();
    const links = [
        { name: 'Terms', href: '#terms-of-service' },
        { name: 'Privacy', href: '#privacy-policy' },
    ];

    return (
        <footer className="bg-white border-t border-slate-200">
            <div className="max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col md:flex-row justify-between items-center space-y-4 md:space-y-0">
                    <div>
                        <a href="#" aria-label="Posturelyst Home">
                            <Logo />
                        </a>
                    </div>
                    <div className="flex space-x-6">
                        {links.map((link) => (
                            <a key={link.name} href={link.href} className="text-base text-slate-500 hover:text-slate-900">
                                {link.name}
                            </a>
                        ))}
                    </div>
                    <div className="text-base text-slate-500">
                        &copy; {year} Posturelyst. All rights reserved.
                    </div>
                </div>
            </div>
        </footer>
    );
};

export default Footer;