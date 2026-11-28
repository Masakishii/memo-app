export interface AnalysisResult {
  mode: 'expense' | 'construction' | 'schedule' | 'general';
  category: string;
  tags: string[];
  purpose: string;
  summary: string;
  todos: string[];
  schedule?: {
    title: string;
    start: string;
    end: string;
  } | null;
  expense?: {
    store: string;
    amount: number;
    tax: number;
  } | null;
  construction?: {
    equipment: string[];
    safety_check: string;
  } | null;
  errorDetail?: string;
}

export async function analyzeMemo(
  content: string,
  base64Image?: string | null,
  customApiKey?: string
): Promise<AnalysisResult | null> {
  const apiKey = (customApiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return null;
  }

  try {
    const todayJst = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
    const parts: Record<string, unknown>[] = [
      {
        text: `あなたは現場管理・業務管理アシスタントです。現在の日付は ${todayJst} (JST) です。
以下のメモ（または添付画像・レシート・現場写真・CSVデータ）を解析し、必ず次のJSON形式のみで出力してください。

{
  "mode": "expense | construction | schedule | general のいずれか1つ",
  "category": "分類名（例: 現場作業, 資材・経費, 打ち合わせ, 安全確認, プライベート）",
  "tags": ["関連キーワード1", "関連キーワード2"],
  "purpose": "メモの趣旨・目的（1行）",
  "summary": "要点の要約または画像の文字起こし",
  "todos": ["抽出したTodoタスク1", "タスク2"],
  "schedule": {
    "title": "予定タイトル（予定がある場合のみ、なければnull）",
    "start": "YYYYMMDDTHHMMSS",
    "end": "YYYYMMDDTHHMMSS"
  },
  "expense": {
    "store": "店名（レシート・経費の場合のみ、なければnull）",
    "amount": 0,
    "tax": 0
  },
  "construction": {
    "equipment": ["使用機材・資材（現場メモの場合のみ）"],
    "safety_check": "安全確認事項・注意点"
  }
}

【メモ内容】
${content || '（添付画像を参照）'}`,
      },
    ];

    if (base64Image && base64Image.startsWith('data:')) {
      const match = base64Image.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        parts.push({
          inlineData: {
            mimeType: match[1],
            data: match[2],
          },
        });
      }
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return {
        mode: 'general',
        category: 'エラー',
        tags: [],
        purpose: '',
        summary: '',
        todos: [],
        errorDetail: `HTTP ${res.status}: ${errText.slice(0, 200)}`,
      };
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!rawText) {
      return {
        mode: 'general',
        category: 'エラー',
        tags: [],
        purpose: '',
        summary: '',
        todos: [],
        errorDetail: `空レスポンス: ${JSON.stringify(data).slice(0, 200)}`,
      };
    }

    const cleaned = rawText.replace(/```json\s*|\s*```/g, '').trim();
    const parsed = JSON.parse(cleaned);

    return {
      mode: parsed.mode || 'general',
      category: parsed.category || '未分類',
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      purpose: parsed.purpose || '',
      summary: parsed.summary || '',
      todos: Array.isArray(parsed.todos) ? parsed.todos : [],
      schedule: parsed.schedule && parsed.schedule.title ? parsed.schedule : null,
      expense: parsed.expense && parsed.expense.store ? parsed.expense : null,
      construction: parsed.construction || null,
    };
  } catch (err) {
    return {
      mode: 'general',
      category: 'エラー',
      tags: [],
      purpose: '',
      summary: '',
      todos: [],
      errorDetail: err instanceof Error ? err.message : String(err),
    };
  }
}