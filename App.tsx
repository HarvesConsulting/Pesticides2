import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import LandingPage from './components/LandingPage';
import CollectiveAgronomistPage from './components/CollectiveAgronomistPage';
import Footer from './components/Footer';
import AboutModal from './components/AboutModal';
import ConsolidatedResultsModal from './components/ConsolidatedResultsModal';
import { SavedPlan } from './types';
import AnnouncementTicker from './components/AnnouncementTicker';
import { useTranslation } from './contexts/LanguageContext';

type Page = 'landing' | 'builder';

const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<Page>('landing');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isConsolidatedModalOpen, setIsConsolidatedModalOpen] = useState(false);
  const [savedPlans, setSavedPlans] = useState<SavedPlan[]>([]);
  const { language } = useTranslation();

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const handleNavigation = (page: Page) => {
    setCurrentPage(page);
  }
  
  const handleSavePlan = (plan: Omit<SavedPlan, 'id'>) => {
    const newPlan: SavedPlan = { ...plan, id: Date.now().toString() };
    setSavedPlans(prev => [...prev, newPlan]);
  };

  const renderCurrentPage = () => {
    switch (currentPage) {
      case 'builder':
        return <CollectiveAgronomistPage 
                  onBackToLanding={() => setCurrentPage('landing')} 
                  onSavePlan={handleSavePlan}
                  savedPlansCount={savedPlans.length}
                  onShowConsolidated={() => setIsConsolidatedModalOpen(true)}
                />;
      case 'landing':
      default:
        return <LandingPage />;
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      <Header 
        onHomeClick={() => handleNavigation('landing')}
        onMenuClick={() => setIsSidebarOpen(true)} 
      />
      <AnnouncementTicker />
      <Sidebar 
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onNavigate={handleNavigation}
        onShowAbout={() => setIsAboutModalOpen(true)}
      />
      <main className="flex-grow">
        {renderCurrentPage()}
      </main>
      <Footer />
      <AboutModal isOpen={isAboutModalOpen} onClose={() => setIsAboutModalOpen(false)} />
      <ConsolidatedResultsModal 
        isOpen={isConsolidatedModalOpen} 
        onClose={() => setIsConsolidatedModalOpen(false)}
        savedPlans={savedPlans}
      />
    </div>
  );
};

export default App;