import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface AnalysisResult {
  mode: 'expense' | 'construction' | 'schedule' | 'general';
  category: string;
  summary: string;
  todos: string[];
  // 経費モード用
  expense?: {
    date: string;
    store: string;
    amount: number;
    tax: number;
  };
  // 現場監督モード用
  construction?: {
    equipment: string[];
    safety_check: string;
    next_step: string;
  };
  // カレンダー連携用
  schedule?: {
    title: string;
    date: string; // YYYYMMDD 形式
  };
}

export async function analyzeMemo(
  content?: string,
  base64Image?: string | null
): Promise<AnalysisResult | null> {
  if (!process.env.GEMINI_API_KEY) return null;

  try {
    const contents: any[] = [];

    if (base64Image) {
      const match = base64Image.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      contents.push({
        inlineData: {
          mimeType: match ? match[1] : 'image/png',
          data: match ? match[2] : base64Image,
        },
      });
    }

    const promptText = `
あなたは建設現場・オフィス・日常の業務をサポートする優秀なAIアシスタントです。
入力されたテキストや画像（レシート、現場写真、図面、メモなど）を解析し、内容から最も適切な「モード（mode）」を自動判定して、以下のJSONフォーマットで出力してください。

【モード判定ルール】
- expense: 領収書、レシート、請求書、金額のメモなど
- construction: 現場の写真、図面、配管や資材のメモなど
- schedule: 日時や予定、打ち合わせの約束など
- general: 上記以外の一般的なメモや文字起こし

【JSON出力フォーマット（これ以外のテキストは出力しないこと）】
{
  "mode": "expense | construction | schedule | general",
  "category": "分類名（例: 交通費, 設備工事, 打ち合わせ など）",
  "summary": "内容の要約、または画像内の文字起こし",
  "todos": ["やるべきことや確認事項1", "その2"],
  "expense": {
    "date": "購入日（例: 2026/10/19）",
    "store": "店舗名や支払先",
    "amount": 10000,
    "tax": 1000
  },
  "construction": {
    "equipment": ["配管50A", "バルブ"],
    "safety_check": "安全上の懸念点や注意点（なければ空文字）",
    "next_step": "推測される次の工程やアクション"
  },
  "schedule": {
    "title": "カレンダーに登録する予定のタイトル",
    "date": "20261025" // 必ずYYYYMMDDの8桁の数字にすること
  }
}
※該当しない項目のオブジェクトは省略して構いません。
`;

    if (content) {
      contents.push({ text: `メモ内容:\n${content}\n\n${promptText}` });
    } else {
      contents.push({ text: promptText });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents,
    });

    const cleanJson = (response.text || '').replace(/```json\n?|```/g, '').trim();
    return JSON.parse(cleanJson) as AnalysisResult;
  } catch (error) {
    console.error('Gemini 解析エラー:', error);
    return null;
  }
}