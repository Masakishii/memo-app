import { AnalysisResult } from './gemini';

interface DiscordSendParams {
  content?: string;
  base64Image?: string | null;
  csvData?: string | null;
  customWebhookUrl?: string;
}

function base64ToUint8Array(base64Data: string): Uint8Array {
  const binaryStr = atob(base64Data);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}

// 1. 通常の Discord 送信（動的タイトル・アイコン・時刻付き）
export async function sendToDiscord({
  content,
  base64Image,
  csvData,
  customWebhookUrl,
}: DiscordSendParams) {
  const webhookUrl = (customWebhookUrl || process.env.DISCORD_WEBHOOK_URL || '').trim();
  if (!webhookUrl) return {};

  try {
    const formData = new FormData();

    const timeStr = new Date().toLocaleTimeString('ja-JP', {
      timeZone: 'Asia/Tokyo',
      hour: '2-digit',
      minute: '2-digit',
    });

    let icon = '📝';
    if (base64Image && csvData) icon = '📷📊';
    else if (base64Image) icon = '📷';
    else if (csvData) icon = '📊';

    let title = '';
    if (content && content.trim()) {
      const firstLine = content.trim().split('\n')[0].replace(/[#*`]/g, '').trim();
      title = firstLine.length > 30 ? `${firstLine.slice(0, 30)}...` : firstLine;
    } else {
      if (base64Image) title = '写真・画像メモ';
      else if (csvData) title = '表・データメモ';
      else title = '新規メモ';
    }

    const header = `${icon} **【${title}】** \`(${timeStr})\``;
    const bodyText = content ? `${header}\n${content}` : header;

    formData.append('content', bodyText);

    let fileIndex = 0;
    if (base64Image && base64Image.startsWith('data:')) {
      const match = base64Image.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      const mimeType = match ? match[1] : 'image/png';
      const base64Data = match ? match[2] : base64Image;
      const bytes = base64ToUint8Array(base64Data);
      formData.append(
        `files[${fileIndex}]`,
        new Blob([bytes.buffer as ArrayBuffer], { type: mimeType }),
        'memo-image.png'
      );
      fileIndex++;
    }

    if (csvData) {
      const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
      formData.append(
        `files[${fileIndex}]`,
        new Blob([bom.buffer as ArrayBuffer, csvData], { type: 'text/csv;charset=utf-8' }),
        'table-data.csv'
      );
    }

    const res = await fetch(`${webhookUrl}?wait=true`, { method: 'POST', body: formData });
    if (!res.ok) throw new Error(`Discord API error: ${res.statusText}`);
    const result = await res.json();

    const imageAttachment = result.attachments?.find(
      (a: { filename?: string }) => a.filename === 'memo-image.png'
    );
    return {
      messageId: result.id,
      attachmentUrl: imageAttachment ? imageAttachment.url : result.attachments?.[0]?.url || null,
    };
  } catch (error) {
    console.error('Discord 送信失敗:', error);
    return {};
  }
}

async function addTodoistTasks(todos: string[], customTodoistToken?: string) {
  const token = (customTodoistToken || process.env.TODOIST_API_TOKEN || '').trim();
  if (!token) {
    console.warn('TODOIST_API_TOKEN が未設定のため Todoist 自動登録をスキップします');
    return false;
  }

  let successCount = 0;
  for (const task of todos) {
    try {
      const res = await fetch('https://api.todoist.com/api/v1/tasks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content: task }),
      });

      if (!res.ok) {
        const errorDetail = await res.text();
        console.error(`❌ Todoist API エラー [HTTP ${res.status}]:`, errorDetail);
      } else {
        successCount++;
      }
    } catch (err) {
      console.error('❌ Todoist 通信例外エラー:', err);
    }
  }

  return successCount > 0;
}

export async function sendAiAnalysisToDiscord(
  analysis: AnalysisResult,
  options?: { customWebhookUrl?: string; customTodoistToken?: string }
) {
  const webhookUrl = (options?.customWebhookUrl || process.env.DISCORD_WEBHOOK_URL || '').trim();
  const fields = [{ name: '🏷️ 分類', value: analysis.category || '未分類', inline: true }];

  if (analysis.tags && analysis.tags.length > 0) {
    fields.push({
      name: '🔖 関連タグ',
      value: analysis.tags.map((t) => `\`#${t}\``).join(' '),
      inline: true,
    });
  }

  if (analysis.schedule && analysis.schedule.start && analysis.schedule.end) {
    const calUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
      analysis.schedule.title
    )}&dates=${analysis.schedule.start}/${analysis.schedule.end}`;
    fields.push({
      name: '📅 予定抽出',
      value: `**${analysis.schedule.title}**\n[👉 カレンダーに登録](${calUrl})`,
      inline: false,
    });
  }

  if (analysis.purpose) {
    fields.push({ name: '🎯 メモの趣旨', value: analysis.purpose, inline: false });
  }

  if (analysis.todos && analysis.todos.length > 0) {
    const isTodoistAdded = await addTodoistTasks(analysis.todos, options?.customTodoistToken);
    fields.push({
      name: `📋 ToDo / 確認事項 ${isTodoistAdded ? '✅ Todoist自動登録済' : '⚠️ Todoist未登録'}`,
      value: analysis.todos.map((t) => `・[ ] ${t}`).join('\n'),
      inline: false,
    });
  }

  if (!webhookUrl) return;

  if (analysis.summary) {
    fields.push({
      name: '📝 要約 / 文字起こし',
      value: analysis.summary.length > 400 ? `${analysis.summary.slice(0, 400)}...` : analysis.summary,
      inline: false,
    });
  }

  if (analysis.mode === 'expense' && analysis.expense) {
    fields.push({
      name: '💰 経費情報',
      value: `${analysis.expense.store} / ¥${Number(analysis.expense.amount || 0).toLocaleString()} (税 ¥${Number(
        analysis.expense.tax || 0
      ).toLocaleString()})`,
      inline: false,
    });
  }
  if (analysis.mode === 'construction' && analysis.construction) {
    if (analysis.construction.equipment?.length > 0) {
      fields.push({ name: '🔧 機材', value: analysis.construction.equipment.join(', '), inline: true });
    }
    if (analysis.construction.safety_check) {
      fields.push({ name: '⚠️ 安全確認', value: analysis.construction.safety_check, inline: true });
    }
  }

  const searchTags = `#LogMemo #${analysis.mode} #${(analysis.category || '未分類').replace(/[\s#]+/g, '_')} ${(
    analysis.tags || []
  )
    .map((t) => `#${t.replace(/[\s#]+/g, '_')}`)
    .join(' ')}`.trim();
  const colorMap: Record<string, number> = {
    expense: 0xf59e0b,
    construction: 0xef4444,
    schedule: 0x3b82f6,
    general: 0x10b981,
  };

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: `🔍 **検索用タグ**: ${searchTags}`,
        embeds: [
          {
            title: `🤖 AI 解析結果 [${analysis.mode.toUpperCase()}]`,
            color: colorMap[analysis.mode] || 0x10b981,
            fields,
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });
  } catch (error) {
    console.error('Discord AI Embed 送信失敗:', error);
  }
}