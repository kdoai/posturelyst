
import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import Hero from './components/Hero';
import ValueProps from './components/ValueProps';
import HowItWorks from './components/HowItWorks';
import Features from './components/Features';
import Trust from './components/Trust';
import CTASection from './components/CTASection';
import Footer from './components/Footer';
import PrivacyPolicy from './components/PrivacyPolicy';
import TermsOfService from './components/TermsOfService';

const App: React.FC = () => {
  const [page, setPage] = useState(window.location.hash);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      setPage(hash);
      
      const separatePages = ['#privacy-policy', '#terms-of-service'];
      // Scroll to top for separate pages or when returning to the homepage,
      // but allow default anchor behavior for in-page links.
      if (separatePages.includes(hash) || hash === '' || hash === '#') {
        window.scrollTo(0, 0);
      }
    };

    window.addEventListener('hashchange', handleHashChange, false);

    // Initial check in case the page is loaded with a hash
    handleHashChange();

    return () => {
      window.removeEventListener('hashchange', handleHashChange, false);
    };
  }, []);

  const renderPage = () => {
    switch (page) {
      case '#privacy-policy':
        return <PrivacyPolicy />;
      case '#terms-of-service':
        return <TermsOfService />;
      default:
        return (
          <main>
            <Hero />
            <ValueProps />
            <HowItWorks />
            <Features />
            <Trust />
            <CTASection />
          </main>
        );
    }
  };

  return (
    <div className="bg-white text-slate-800 font-sans antialiased">
      <Header />
      {renderPage()}
      <Footer />
    </div>
  );
};

export default App;
