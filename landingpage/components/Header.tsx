
import React, { useState, useEffect } from 'react';

const Logo: React.FC = () => (
    <div className="flex items-center space-x-2">
        <svg aria-hidden="true" width="36" height="36" viewBox="0 0 40 40" className="text-brand-green-600">
            <path d="M35 20C35 11.7157 28.2843 5 20 5C11.7157 5 5 11.7157 5 20C5 28.2843 11.7157 35 20 35" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" transform="rotate(-135 20 20)" />
            <path d="M14 30V22H22" stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="flex flex-col">
            <span className="font-bold text-xl text-slate-800 tracking-tight leading-tight">POSTURELYST</span>
            <span className="text-xs text-slate-500 leading-tight -mt-0.5">Your Posture Companion</span>
        </div>
    </div>
);


const NavLink: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => (
    <a href={href} className="text-slate-600 hover:text-brand-green-600 transition-colors duration-200">{children}</a>
);

const Header: React.FC = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [isScrolled, setIsScrolled] = useState(false);

    const GET_STARTED_URL = "https://posture-frontend-*.run.app";

    useEffect(() => {
        const handleScroll = () => {
            setIsScrolled(window.scrollY > 10);
        };
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const navLinks = [
        { href: '#how-it-works', text: 'How it works' },
        { href: '#features', text: 'Features' },
        { href: '#faq', text: 'FAQ' },
        { href: '#privacy-policy', text: 'Privacy' },
    ];

    return (
        <header className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${isScrolled ? 'bg-white/80 backdrop-blur-sm shadow-md' : 'bg-transparent'}`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between h-20">
                    <a href="#" aria-label="Posturelyst Home">
                       <Logo />
                    </a>
                    <div className="hidden md:flex items-center space-x-8">
                        {navLinks.map(link => <NavLink key={link.href} href={link.href}>{link.text}</NavLink>)}
                    </div>
                    <div className="hidden md:block">
                        <a href={GET_STARTED_URL} target="_blank" rel="noopener noreferrer" className="inline-block bg-brand-green-500 text-white font-semibold py-2 px-5 rounded-lg hover:bg-brand-green-600 transition-colors duration-300 shadow-sm hover:shadow-md transform hover:-translate-y-0.5">
                            Get Started
                        </a>
                    </div>
                    <div className="md:hidden">
                        <button onClick={() => setIsOpen(!isOpen)} className="text-slate-600 hover:text-brand-green-600 focus:outline-none">
                            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={isOpen ? "M6 18L18 6M6 6l12 12" : "M4 6h16M4 12h16M4 18h16"} />
                            </svg>
                        </button>
                    </div>
                </div>
            </div>
            {isOpen && (
                <div className="md:hidden bg-white shadow-lg">
                    <div className="px-2 pt-2 pb-3 space-y-1 sm:px-3">
                         {navLinks.map(link => 
                            <a key={link.href} href={link.href} onClick={() => setIsOpen(false)} className="block px-3 py-2 rounded-md text-base font-medium text-slate-600 hover:text-brand-green-600 hover:bg-slate-50">{link.text}</a>
                         )}
                    </div>
                    <div className="p-4 border-t border-slate-200">
                        <a href={GET_STARTED_URL} target="_blank" rel="noopener noreferrer" className="w-full text-center block bg-brand-green-500 text-white font-semibold py-3 px-5 rounded-lg hover:bg-brand-green-600 transition-colors duration-300 shadow-sm">
                            Get Started
                        </a>
                    </div>
                </div>
            )}
        </header>
    );
};

export default Header;
