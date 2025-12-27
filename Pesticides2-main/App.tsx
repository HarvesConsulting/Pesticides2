
import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import LandingPage from './components/LandingPage';
import CollectiveAgronomistPage from './components/CollectiveAgronomistPage';
import Footer from './components/Footer';
import AboutModal from './components/AboutModal';
import AskModal from './components/AskModal';
import SupportModal from './components/SupportModal';
import ConsolidatedResultsModal from './components/ConsolidatedResultsModal';
import { SavedPlan } from './types';
import AnnouncementTicker from './components/AnnouncementTicker';
import { useTranslation } from './contexts/LanguageContext';
import { GoogleGenAI, Chat } from '@google/genai';
import ProductListModal from './components/ProductListModal'; // Import the new modal

type Page = 'landing' | 'builder';

interface Message {
  role: 'user' | 'model';
  text: string;
}

const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<Page>('landing');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isAskModalOpen, setIsAskModalOpen] = useState(false);
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);
  const [isConsolidatedModalOpen, setIsConsolidatedModalOpen] = useState(false);
  const [savedPlans, setSavedPlans] = useState<SavedPlan[]>([]);
  const [loadPlanRequest, setLoadPlanRequest] = useState<SavedPlan | null>(null);
  
  const { language, t } = useTranslation();

  // AI Chat State
  const [chatSession, setChatSession] = useState<Chat | null>(null);
  const [conversation, setConversation] = useState<Message[]>([]);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.lang = language;
    
    // Re-initialize chat session when language changes to update system prompt
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const chat = ai.chats.create({
        model: 'gemini-3-flash-preview',
        config: {
          systemInstruction: t('aiSystemInstruction'),
        },
      });
      setChatSession(chat);
      setConversation([{ role: 'model', text: t('aiWelcome') }]);
      setAiError(null);
    } catch (e) {
      console.error(e);
      setAiError(t('aiErrorInit'));
    }
  }, [language, t]);

  const handleAskAi = async (question: string) => {
    if (!chatSession || aiError) return;
    
    setConversation(prev => [...prev, { role: 'user', text: question }]);
    setIsAiLoading(true);

    try {
        const response = await chatSession.sendMessage({ message: question });
        setConversation(prev => [...prev, { role: 'model', text: response.text }]);
    } catch(e) {
        console.error(e);
        setAiError(t('aiErrorResponse'));
    } finally {
        setIsAiLoading(false);
    }
  };

  const handleNavigation = (page: Page) => {
    setCurrentPage(page);
  }
  
  const handleSavePlan = (plan: Omit<SavedPlan, 'id'>) => {
    const newPlan: SavedPlan = { ...plan, id: Date.now().toString() };
    setSavedPlans(prev => [...prev, newPlan]);
  };
  
  const handleDeletePlan = (planId: string) => {
    setSavedPlans(prev => prev.filter(plan => plan.id !== planId));
  };

  const handleLoadPlan = (plan: SavedPlan) => {
    setLoadPlanRequest(plan);
    setCurrentPage('builder');
    setIsConsolidatedModalOpen(false);
  };


  const renderCurrentPage = () => {
    switch (currentPage) {
      case 'builder':
        return <CollectiveAgronomistPage 
                  onBackToLanding={() => setCurrentPage('landing')} 
                  onSavePlan={handleSavePlan}
                  savedPlansCount={savedPlans.length}
                  onShowConsolidated={() => setIsConsolidatedModalOpen(true)}
                  loadPlanRequest={loadPlanRequest}
                  onLoadPlanHandled={() => setLoadPlanRequest(null)}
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
        onShowHelp={() => setIsAskModalOpen(true)}
        onShowSupport={() => setIsSupportModalOpen(true)}
      />
      <main className="flex-grow">
        {renderCurrentPage()}
      </main>
      <Footer />
      <AboutModal isOpen={isAboutModalOpen} onClose={() => setIsAboutModalOpen(false)} />
      <AskModal
        isOpen={isAskModalOpen}
        onClose={() => setIsAskModalOpen(false)}
        conversation={conversation}
        isLoading={isAiLoading}
        error={aiError}
        onAsk={handleAskAi}
      />
      <SupportModal isOpen={isSupportModalOpen} onClose={() => setIsSupportModalOpen(false)} />
      <ConsolidatedResultsModal 
        isOpen={isConsolidatedModalOpen} 
        onClose={() => setIsConsolidatedModalOpen(false)}
        savedPlans={savedPlans}
        onDeletePlan={handleDeletePlan}
        onLoadPlan={handleLoadPlan}
      />
    </div>
  );
};

export default App;
