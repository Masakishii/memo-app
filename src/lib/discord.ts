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

  if (!token) {
    console.error('❌ Todoist エラー: TODOIST_API_TOKEN が環境変数から読み取れません。');
    return false;
  }

  let successCount = 0;
  for (const task of todos) {
    try {
      console.log(`🚀 Todoist 登録試行中: "${task}"`);
      // URLを /rest/v2/tasks から /api/v1/tasks に更新
      const res = await fetch('https://api.todoist.com/api/v1/tasks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token.trim()}`,
        },
        body: JSON.stringify({ content: task }),
      });

      if (!res.ok) {
        const errorDetail = await res.text();
        console.error(`❌ Todoist API エラー [HTTP ${res.status}]:`, errorDetail);
      } else {
        successCount++;
        console.log(`✅ Todoist タスク追加成功: "${task}"`);
      }
    } catch (err) {
      console.error('❌ Todoist 通信例外エラー:', err);
    }
  }

  return successCount > 0;
}

// 3. AI 解析結果投稿
export async function sendAiAnalysisToDiscord(analysis: AnalysisResult) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return;

  // デバッグログ: AIが解析した内容を出力
  console.log('🤖 AI解析結果受取:', JSON.stringify({
    mode: analysis.mode,
    category: analysis.category,
    todos: analysis.todos,
  }));

  const fields = [
    { name: '🏷️ 分類', value: analysis.category || '未分類', inline: true },
  ];

  if (analysis.tags && analysis.tags.length > 0) {
    fields.push({
      name: '🔖 関連タグ',
      value: analysis.tags.map((t) => `\`#${t}\``).join(' '),
      inline: true,
    });
  }

  if (analysis.schedule) {
    const calUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(analysis.schedule.title)}&dates=${analysis.schedule.date}/${analysis.schedule.date}`;
    fields.push({ name: '📅 予定抽出', value: `**${analysis.schedule.title}**\n[👉 カレンダーに登録](${calUrl})`, inline: false });
  }

  if (analysis.purpose) {
    fields.push({ name: '🎯 メモの趣旨', value: analysis.purpose, inline: false });
  }

  // ToDo 判定ログ
  if (analysis.todos && analysis.todos.length > 0) {
    console.log(`📋 ToDo 検出 (${analysis.todos.length}件):`, analysis.todos);
    const isTodoistAdded = await addTodoistTasks(analysis.todos);
    fields.push({
      name: `📋 ToDo / 確認事項 ${isTodoistAdded ? '✅ Todoist自動登録済' : '⚠️ Todoist未登録'}`,
      value: analysis.todos.map((t) => `・[ ] ${t}`).join('\n'),
      inline: false,
    });
  } else {
    console.log('ℹ️ AI はこのメモから ToDo（タスク）を検出しませんでした (0件)');
  }

  if (analysis.summary) {
    fields.push({ name: '📝 要約 / 文字起こし', value: analysis.summary.length > 400 ? analysis.summary.slice(0, 400) + '...' : analysis.summary, inline: false });
  }

  if (analysis.mode === 'expense' && analysis.expense) {
    fields.push({ name: '💰 経費情報', value: `${analysis.expense.store} / ¥${analysis.expense.amount.toLocaleString()} (税 ¥${analysis.expense.tax.toLocaleString()})`, inline: false });
  }
  if (analysis.mode === 'construction' && analysis.construction) {
    if (analysis.construction.equipment.length > 0) fields.push({ name: '🔧 機材', value: analysis.construction.equipment.join(', '), inline: true });
    if (analysis.construction.safety_check) fields.push({ name: '⚠️ 安全確認', value: analysis.construction.safety_check, inline: true });
  }

  const searchTags = `#LogMemo #${analysis.mode} #${(analysis.category || '未分類').replace(/[\s#]+/g, '_')} ${(analysis.tags || []).map((t) => `#${t.replace(/[\s#]+/g, '_')}`).join(' ')}`.trim();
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