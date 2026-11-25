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
  base64Image?: string | null,
  customApiKey?: string
): Promise<AnalysisResult | null> {
  const apiKey = (customApiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    console.warn('GEMINI_API_KEY が未設定のため AI 解析をスキップします');
    return null;
  }

  try {
    const parts: Array<Record<string, unknown>> = [];

    if (base64Image && base64Image.startsWith('data:')) {
      const match = base64Image.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (match) {
        parts.push({
          inline_data: {
            mime_type: match[1],
            data: match[2],
          },
        });
      }
    }

    const now = new Date();
    const currentDate = now.toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });

    const promptText = `
あなたは日常のプライベート管理から建設現場・オフィス業務までサポートする優秀なAIアシスタントです。
入力されたテキストや画像を解析し、内容から最も適切な「モード（mode）」を自動判定して、以下のJSONフォーマットで出力してください。

【重要：日時計算について】
現在の日時は「${currentDate}」です。
「明日」「来週」「明後日」といった相対的な表現は、必ずこの現在日時を基準にして正確な日付に計算して出力してください。

【解析・抽出ルール】
1. mode: expense(領収書/買い物/金額), construction(現場/図面/資材), schedule(予定/日時), general(一般・プライベートメモ)
2. purpose: このメモの「趣旨・一番伝えたいこと」を1〜2文で簡潔に記載してください。
3. tags: Discordでの後日検索用に、内容に関連するキーワードタグを3〜6個抽出してください（記号は付けず単語のみ）。
4. todos: ユーザーがやるべきこと、確認事項、買い物リストを具体的に箇条書きで抽出してください（なければ空配列）。
5. schedule: 日時や予定があればタイトルと「開始日時(start)」「終了日時(end)」を抽出。
   ※日時は必ず "YYYYMMDDTHHMMSS" の形式（例: 午後7時なら 20261025T190000）。終了時間が不明な場合は開始時間の1時間後に設定してください。終日予定の場合は時間を T000000 と T235959 にしてください。

【JSON出力フォーマット（これ以外のテキストは出力しないこと）】
{
  "mode": "schedule",
  "category": "主要分類名",
  "tags": ["メモ", "要確認"],
  "purpose": "メモの趣旨",
  "summary": "内容の全体要約",
  "todos": ["タスク1"],
  "expense": { "date": "", "store": "", "amount": 0, "tax": 0 },
  "construction": { "equipment": [], "safety_check": "", "next_step": "" },
  "schedule": { "title": "予定タイトル", "start": "20261021T090000", "end": "20261021T100000" }
}
`;

    if (content && content.trim()) {
      parts.push({ text: `メモ内容:\n${content}\n\n${promptText}` });
    } else {
      parts.push({ text: promptText });
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    let rawText = '';
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              responseMimeType: 'application/json',
            },
          }),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = await res.json();
        rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (rawText) break;
      } catch (err) {
        console.warn(`Gemini API 呼び出し試行 ${attempt}/3 失敗:`, err);
        if (attempt < 3) {
          await sleep(attempt * 1200);
        } else {
          throw err;
        }
      }
    }

    const cleanJson = rawText.replace(/```json\n?|```/g, '').trim();
    return JSON.parse(cleanJson) as AnalysisResult;
  } catch (error) {
    console.error('Gemini 解析エラー:', error);
    return null;
  }
}