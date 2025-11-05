import React, { useState, useEffect } from 'react';
import { GoogleGenAI, Type, Chat } from "@google/genai";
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

interface HelpMessage {
  role: 'user' | 'model';
  text: string;
}

const manualText = `
### 1. Основні можливості

Застосунок має три основні функції:
- **Побудувати систему:** Створення індивідуальних або комплексних планів захисту рослин.
- **Визначити по фото:** Розпізнавання хвороб та шкідників за допомогою фотографії.
- **Головна сторінка:** Огляд популярних та нових препаратів на ринку.

---

### 2. Побудувати систему захисту

Ця функція дозволяє вам отримати рекомендації щодо конкретних препаратів або згенерувати повний план обробок на весь сезон.

**Крок 1: Оберіть тип ділянки**
- **Присадибні ділянки:** Ви отримаєте рекомендації з нормами для невеликих городів (зазвичай в мл/г на 10 л води або на сотку).
- **Поля:** Рекомендації будуть надані з нормами для великих площ (зазвичай в л/кг на гектар).

**Крок 2: Оберіть культуру**
Виберіть зі списку овочеву культуру, для якої потрібен захист.

**Крок 3: Оберіть проблему**
- **Бур'яни (Гербіциди):** Отримаєте список рекомендованих гербіцидів. Ви можете натиснути "Деталі" на картці препарату, щоб побачити спектр його дії та рекомендації по внесенню.
- **Хвороби (Фунгіциди):** Отримаєте список фунгіцидів. Ви можете використовувати фільтри, щоб відсортувати препарати за типом хвороб, які вони контролюють (наприклад, "Фітофтора", "Гнилі").
- **Шкідники (Інсектициди):** Отримаєте список інсектицидів. Також доступні фільтри за типом шкідників (наприклад, "Тлі", "Кліщі").
- **Інтегрована система:** Це найпотужніша функція. Вона створює комплексний план обробок проти хвороб та шкідників на весь сезон.
  - У спливаючому вікні вкажіть **вегетаційний період** у днях (від висадки розсади/сходів до останнього збору).
  - Програма згенерує таблицю з послідовними обробками, підбираючи сумісні препарати та чергуючи діючі речовини.

**Розрахунок та збереження плану**
Після генерації інтегрованої системи:
1. Введіть площу вашої ділянки у відповідне поле (в сотках або гектарах).
2. У таблиці з'явиться нова колонка "Кг(л) на площу" з розрахованою кількістю кожного препарату для вашої обробки.
3. Натисніть **"Зберегти (.txt)"**, щоб завантажити текстовий файл з цим розрахунком на ваш пристрій.
4. Всі збережені плани можна переглянути, натиснувши кнопку **"Збережені (N)"**. У цьому вікні можна завантажити всі плани одним файлом.

---

### 3. Визначити по фото

Якщо ви не знаєте, що саме турбує вашу рослину, скористайтесь цією функцією.

1. Натисніть на область завантаження, щоб зробити фото або вибрати його з галереї.
2. Для кращого результату робіть чіткі знімки ураженої частини рослини при денному світлі.
3. Штучний інтелект проаналізує зображення і надасть результат: назву культури, ймовірну проблему (хворобу чи шкідника), її опис та рівень впевненості у відсотках.
4. Якщо проблема успішно визначена, ви можете натиснути кнопку **"Знайти рішення"**, і застосунок автоматично перенаправить вас до розділу "Побудувати систему" з уже вибраною культурою та типом проблеми.

---

### 4. Інші функції

- **Бічне меню:** Натисніть на іконку меню у правому верхньому куті, щоб отримати доступ до всіх розділів, а також до цього довідкового вікна та інформації про програму.
- **Кнопка "Новий розрахунок":** З'являється під час створення системи захисту і дозволяє швидко скинути всі вибори та почати заново.
`;

const systemInstruction = `Ти — помічник-консультант для застосунку "Система Захисту Овочів". Твоя задача — відповідати на питання користувачів, базуючись виключно на тексті наданої інструкції. Якщо питання виходить за межі інструкції (наприклад, агрономічні поради, ціни на препарати, наявність у магазинах, поради для культур, яких немає в застосунку), ти повинен ввічливо відмовити у відповіді та запропонувати звернутися до Telegram-каналу експертів: https://t.me/+8aNKlycGgJhjZTI6. Не вигадуй інформацію. Відповідай чітко та українською мовою.

Ось інструкція для застосунку:
---
${manualText}
---
`;

const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<Page>('landing');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [isConsolidatedModalOpen, setIsConsolidatedModalOpen] = useState(false);
  const [builderInitialState, setBuilderInitialState] = useState<{ crop: CropType; problem: ProblemType } | undefined>(undefined);
  const [savedPlans, setSavedPlans] = useState<SavedPlan[]>([]);
  
  const [ai, setAi] = useState<GoogleGenAI | null>(null);
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const apiKey = process.env.API_KEY;
      if (!apiKey) {
        throw new Error("API ключ не знайдено. Перевірте конфігурацію середовища.");
      }
      const genAI = new GoogleGenAI({ apiKey });
      setAi(genAI);
    } catch (e: any) {
      console.error("Помилка ініціалізації Gemini: ", e);
      setInitError(e.message || "Не вдалося ініціалізувати ШІ-сервіс.");
    }
  }, []);

  const [helpChat, setHelpChat] = useState<Chat | null>(null);
  const [helpConversation, setHelpConversation] = useState<HelpMessage[]>([]);
  const [isHelpLoading, setIsHelpLoading] = useState(false);
  const [helpError, setHelpError] = useState<string | null>(null);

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
    if (!ai) {
      console.error('Помилка аналізу: екземпляр ШІ не ініціалізовано.', initError);
      return null;
    }
    try {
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

  const handleHelpModalOpen = () => {
    if (initError) {
      setHelpError(initError);
      setIsHelpModalOpen(true);
      return;
    }
    if (!ai) {
       setHelpError("ШІ-сервіс ще не готовий. Будь ласка, зачекайте.");
       setIsHelpModalOpen(true);
       return;
    }

    try {
      const newChat = ai.chats.create({
        model: 'gemini-2.5-flash',
        config: {
          systemInstruction: systemInstruction,
        },
      });
      setHelpChat(newChat);
      setHelpConversation([]);
      setHelpError(null);
      setIsHelpModalOpen(true);
    } catch (e) {
      console.error("Failed to create Gemini chat:", e);
      setHelpError("Не вдалося створити чат. Перевірте API ключ та з'єднання.");
      setIsHelpModalOpen(true);
    }
  };

  const handleHelpQuestion = async (question: string) => {
    if (!question.trim() || isHelpLoading || !helpChat) return;

    const userMessage: HelpMessage = { role: 'user', text: question };
    setHelpConversation(prev => [...prev, userMessage, { role: 'model', text: '' }]);
    setIsHelpLoading(true);
    setHelpError(null);

    try {
      const responseStream = await helpChat.sendMessageStream({ message: question });

      for await (const chunk of responseStream) {
        setHelpConversation(prev => {
          const newConversation = [...prev];
          const lastMessage = newConversation[newConversation.length - 1];
          if (lastMessage) {
            lastMessage.text += chunk.text;
          }
          return newConversation;
        });
      }
    } catch (e: any) {
      console.error("Gemini API error:", e);
      const errorMessage = 'Виникла помилка. Можливо, ваше питання виходить за межі моєї компетенції. Для агрономічних консультацій зверніться до Telegram-каналу: https://t.me/+8aNKlycGgJhjZTI6';
      setHelpConversation(prev => {
        const newConvo = [...prev];
        const lastMsg = newConvo[newConvo.length-1];
        if (lastMsg && lastMsg.role === 'model') {
            lastMsg.text = errorMessage;
        }
        return newConvo;
      });
    } finally {
      setIsHelpLoading(false);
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
                  isReady={!!ai && !initError}
                  initError={initError}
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
        onShowHelp={handleHelpModalOpen}
      />
      <main className="flex-grow">
        {renderCurrentPage()}
      </main>
      <Footer />
      <AboutModal isOpen={isAboutModalOpen} onClose={() => setIsAboutModalOpen(false)} />
      <HelpModal 
        isOpen={isHelpModalOpen} 
        onClose={() => setIsHelpModalOpen(false)}
        conversation={helpConversation}
        isLoading={isHelpLoading}
        error={helpError}
        onAsk={handleHelpQuestion}
      />
      <ConsolidatedResultsModal 
        isOpen={isConsolidatedModalOpen} 
        onClose={() => setIsConsolidatedModalOpen(false)}
        savedPlans={savedPlans}
      />
    </div>
  );
};

export default App;