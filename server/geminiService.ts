import { GoogleGenAI } from '@google/genai';

export interface AiChatHistoryItem {
  role: 'user' | 'model';
  text: string;
}

const DEFAULT_MODEL = 'gemini-4-hydrogen';

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Сервіс ШІ-консультанта тимчасово недоступний: не налаштовано API-ключ на сервері.');
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

const AGRONOMIST_SYSTEM_INSTRUCTIONS: Record<'uk' | 'en', string> = {
  uk: 'Ти — ШІ-асистент для застосунку "Система захисту овочевих культур". Надавай короткі та корисні відповіді на питання про овочівництво, захист рослин та функції застосунку. Завжди відповідай мовою запиту користувача.',
  en: 'You are an AI assistant for the "Vegetable Protection System" application. Provide concise and helpful answers to questions about vegetable farming, crop protection, and application features. Always answer in the language of the user\'s question.',
};

export async function generateAgronomistChatReply(params: {
  question: string;
  history?: AiChatHistoryItem[];
  language?: 'uk' | 'en';
}): Promise<string> {
  const question = params.question.trim().slice(0, 2000);
  if (!question) {
    throw new Error('Запитання не може бути порожнім.');
  }

  const ai = getGeminiClient();

  const safeHistory = (params.history || [])
    .filter(
      (item): item is AiChatHistoryItem =>
        Boolean(item) &&
        (item.role === 'user' || item.role === 'model') &&
        typeof item.text === 'string' &&
        item.text.trim().length > 0
    )
    .slice(-24)
    .map((item) => ({
      role: item.role,
      parts: [{ text: item.text.trim().slice(0, 2500) }],
    }));

  const contents = [
    ...safeHistory,
    {
      role: 'user' as const,
      parts: [{ text: question }],
    },
  ];

  const lang: 'uk' | 'en' = params.language === 'en' ? 'en' : 'uk';
  const systemInstruction = AGRONOMIST_SYSTEM_INSTRUCTIONS[lang];

  const response = await ai.models.generateContent({
    model: DEFAULT_MODEL,
    contents,
    config: { systemInstruction },
  });

  const replyText = (response.text || '').trim();
  if (!replyText) {
    throw new Error('Модель не повернула текстової відповіді. Спробуйте переформулювати запит.');
  }

  return replyText;
}
