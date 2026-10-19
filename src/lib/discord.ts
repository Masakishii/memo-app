import { AnalysisResult } from './gemini';

interface DiscordSendParams {
  content?: string;
  base64Image?: string | null;
  csvData?: string | null;
}

// 1. 通常の Discord 送信（メモ本体）
export async function sendToDiscord({ content, base64Image, csvData }: DiscordSendParams) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return {};

  try {
    const formData = new FormData();
    if (content) formData.append('content', `📝 **新規メモ**\n${content}`);

    let fileIndex = 0;
    if (base64Image) {
      const match = base64Image.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      const mimeType = match ? match[1] : 'image/png';
      const base64Data = match ? match[2] : base64Image;
      const buffer = Buffer.from(base64Data, 'base64');
      formData.append(`files[${fileIndex}]`, new Blob([buffer], { type: mimeType }), 'memo-image.png');
      fileIndex++;
    }

    if (csvData) {
      const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
      formData.append(`files[${fileIndex}]`, new Blob([bom, csvData], { type: 'text/csv;charset=utf-8' }), 'table-data.csv');
    }

    const res = await fetch(`${webhookUrl}?wait=true`, { method: 'POST', body: formData });
    if (!res.ok) throw new Error(`Discord API error: ${res.statusText}`);
    const result = await res.json();
    
    const imageAttachment = result.attachments?.find((a: any) => a.filename === 'memo-image.png');
    return { messageId: result.id, attachmentUrl: imageAttachment ? imageAttachment.url : (result.attachments?.[0]?.url || null) };
  } catch (error) {
    console.error('Discord 送信失敗:', error);
    return {};
  }
}

// 2. Todoist 自動登録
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

// 3. AI 解析結果投稿（タグ表示 ＆ 検索用ハッシュタグ強化）
export async function sendAiAnalysisToDiscord(analysis: AnalysisResult) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return;

  const fields = [
    { name: '🏷️ 分類', value: analysis.category || '未分類', inline: true },
  ];

  // AIが生成したタグ一覧をカード内に表示
  if (analysis.tags && analysis.tags.length > 0) {
    fields.push({
      name: '🔖 関連タグ',
      value: analysis.tags.map((t) => `\`#${t}\``).join(' '),
      inline: true,
    });
  }

  // ① スケジュール連携
  if (analysis.schedule) {
    const calUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(analysis.schedule.title)}&dates=${analysis.schedule.date}/${analysis.schedule.date}`;
    fields.push({ name: '📅 予定抽出', value: `**${analysis.schedule.title}**\n[👉 カレンダーに登録](${calUrl})`, inline: false });
  }

  // ② メモの趣旨
  if (analysis.purpose) {
    fields.push({ name: '🎯 メモの趣旨', value: analysis.purpose, inline: false });
  }

  // ③ ToDo抽出 ＆ Todoist自動登録
  if (analysis.todos && analysis.todos.length > 0) {
    const isTodoistAdded = await addTodoistTasks(analysis.todos);
    fields.push({
      name: `📋 ToDo / 確認事項 ${isTodoistAdded ? '✅ Todoist自動登録済' : ''}`,
      value: analysis.todos.map((t) => `・[ ] ${t}`).join('\n'),
      inline: false,
    });
  }

  // ④ 要約 / OCR文字起こし
  if (analysis.summary) {
    fields.push({ name: '📝 要約 / 文字起こし', value: analysis.summary.length > 400 ? analysis.summary.slice(0, 400) + '...' : analysis.summary, inline: false });
  }

  // ⑤ モード別特化情報
  if (analysis.mode === 'expense' && analysis.expense) {
    fields.push({ name: '💰 経費情報', value: `${analysis.expense.store} / ¥${analysis.expense.amount.toLocaleString()} (税 ¥${analysis.expense.tax.toLocaleString()})`, inline: false });
  }
  if (analysis.mode === 'construction' && analysis.construction) {
    if (analysis.construction.equipment.length > 0) fields.push({ name: '🔧 機材', value: analysis.construction.equipment.join(', '), inline: true });
    if (analysis.construction.safety_check) fields.push({ name: '⚠️ 安全確認', value: analysis.construction.safety_check, inline: true });
  }

  // Discord検索用ハッシュタグ文字列（AIが抽出した全タグをハッシュタグ化して本文に配置）
  const generatedTagStrings = (analysis.tags || [])
    .map((t) => `#${t.replace(/[\s#]+/g, '_')}`)
    .join(' ');
  const searchTags = `#LogMemo #${analysis.mode} #${(analysis.category || '未分類').replace(/[\s#]+/g, '_')} ${generatedTagStrings}`.trim();

  const colorMap = { expense: 0xf59e0b, construction: 0xef4444, schedule: 0x3b82f6, general: 0x10b981 };

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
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