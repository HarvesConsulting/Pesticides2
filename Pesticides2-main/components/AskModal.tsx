import React, { useState, useRef, useEffect } from 'react';
import { QuestionIcon } from './icons/QuestionIcon';
import { useTranslation } from '../contexts/LanguageContext';

interface Message {
  role: 'user' | 'model';
  text: string;
}

interface AskModalProps {
  isOpen: boolean;
  onClose: () => void;
  conversation: Message[];
  isLoading: boolean;
  error: string | null;
  onAsk: (question: string) => void;
}

const AskModal: React.FC<AskModalProps> = ({ isOpen, onClose, conversation, isLoading, error, onAsk }) => {
  const [question, setQuestion] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();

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
  
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ask-modal-title"
    >
      <div
        className="bg-white rounded-lg shadow-xl w-full max-w-3xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
        style={{ height: '90vh', maxHeight: '800px' }}
      >
        <div className="flex justify-between items-center p-4 border-b shrink-0">
          <h2 id="ask-modal-title" className="text-xl font-bold text-green-800 flex items-center">
            <QuestionIcon />
            <span className="ml-2">{t('askModalTitle')}</span>
          </h2>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100" aria-label={t('close')}>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        <div ref={contentRef} className="flex-1 p-4 overflow-y-auto bg-gray-50">
          <div className="prose prose-sm sm:prose-base max-w-none mb-6 p-4 bg-white border rounded-lg">
            <h2 id="manual-title">{t('manualTitle')}</h2>
            <p>{t('manualP1')}</p>
            
            <h3>{t('manualH1')}</h3>
            <ul>
              <li><strong>{t('manualH1_B1')}:</strong> {t('manualH1_P1')}</li>
              <li><strong>{t('manualH1_B2')}:</strong> {t('manualH1_P2')}</li>
            </ul>

            <h3>{t('manualH2')}</h3>
            <p>{t('manualH2_P1')}</p>
            <p><strong>{t('manualH2_S1_Title')}</strong></p>
            <ul>
                <li><strong>{t('manualH2_S1_B1')}:</strong> {t('manualH2_S1_P1')}</li>
                <li><strong>{t('manualH2_S1_B2')}:</strong> {t('manualH2_S1_P2')}</li>
            </ul>
            <p><strong>{t('manualH2_S2_Title')}</strong><br/>{t('manualH2_S2_P1')}</p>
            <p><strong>{t('manualH2_S3_Title')}</strong></p>
            <ul>
                <li>{t('manualH2_S3_P1')}</li>
                <li>{t('manualH2_S3_P2')}</li>
            </ul>
            <p><strong>{t('manualH2_S4_Title')}</strong><br/>{t('manualH2_S4_P1')}</p>
          </div>

          <div className="space-y-4">
            {conversation.map((msg, index) => (
              <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-prose p-3 rounded-lg prose prose-sm sm:prose-base ${msg.role === 'user' ? 'bg-green-600 text-white' : 'bg-white text-gray-800 border'}`}>
                  {msg.text || (isLoading && index === conversation.length - 1 ? <div className="animate-pulse h-4 w-4 bg-gray-300 rounded-full"></div> : null)}
                </div>
              </div>
            ))}
             {isLoading && conversation.length > 0 && conversation[conversation.length - 1].role === 'user' && (
                <div className="flex justify-start">
                    <div className="max-w-prose p-3 rounded-lg bg-white text-gray-800 border">
                        <div className="flex items-center space-x-2">
                            <div className="animate-pulse h-2 w-2 bg-gray-400 rounded-full"></div>
                            <div className="animate-pulse h-2 w-2 bg-gray-400 rounded-full" style={{ animationDelay: '200ms' }}></div>
                            <div className="animate-pulse h-2 w-2 bg-gray-400 rounded-full" style={{ animationDelay: '400ms' }}></div>
                        </div>
                    </div>
                </div>
             )}
            <div ref={messagesEndRef} />
          </div>
          {error && <p className="text-red-500 text-center mt-4">{error}</p>}
        </div>

        <div className="p-4 border-t shrink-0">
          <p className="text-sm text-gray-600 mb-2">{t('askHelpText')}</p>
          <form onSubmit={handleAsk} className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t('askPlaceholder')}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-green-500"
              disabled={isLoading || !!error}
            />
            <button
              type="submit"
              disabled={isLoading || !question.trim()}
              className="px-6 py-2 bg-green-600 text-white font-semibold rounded-full hover:bg-green-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {isLoading ? '...' : t('sendButton')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default AskModal;
