import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface AnalysisResult {
  mode: 'expense' | 'construction' | 'schedule' | 'general';
  category: string;
  tags: string[];
  purpose: string;
  summary: string;
  todos: string[];
  expense?: {
    date: string;
    store: string;
    amount: number;
    tax: number;
  };
  construction?: {
    equipment: string[];
    safety_check: string;
    next_step: string;
  };
  schedule?: {
    title: string;
    start: string; // YYYYMMDDTHHMMSS
    end: string;   // YYYYMMDDTHHMMSS
  };
}

export async function analyzeMemo(
  content?: string,
  base64Image?: string | null
): Promise<AnalysisResult | null> {
  if (!process.env.GEMINI_API_KEY) {
    console.warn('GEMINI_API_KEY が設定されていません');
    return null;
  }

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
現在の日時は2026年です。

【解析・抽出ルール】
1. mode: expense(領収書/金額), construction(現場/図面/資材), schedule(予定/日時), general(一般)
2. purpose: このメモの「趣旨・一番伝えたいこと」を1〜2文で簡潔に記載してください。
3. tags: Discordでの後日検索用に、内容に関連するキーワードタグを3〜6個抽出してください（例: 現場名, 機材名, 作業種別, 取引先名, 重要度など。記号は付けず単語のみ）。
4. todos: ユーザーがやるべきこと、確認事項、手配が必要なものを具体的に箇条書きで抽出してください（なければ空配列）。
5. schedule: 日時や予定があればタイトルと「開始日時(start)」「終了日時(end)」を抽出。
   ※日時は必ず "YYYYMMDDTHHMMSS" の形式（例: 午後7時なら 20261025T190000）。終了時間が不明な場合は開始時間の1時間後に設定してください。終日予定の場合は時間を T000000 と T235959 にしてください。

【JSON出力フォーマット（これ以外のテキストは出力しないこと）】
{
  "mode": "schedule",
  "category": "主要分類名（例: 配管工事, 交通費, 定例会など）",
  "tags": ["現場A", "50A配管", "資材発注", "要確認"],
  "purpose": "メモの趣旨や一番重要なポイント",
  "summary": "内容の全体要約、または画像内の文字起こし",
  "todos": ["タスク1", "タスク2"],
  "expense": { "date": "", "store": "", "amount": 0, "tax": 0 },
  "construction": { "equipment": [], "safety_check": "", "next_step": "" },
  "schedule": { "title": "タイヤ交換作業", "start": "20261025T190000", "end": "20261025T200000" }
}
※該当しない項目のオブジェクトは省略して構いません。
`;

    if (content) {
      contents.push({ text: `メモ内容:\n${content}\n\n${promptText}` });
    } else {
      contents.push({ text: promptText });
    }

    let response: any = null;
    let lastError: any = null;

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        response = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents,
        });
        if (response) break;
      } catch (err: any) {
        lastError = err;
        console.warn(`Gemini API 呼び出し試行 ${attempt}/3 失敗:`, err?.message || err);
        if (attempt < 3) {
          await sleep(attempt * 1500);
        }
      }
    }

    if (!response) {
      throw lastError || new Error('Gemini API のリトライ上限に達しました');
    }

    const cleanJson = (response.text || '').replace(/```json\n?|```/g, '').trim();
    return JSON.parse(cleanJson) as AnalysisResult;
  } catch (error) {
    console.error('Gemini 解析エラー:', error);
    return null;
  }
}