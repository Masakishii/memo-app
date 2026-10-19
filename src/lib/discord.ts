import { AnalysisResult } from './gemini';

interface DiscordSendParams {
  content?: string;
  base64Image?: string | null;
}

export async function sendToDiscord({ content, base64Image }: DiscordSendParams) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return {};

  try {
    const formData = new FormData();
    if (content) {
      formData.append('content', `📝 **新規メモ**\n${content}`);
    }

    if (base64Image) {
      const match = base64Image.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      const mimeType = match ? match[1] : 'image/png';
      const base64Data = match ? match[2] : base64Image;

      const buffer = Buffer.from(base64Data, 'base64');
      const blob = new Blob([buffer], { type: mimeType });
      formData.append('files[0]', blob, 'memo-image.png');
    }

    const res = await fetch(`${webhookUrl}?wait=true`, {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) throw new Error(`Discord API error: ${res.statusText}`);

    const result = await res.json();
    const attachmentUrl = result.attachments?.[0]?.url || null;

    return {
      messageId: result.id,
      attachmentUrl,
    };
  } catch (error) {
    console.error('Discord 送信失敗:', error);
    return {};
  }
}

// Gemini 解析結果を Embed 形式で Discord に追記投稿する
export async function sendAiAnalysisToDiscord(analysis: AnalysisResult) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return;

  const fields = [
    { name: '🏷️ 分類', value: analysis.category || '一般', inline: true },
  ];

  if (analysis.schedule) {
    fields.push({ name: '📅 予定 / 期限', value: analysis.schedule, inline: true });
  }

  if (analysis.todos && analysis.todos.length > 0) {
    fields.push({
      name: '📋 ToDo / 確認事項',
      value: analysis.todos.map((t) => `・[ ] ${t}`).join('\n'),
      inline: false,
    });
  }

  if (analysis.ocr_text) {
    fields.push({
      name: '📝 文字起こし (OCR)',
      value: analysis.ocr_text.length > 1000 ? analysis.ocr_text.slice(0, 1000) + '...' : analysis.ocr_text,
      inline: false,
    });
  }

  if (analysis.table_summary) {
    fields.push({
      name: '📊 表 / 数値集計',
      value: analysis.table_summary,
      inline: false,
    });
  }

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        embeds: [
          {
            title: '🤖 LogMemo AI 解析完了',
            color: 0x10b981, // エメラルドグリーン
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