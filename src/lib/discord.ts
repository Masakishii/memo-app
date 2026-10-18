export async function sendToDiscord({
  content,
  base64Image,
}: {
  content: string;
  base64Image?: string;
}): Promise<{ messageId?: string; attachmentUrl?: string }> {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  const threadId = process.env.DISCORD_THREAD_ID;

  if (!webhookUrl || !webhookUrl.startsWith('https://discord.com/api/webhooks/')) {
    console.warn('有効な DISCORD_WEBHOOK_URL が設定されていないため、Discord送信をスキップします。');
    return {};
  }

  try {
    const url = new URL(webhookUrl);
    url.searchParams.set('wait', 'true');
    if (threadId) {
      url.searchParams.set('thread_id', threadId);
    }

    const formData = new FormData();
    if (content) {
      formData.append('content', content);
    }

    if (base64Image) {
      const matches = base64Image.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      if (matches) {
        const mimeType = matches[1];
        const base64Data = matches[2];
        const buffer = Buffer.from(base64Data, 'base64');
        const blob = new Blob([buffer], { type: mimeType });
        formData.append('files[0]', blob, 'attachment.png');
      }
    }

    const response = await fetch(url.toString(), {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error(`Discord送信エラー (${response.status}):`, errText);
      return {};
    }

    const data = await response.json();
    return {
      messageId: data.id,
      attachmentUrl: data.attachments?.[0]?.url,
    };
  } catch (error) {
    console.error('Discord通信失敗（ネットワークまたはURLエラー）:', error);
    return {}; // Discord送信でエラーが出てもSupabase保存を止めない
  }
}