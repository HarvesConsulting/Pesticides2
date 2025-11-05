
import React, { useState, useRef, useEffect } from 'react';
import { QuestionIcon } from './icons/QuestionIcon';

interface Message {
  role: 'user' | 'model';
  text: string;
}

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  conversation: Message[];
  isLoading: boolean;
  error: string | null;
  onAsk: (question: string) => void;
}

const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose, conversation, isLoading, error, onAsk }) => {
  const [question, setQuestion] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversation]);
  
  useEffect(() => {
    if (isOpen) {
      contentRef.current?.scrollTo(0, 0); // Scroll to top on open
      setQuestion('');
    }
  }, [isOpen]);

  const handleAsk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || isLoading) return;
    onAsk(question);
    setQuestion('');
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
