export async function sendToDiscord({
  content,
  base64Image,
}: {
  content: string;
  base64Image?: string;
}): Promise<{ messageId?: string; attachmentUrl?: string }> {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  const threadId = process.env.DISCORD_THREAD_ID;

  // 1. Webhook URLの確認
  if (!webhookUrl || !webhookUrl.startsWith('https://discord.com/api/webhooks/')) {
    console.error('❌ [Discord] DISCORD_WEBHOOK_URL が正しく設定されていません。.env.local を確認してください。');
    return {};
  }

  try {
    const url = new URL(webhookUrl);
    url.searchParams.set('wait', 'true');
    if (threadId) {
      url.searchParams.set('thread_id', threadId);
    }

    const formData = new FormData();

    // 2. 本文が空（画像のみ）の場合のフォールバック
    const messageContent = content.trim() || (base64Image ? '（画像添付）' : '（メモ）');

    // 3. Discord API v10 準拠の payload_json 構築
    const payload: {
      content: string;
      attachments?: { id: number; filename: string }[];
    } = {
      content: messageContent,
    };

    // 4. 画像データの安全な抽出と添付
    if (base64Image && base64Image.includes(',')) {
      const [header, base64Data] = base64Image.split(',');
      const mimeMatch = header.match(/data:([^;]+)/);
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/png';
      const ext = mimeType.split('/')[1]?.replace('+xml', '') || 'png';
      const filename = `memo_${Date.now()}.${ext}`;

      const buffer = Buffer.from(base64Data, 'base64');
      const blob = new Blob([buffer], { type: mimeType });

      // Discordの添付ファイル定義
      payload.attachments = [{ id: 0, filename }];
      formData.append('files[0]', blob, filename);
    }

    formData.append('payload_json', JSON.stringify(payload));

    // 5. Discord Webhook へ送信
    const response = await fetch(url.toString(), {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error(`❌ [Discord] 送信失敗 (HTTP ${response.status}):`, errText);
      return {};
    }

    const data = await response.json();
    console.log('✅ [Discord] 送信成功! Message ID:', data.id);

    return {
      messageId: data.id,
      attachmentUrl: data.attachments?.[0]?.url,
    };
  } catch (error) {
    console.error('❌ [Discord] 通信エラー:', error);
    return {};
  }
}