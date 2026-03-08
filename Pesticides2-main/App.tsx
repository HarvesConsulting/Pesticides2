
import React, { useState, useEffect, useCallback } from 'react';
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

type Page = 'landing' | 'builder';

interface Message {
  role: 'user' | 'model';
  text: string;
}

const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return localStorage.getItem('is_auth') === 'true';
  });
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState(false);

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
    if (!isAuthenticated) return;
    document.documentElement.lang = language;
    
    try {
      const apiKey = process.env.API_KEY || '';
      if (!apiKey) {
        console.warn('Gemini API key is missing');
        setAiError(t('aiErrorInit'));
        return;
      }
      const ai = new GoogleGenAI({ apiKey });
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
      console.error('AI Init Error:', e);
      setAiError(t('aiErrorInit'));
    }
  }, [language, t, isAuthenticated]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === 'admin') {
      setIsAuthenticated(true);
      localStorage.setItem('is_auth', 'true');
      setLoginError(false);
    } else {
      setLoginError(true);
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    localStorage.removeItem('is_auth');
    setPasswordInput('');
  };

  const handleAskAi = async (question: string) => {
    if (!chatSession || aiError) return;
    
    setConversation(prev => [...prev, { role: 'user', text: question }]);
    setIsAiLoading(true);

    try {
        const response = await chatSession.sendMessage({ message: question });
        setConversation(prev => [...prev, { role: 'model', text: response.text }]);
    } catch(e) {
        console.error('AI Response Error:', e);
        setAiError(t('aiErrorResponse'));
    } finally {
        setIsAiLoading(false);
    }
  };

  const handleNavigation = (page: Page) => {
    setCurrentPage(page);
  }
  
  const handleSavePlan = (plan: Omit<SavedPlan, 'id'>) => {
    const newPlan: SavedPlan = { ...plan, id: (Date.now() + Math.random()).toString() };
    setSavedPlans(prev => [...prev, newPlan]);
  };
  
  const handleDeletePlan = (planId: string) => {
    setSavedPlans(prev => prev.filter(plan => plan.id !== planId));
  };

  const handleLoadPlan = useCallback((plan: SavedPlan) => {
    setLoadPlanRequest({ ...plan }); // New reference to trigger useEffect
    setCurrentPage('builder');
    setIsConsolidatedModalOpen(false);
  }, []);

  const onLoadPlanHandled = useCallback(() => {
    setLoadPlanRequest(null);
  }, []);

  const handleImportMultiplePlans = (plans: SavedPlan[]) => {
    // Merge with existing plans and ensure new unique IDs to prevent conflicts
    const newPlansWithUniqueIds = plans.map(p => ({
        ...p,
        id: (Date.now() + Math.random()).toString()
    }));
    
    setSavedPlans(prev => [...prev, ...newPlansWithUniqueIds]);
    setIsConsolidatedModalOpen(true);
  };

  const renderCurrentPage = () => {
    switch (currentPage) {
      case 'builder':
        return <CollectiveAgronomistPage 
                  onBackToLanding={() => setCurrentPage('landing')} 
                  onSavePlan={handleSavePlan}
                  savedPlans={savedPlans}
                  onImportMultiplePlans={handleImportMultiplePlans}
                  onShowConsolidated={() => setIsConsolidatedModalOpen(true)}
                  loadPlanRequest={loadPlanRequest}
                  onLoadPlanHandled={onLoadPlanHandled}
                />;
      case 'landing':
      default:
        return <LandingPage />;
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-emerald-900 font-sans">
        <div className="w-full max-w-md p-8 bg-white rounded-2xl shadow-2xl border border-emerald-100">
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-gray-800">Agro-Advisor AI</h1>
            <p className="text-gray-500 text-sm mt-1">Вхід у систему</p>
          </div>
          
          <form onSubmit={handleLogin} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Пароль</label>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className={`w-full px-4 py-3 rounded-xl border ${loginError ? 'border-red-500 bg-red-50' : 'border-gray-200'} focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all`}
                placeholder="Введіть пароль..."
                autoFocus
              />
              {loginError && (
                <p className="text-red-500 text-xs mt-2 flex items-center">
                  <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  Невірний пароль. Спробуйте ще раз.
                </p>
              )}
            </div>
            
            <button
              type="submit"
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 rounded-xl shadow-lg shadow-emerald-200 transition-all active:scale-95"
            >
              Увійти
            </button>
          </form>

          <div className="mt-4 text-center">
            <button 
              onClick={() => {
                window.location.href = "mailto:lashyn.aleksandr@gmail.com?subject=Запит на доступ до Agro-Advisor AI";
              }}
              className="text-emerald-600 hover:text-emerald-700 text-sm font-medium transition-colors cursor-pointer block w-full py-1"
            >
              Отримати доступ
            </button>
            <div className="mt-3 p-2 bg-gray-50 rounded-lg border border-gray-100">
              <p className="text-[10px] text-gray-400 mb-1">Або скопіюйте пошту:</p>
              <div className="flex items-center justify-center gap-2">
                <span className="text-xs text-gray-600 font-mono">lashyn.aleksandr@gmail.com</span>
                <button 
                  onClick={() => {
                    navigator.clipboard.writeText("lashyn.aleksandr@gmail.com");
                    alert("Пошту скопійовано!");
                  }}
                  className="p-1 hover:bg-emerald-50 rounded transition-colors"
                  title="Скопіювати"
                >
                  <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
          
          <div className="mt-8 pt-6 border-t border-gray-100 text-center">
            <p className="text-xs text-gray-400 uppercase tracking-widest font-medium">
              Система захисту овочів © 2026
            </p>
          </div>
        </div>
      </div>
    );
  }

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
        onLogout={handleLogout}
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
        onImportProfile={handleImportMultiplePlans}
      />
    </div>
  );
};

export default App;
