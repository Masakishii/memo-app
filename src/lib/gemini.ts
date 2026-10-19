import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface AnalysisResult {
  category: string;
  ocr_text: string;
  todos: string[];
  schedule: string;
  table_summary: string;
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

    // 画像が添付されている場合は inlineData として追加
    if (base64Image) {
      const match = base64Image.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      const mimeType = match ? match[1] : 'image/png';
      const data = match ? match[2] : base64Image;

      contents.push({
        inlineData: {
          mimeType,
          data,
        },
      });
    }

    const promptText = `
あなたは建設現場・オフィス・日常のメモを整理する優秀なAIアシスタントです。
入力されたメモテキスト、および画像（手書きメモ、現場写真、表、図面など）を解析し、以下の項目を抽出してください。

【解析ルール】
1. category: メモの内容を端的に表す分類（例: 設備工事, 打合せ, 買出, スケジュール, ToDo, その他）
2. ocr_text: 画像内に文字や数字が含まれている場合、忠実に文字起こししてください（画像がない場合は空文字）
3. todos: メモや画像から読み取れる「やるべきこと」「確認事項」「作業指示」を箇条書きリストにしてください（該当なしは空配列）
4. schedule: 日時、期限、現場入り予定などがあれば抽出してください（該当なしは空文字）
5. table_summary: 表形式データや寸法・数量・金額などの数値がある場合、要約・集計・整理してください（該当なしは空文字）

【出力フォーマット】
必ず以下のJSON形式のみを出力してください（Markdownのバッククォート \`\`\`json も不要です）。
{
  "category": "分類名",
  "ocr_text": "文字起こし結果",
  "todos": ["タスク1", "タスク2"],
  "schedule": "日時や予定",
  "table_summary": "表や数値の要約"
}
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

    const responseText = response.text || '';
    const cleanJson = responseText.replace(/```json\n?|```/g, '').trim();

    return JSON.parse(cleanJson) as AnalysisResult;
  } catch (error) {
    console.error('Gemini 解析エラー:', error);
    return null;
  }
}