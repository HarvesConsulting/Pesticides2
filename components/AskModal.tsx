
import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, Chat } from '@google/genai';
import { QuestionIcon } from './icons/QuestionIcon';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface Message {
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

const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose }) => {
  const [chat, setChat] = useState<Chat | null>(null);
  const [conversation, setConversation] = useState<Message[]>([]);
  const [question, setQuestion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
        const newChat = ai.chats.create({
          model: 'gemini-2.5-flash',
          config: {
            systemInstruction: systemInstruction,
          },
        });
        setChat(newChat);
        setConversation([]);
        setQuestion('');
        setError(null);
        contentRef.current?.scrollTo(0, 0); // Scroll to top on open
      } catch (e) {
        console.error("Failed to initialize Gemini:", e);
        setError("Не вдалося ініціалізувати ШІ. Перевірте API ключ та з'єднання.");
      }
    }
  }, [isOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversation]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || isLoading || !chat) return;

    const userMessage: Message = { role: 'user', text: question };
    setConversation(prev => [...prev, userMessage, { role: 'model', text: '' }]);
    setQuestion('');
    setIsLoading(true);
    setError(null);

    try {
      const responseStream = await chat.sendMessageStream({ message: question });

      for await (const chunk of responseStream) {
        setConversation(prev => {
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
      setConversation(prev => [...prev.slice(0, -1), { role: 'model', text: errorMessage }]);
    } finally {
      setIsLoading(false);
    }
  };

  const renderFormattedText = (text: string) => {
      const urlRegex = /(https?:\/\/[^\s]+)/g;
      const parts = text.split(urlRegex);
      return parts.map((part, i) =>
        urlRegex.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
            {part}
          </a>
        ) : (
          part
        )
      );
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-white rounded-lg shadow-xl w-full max-w-3xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
        style={{ height: '90vh', maxHeight: '800px' }}
      >
        <div className="flex justify-between items-center p-4 border-b shrink-0">
          <h2 className="text-xl font-bold text-green-800 flex items-center">
            <QuestionIcon />
            <span className="ml-2">Довідка / Запитання</span>
          </h2>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100" aria-label="Закрити">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        <div ref={contentRef} className="flex-1 p-4 overflow-y-auto bg-gray-50">
          <div className="prose prose-sm sm:prose-base max-w-none mb-6 p-4 bg-white border rounded-lg">
            <h2 id="manual-title">Довідка по застосунку "Система Захисту Овочів"</h2>
            <p>Ласкаво просимо! Цей посібник допоможе вам максимально ефективно використовувати наш застосунок для захисту вашого врожаю.</p>
            
            <h3>1. Основні можливості</h3>
            <p>Застосунок має три основні функції:</p>
            <ul>
              <li><strong>Побудувати систему:</strong> Створення індивідуальних або комплексних планів захисту рослин.</li>
              <li><strong>Визначити по фото:</strong> Розпізнавання хвороб та шкідників за допомогою фотографії.</li>
              <li><strong>Головна сторінка:</strong> Огляд популярних та нових препаратів на ринку.</li>
            </ul>

            <h3>2. Побудувати систему захисту</h3>
            <p>Ця функція дозволяє вам отримати рекомендації щодо конкретних препаратів або згенерувати повний план обробок на весь сезон.</p>
            <p><strong>Крок 1: Оберіть тип ділянки</strong></p>
            <ul>
                <li><strong>Присадибні ділянки:</strong> Ви отримаєте рекомендації з нормами для невеликих городів (зазвичай в мл/г на 10 л води або на сотку).</li>
                <li><strong>Поля:</strong> Рекомендації будуть надані з нормами для великих площ (зазвичай в л/кг на гектар).</li>
            </ul>
            <p><strong>Крок 2: Оберіть культуру</strong><br/>Виберіть зі списку овочеву культуру, для якої потрібен захист.</p>
            <p><strong>Крок 3: Оберіть проблему</strong></p>
            <ul>
                <li><strong>Бур'яни, Хвороби, Шкідники:</strong> Отримаєте список препаратів. Використовуйте фільтри для уточнення пошуку.</li>
                <li><strong>Інтегрована система:</strong> Створює комплексний план обробок на весь сезон. Вам потрібно буде вказати вегетаційний період у днях.</li>
            </ul>
            <p><strong>Розрахунок та збереження плану</strong><br/>Після генерації інтегрованої системи, введіть площу вашої ділянки, щоб розрахувати кількість препарату. План можна зберегти як текстовий файл (.txt) і переглянути всі збережені розрахунки.</p>

            <h3>3. Визначити по фото</h3>
            <p>Якщо ви не знаєте, що саме турбує вашу рослину, скористайтесь цією функцією.</p>
            <ol>
              <li>Зробіть чітке фото ураженої частини рослини або виберіть його з галереї.</li>
              <li>ШІ проаналізує зображення і надасть результат: назву культури, ймовірну проблему, її опис та рівень впевненості.</li>
              <li>Якщо проблема успішно визначена, натисніть "Знайти рішення", щоб перейти до створення плану захисту.</li>
            </ol>

            <h3>4. Інші функції</h3>
            <ul>
                <li><strong>Бічне меню:</strong> Надає швидкий доступ до всіх розділів.</li>
                <li><strong>Кнопка "Новий розрахунок":</strong> Дозволяє швидко почати створення нової системи захисту з нуля.</li>
            </ul>
          </div>

          <div className="space-y-4">
            {conversation.map((msg, index) => (
              <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-prose p-3 rounded-lg prose prose-sm sm:prose-base ${msg.role === 'user' ? 'bg-green-600 text-white' : 'bg-white text-gray-800 border'}`}>
                  {renderFormattedText(msg.text) || (isLoading && index === conversation.length - 1 ? <div className="animate-pulse h-4 w-4 bg-gray-300 rounded-full"></div> : null)}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
          {error && <p className="text-red-500 text-center mt-4">{error}</p>}
        </div>

        <div className="p-4 border-t shrink-0">
          <p className="text-sm text-gray-600 mb-2">Залишились питання щодо роботи застосунку? Запитайте тут:</p>
          <form onSubmit={handleAsk} className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Як зберегти розрахунок?"
              className="flex-1 px-4 py-2 border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-green-500"
              disabled={isLoading || error !== null}
            />
            <button
              type="submit"
              disabled={isLoading || !question.trim()}
              className="px-6 py-2 bg-green-600 text-white font-semibold rounded-full hover:bg-green-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {isLoading ? '...' : 'Надіслати'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default HelpModal;
