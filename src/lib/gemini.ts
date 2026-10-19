import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface AnalysisResult {
  mode: 'expense' | 'construction' | 'schedule' | 'general';
  category: string;
  summary: string;
  todos: string[];
  // メールドラフト
  email_draft?: {
    subject: string;
    body: string;
  };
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
    date: string;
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
入力されたテキストや画像を解析し、内容から最も適切な「モード（mode）」を自動判定して、以下のJSONフォーマットで出力してください。

【解析・抽出ルール】
1. mode: expense(領収書/金額), construction(現場/図面/資材), schedule(予定/日時), general(一般)
2. todos: ユーザーがやるべきこと、確認事項、手配が必要なものを具体的に箇条書きで抽出してください（なければ空配列）。
3. email_draft: メモの内容をそのまま報告・連絡・相談できるビジネスメールの下書き（件名と丁寧な本文）。該当内容が薄い場合でも簡易的な共有文面を作成すること。
4. schedule: 日時や予定があれば title と date (YYYYMMDD形式)。

【JSON出力フォーマット（これ以外のテキストは出力しないこと）】
{
  "mode": "expense | construction | schedule | general",
  "category": "分類名",
  "summary": "内容の要約、または画像内の文字起こし",
  "todos": ["タスク1", "タスク2"],
  "email_draft": {
    "subject": "【共有】本日の状況および今後の対応について",
    "body": "お疲れ様です。標記の件につきまして、以下の通りご報告いたします..."
  },
  "expense": { "date": "", "store": "", "amount": 0, "tax": 0 },
  "construction": { "equipment": [], "safety_check": "", "next_step": "" },
  "schedule": { "title": "", "date": "20261025" }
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