import { AnalysisResult } from './gemini';

interface DiscordSendParams {
  content?: string;
  base64Image?: string | null;
  csvData?: string | null;
}

// -------------------------------------------
// 1. メモ本体（テキスト・画像・CSV）をDiscordに送信する関数
// -------------------------------------------
export async function sendToDiscord({ content, base64Image, csvData }: DiscordSendParams) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return {};

  try {
    const formData = new FormData();
    if (content) {
      formData.append('content', `📝 **新規メモ**\n${content}`);
    }

    let fileIndex = 0;

    // 画像ファイルを添付
    if (base64Image) {
      const match = base64Image.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      const mimeType = match ? match[1] : 'image/png';
      const base64Data = match ? match[2] : base64Image;

      const buffer = Buffer.from(base64Data, 'base64');
      const blob = new Blob([buffer], { type: mimeType });
      formData.append(`files[${fileIndex}]`, blob, 'memo-image.png');
      fileIndex++;
    }

    // CSVファイルを添付（Excel文字化け防止のためにBOMを付与）
    if (csvData) {
      const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
      const blob = new Blob([bom, csvData], { type: 'text/csv;charset=utf-8' });
      formData.append(`files[${fileIndex}]`, blob, 'table-data.csv');
      fileIndex++;
    }

    const res = await fetch(`${webhookUrl}?wait=true`, {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) throw new Error(`Discord API error: ${res.statusText}`);

    const result = await res.json();
    
    // アプリ上での表示用には画像のURLを優先して返す
    const imageAttachment = result.attachments?.find((a: any) => a.filename === 'memo-image.png');
    const attachmentUrl = imageAttachment ? imageAttachment.url : (result.attachments?.[0]?.url || null);

    return {
      messageId: result.id,
      attachmentUrl,
    };
  } catch (error) {
    console.error('Discord 送信失敗:', error);
    return {};
  }
}

// -------------------------------------------
// 2. Todoist にタスクを自動登録する関数
// -------------------------------------------
async function addTodoistTasks(todos: string[]) {
  const token = process.env.TODOIST_API_TOKEN;
  if (!token || todos.length === 0) return false;

  let successCount = 0;
  for (const task of todos) {
    try {
      const res = await fetch('https://api.todoist.com/rest/v2/tasks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ content: task })
      });
      if (res.ok) successCount++;
    } catch (err) {
      console.error('Todoist 追加エラー:', err);
    }
  }
  return successCount > 0;
}

// -------------------------------------------
// 3. AI 解析結果を Discord に Embed（カード）として投稿する関数
// -------------------------------------------
export async function sendAiAnalysisToDiscord(analysis: AnalysisResult) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return;

  const fields = [{ name: '🏷️ 分類 / タグ', value: analysis.category || '未分類', inline: true }];

  // ① スケジュール（Googleカレンダー連携）
  if (analysis.schedule) {
    const calUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(analysis.schedule.title)}&dates=${analysis.schedule.date}/${analysis.schedule.date}`;
    fields.push({ name: '📅 予定抽出', value: `**${analysis.schedule.title}**\n[👉 カレンダーに登録](${calUrl})`, inline: true });
  }

  // ② ToDo抽出 ＆ Todoist自動登録
  if (analysis.todos && analysis.todos.length > 0) {
    const isTodoistAdded = await addTodoistTasks(analysis.todos);
    fields.push({
      name: `📋 ToDo / 確認事項 ${isTodoistAdded ? '✅ Todoist自動登録済' : ''}`,
      value: analysis.todos.map((t) => `・[ ] ${t}`).join('\n'),
      inline: false,
    });
  }

  // ③ メールドラフト ＆ メーラー起動
  if (analysis.email_draft && analysis.email_draft.body) {
    const mailtoUrl = `mailto:?subject=${encodeURIComponent(analysis.email_draft.subject)}&body=${encodeURIComponent(analysis.email_draft.body)}`;
    const previewBody = analysis.email_draft.body.length > 200 
      ? analysis.email_draft.body.slice(0, 200) + '...' 
      : analysis.email_draft.body;

    fields.push({
      name: `✉️ メールドラフト: ${analysis.email_draft.subject}`,
      value: `${previewBody}\n[👉 メールアプリを起動する](${mailtoUrl})`,
      inline: false,
    });
  }

  // ④ 要約 / OCR文字起こし（Discord検索対策として重要）
  if (analysis.summary) {
    fields.push({ name: '📝 要約 / 文字起こし', value: analysis.summary.length > 400 ? analysis.summary.slice(0, 400) + '...' : analysis.summary, inline: false });
  }

  // ⑤ モード別の特化情報（経費 / 現場）
  if (analysis.mode === 'expense' && analysis.expense) {
    fields.push({ name: '💰 経費情報', value: `${analysis.expense.store} / ¥${analysis.expense.amount.toLocaleString()} (税 ¥${analysis.expense.tax.toLocaleString()})`, inline: false });
  }
  if (analysis.mode === 'construction' && analysis.construction) {
    if (analysis.construction.equipment.length > 0) fields.push({ name: '🔧 機材', value: analysis.construction.equipment.join(', '), inline: true });
    if (analysis.construction.safety_check) fields.push({ name: '⚠️ 安全確認', value: analysis.construction.safety_check, inline: true });
  }

  // Discord検索にヒットさせるためのハッシュタグ文字列
  const searchTags = `#LogMemo #${analysis.mode} #${(analysis.category || '未分類').replace(/\s+/g, '_')}`;

  // モードごとのEmbedカラー
  const colorMap = { expense: 0xf59e0b, construction: 0xef4444, schedule: 0x3b82f6, general: 0x10b981 };

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        // Embed の外（通常のメッセージ本文）に検索用タグを置くことで、Discordの検索に100%ヒットさせる
        content: `🔍 **検索用タグ**: ${searchTags}`,
        embeds: [{
          title: `🤖 AI 解析結果 [${analysis.mode.toUpperCase()}]`,
          color: colorMap[analysis.mode] || 0x10b981,
          fields,
          timestamp: new Date().toISOString(),
        }],
      }),
    });
  } catch (error) {
    console.error('Discord AI Embed 送信失敗:', error);
  }
}