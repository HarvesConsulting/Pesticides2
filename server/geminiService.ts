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

export async function generateAgronomistChatReply(params: {
  question: string;
  history?: AiChatHistoryItem[];
  systemInstruction?: string;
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

  const systemInstruction = params.systemInstruction?.trim().slice(0, 2000);

  const response = await ai.models.generateContent({
    model: DEFAULT_MODEL,
    contents,
    config: systemInstruction ? { systemInstruction } : undefined,
  });

  const replyText = (response.text || '').trim();
  if (!replyText) {
    throw new Error('Модель не повернула текстової відповіді. Спробуйте переформулювати запит.');
  }

  return replyText;
}
