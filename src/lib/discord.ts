import { AnalysisResult } from './gemini';

// (上部の sendToDiscord 関数は変更なしのため省略せずそのまま記載します)
interface DiscordSendParams {
  content?: string;
  base64Image?: string | null;
  csvData?: string | null;
}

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

// ---------------------------------------------
// モード別 AI 解析結果を Discord に投稿
// ---------------------------------------------
export async function sendAiAnalysisToDiscord(analysis: AnalysisResult) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return;

  const fields = [{ name: '🏷️ 分類', value: analysis.category || '未分類', inline: true }];

  // ① 経費モード
  if (analysis.mode === 'expense' && analysis.expense) {
    fields.push({ name: '🏢 支払先', value: analysis.expense.store, inline: true });
    fields.push({ name: '💰 金額', value: `¥${analysis.expense.amount.toLocaleString()} (税 ¥${analysis.expense.tax.toLocaleString()})`, inline: true });
    fields.push({ name: '📅 決済日', value: analysis.expense.date, inline: true });
  }

  // ② 現場監督モード
  if (analysis.mode === 'construction' && analysis.construction) {
    if (analysis.construction.equipment.length > 0) {
      fields.push({ name: '🔧 機材・資材', value: analysis.construction.equipment.join(', '), inline: false });
    }
    if (analysis.construction.safety_check) {
      fields.push({ name: '⚠️ 安全確認事項', value: analysis.construction.safety_check, inline: false });
    }
    if (analysis.construction.next_step) {
      fields.push({ name: '⏭️ 次の工程', value: analysis.construction.next_step, inline: false });
    }
  }

  // ③ スケジュールモード ＆ Googleカレンダー連携
  if (analysis.schedule) {
    // YYYYMMDD形式からGoogleカレンダーの一日予定URLを生成
    const calUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(analysis.schedule.title)}&dates=${analysis.schedule.date}/${analysis.schedule.date}`;
    fields.push({ 
      name: '📅 予定抽出', 
      value: `**${analysis.schedule.title}**\n[👉 Googleカレンダーに登録する](${calUrl})`, 
      inline: false 
    });
  }

  // 共通項目 (ToDo と 要約/文字起こし)
  if (analysis.todos && analysis.todos.length > 0) {
    fields.push({ name: '📋 ToDo', value: analysis.todos.map((t) => `・[ ] ${t}`).join('\n'), inline: false });
  }
  if (analysis.summary) {
    fields.push({ name: '📝 要約 / 文字起こし', value: analysis.summary.length > 500 ? analysis.summary.slice(0, 500) + '...' : analysis.summary, inline: false });
  }

  // モードによってカードの色を変える
  const colorMap = {
    expense: 0xf59e0b, // オレンジ
    construction: 0xef4444, // 赤
    schedule: 0x3b82f6, // 青
    general: 0x10b981, // 緑
  };

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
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