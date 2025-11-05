
import React, { useState } from 'react';
import { GoogleGenAI, Type } from "@google/genai";
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import LandingPage from './components/LandingPage';
import CollectiveAgronomistPage from './components/CollectiveAgronomistPage';
import StandaloneIdentifierPage from './components/StandaloneIdentifierPage';
import Footer from './components/Footer';
import AboutModal from './components/AboutModal';
import HelpModal from './components/AskModal';
import ConsolidatedResultsModal from './components/ConsolidatedResultsModal';
import { CropType, ProblemType, IdentificationResult, SavedPlan } from './types';
import { cropData } from './data/cropData';

type Page = 'landing' | 'builder' | 'identifier';

const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<Page>('landing');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [isConsolidatedModalOpen, setIsConsolidatedModalOpen] = useState(false);
  const [builderInitialState, setBuilderInitialState] = useState<{ crop: CropType; problem: ProblemType } | undefined>(undefined);
  const [savedPlans, setSavedPlans] = useState<SavedPlan[]>([]);

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result.split(',')[1]);
        } else {
          reject(new Error("Failed to convert blob to base64"));
        }
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const handleStartAnalysis = async (blob: Blob): Promise<IdentificationResult | null> => {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
      const base64Data = await blobToBase64(blob);

      const imagePart = {
        inlineData: {
          mimeType: blob.type,
          data: base64Data,
        },
      };

      const textPart = {
        text: `Identify the crop, disease or pest from this image. Provide the crop type, problem name, type (disease or pest), a brief description, and your confidence level (0 to 1). The crop must be one of these: ${Object.values(CropType).join(', ')}, or 'unknown'. The problem type must be 'disease', 'pest', or 'unknown'. Respond strictly in JSON format matching the provided schema.`,
      };
      
      const responseSchema = {
          type: Type.OBJECT,
          properties: {
              crop: { type: Type.STRING, description: `The crop type. Must be one of: ${Object.values(CropType).join(', ')} or 'unknown'.` },
              name: { type: Type.STRING, description: 'The common name of the disease or pest.' },
              type: { type: Type.STRING, description: "The type of problem. Must be 'disease', 'pest', or 'unknown'." },
              description: { type: Type.STRING, description: 'A brief description of the problem.' },
              confidence: { type: Type.NUMBER, description: 'A confidence score from 0.0 to 1.0.' },
          },
          required: ['crop', 'name', 'type', 'description', 'confidence']
      };

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: { parts: [imagePart, textPart] },
        config: {
          responseMimeType: "application/json",
          responseSchema: responseSchema,
        },
      });

      const jsonString = response.text.trim();
      const result = JSON.parse(jsonString);

      if (result.crop && Object.values(CropType).includes(result.crop as CropType)) {
        if (result.type === 'disease' && cropData[result.crop as CropType].fungicides.length === 0) {
            result.type = 'unknown';
        }
        if (result.type === 'pest' && cropData[result.crop as CropType].insecticides.length === 0) {
            result.type = 'unknown';
        }
      } else {
        result.crop = 'unknown';
      }
      
      return result as IdentificationResult;
    } catch (error) {
      console.error('Error during AI analysis:', error);
      return null;
    }
  };

  const handleNavigateToBuilder = (crop: CropType, problem: ProblemType) => {
    setBuilderInitialState({ crop, problem });
    setCurrentPage('builder');
  };

  const handleNavigation = (page: Page) => {
    if (page === 'builder') {
        setBuilderInitialState(undefined);
    }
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
                  initialState={builderInitialState}
                  onSavePlan={handleSavePlan}
                  savedPlansCount={savedPlans.length}
                  onShowConsolidated={() => setIsConsolidatedModalOpen(true)}
                />;
      case 'identifier':
        return <StandaloneIdentifierPage 
                  onBackToLanding={() => setCurrentPage('landing')} 
                  onNavigateToBuilder={handleNavigateToBuilder}
                  onStartAnalysis={handleStartAnalysis}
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
      <Sidebar 
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onNavigate={handleNavigation}
        onShowAbout={() => setIsAboutModalOpen(true)}
        onShowHelp={() => setIsHelpModalOpen(true)}
      />
      <main className="flex-grow">
        {renderCurrentPage()}
      </main>
      <Footer />
      <AboutModal isOpen={isAboutModalOpen} onClose={() => setIsAboutModalOpen(false)} />
      <HelpModal isOpen={isHelpModalOpen} onClose={() => setIsHelpModalOpen(false)} />
      <ConsolidatedResultsModal 
        isOpen={isConsolidatedModalOpen} 
        onClose={() => setIsConsolidatedModalOpen(false)}
        savedPlans={savedPlans}
      />
    </div>
  );
};

export default App;