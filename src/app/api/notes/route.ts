import { NextRequest, NextResponse } from 'next/server';
import { analyzeMemo } from '@/lib/gemini';
import { sendToDiscord, sendAiAnalysisToDiscord } from '@/lib/discord';

function getRequestConfig(request: NextRequest) {
  const url = new URL(request.url);
  const apiUrl = (
    request.headers.get('X-Sync-Url') ||
    process.env.GENBA_SYNC_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');

  const siteKey = (
    request.headers.get('X-Site-Key') ||
    url.searchParams.get('site_key') ||
    process.env.GENBA_SITE_KEY ||
    'private_main_2026'
  ).trim();

  const siteName = decodeURIComponent(
    request.headers.get('X-Site-Name') || process.env.GENBA_SITE_NAME || 'プライベート・個人メモ'
  ).trim();

  const discordWebhookUrl = (request.headers.get('X-Discord-Webhook') || '').trim();
  const todoistToken = (request.headers.get('X-Todoist-Token') || '').trim();
  const geminiApiKey = (request.headers.get('X-Gemini-Key') || '').trim();

  return { apiUrl, siteKey, siteName, discordWebhookUrl, todoistToken, geminiApiKey };
}

async function ensureSiteRegistered(apiUrl: string, siteKey: string, siteName: string) {
  if (!apiUrl) return;
  try {
    await fetch(`${apiUrl}/api/sites/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        site_key: siteKey,
        site_name: siteName,
        contractor: 'LogMemo',
      }),
    });
  } catch {
    // ignore
  }
}

export async function GET(request: NextRequest) {
  const { apiUrl, siteKey, siteName } = getRequestConfig(request);

  if (!apiUrl) {
    return NextResponse.json([]);
  }

  try {
    let res = await fetch(`${apiUrl}/api/notes`, {
      method: 'GET',
      headers: { 'X-Site-Key': siteKey },
      cache: 'no-store',
    });

    if (res.status === 403) {
      await ensureSiteRegistered(apiUrl, siteKey, siteName);
      res = await fetch(`${apiUrl}/api/notes`, {
        method: 'GET',
        headers: { 'X-Site-Key': siteKey },
        cache: 'no-store',
      });
    }

    const data = await res.json();
    if (!res.ok) {
      return NextResponse.json(
        { error: data?.error || 'メモ履歴の取得に失敗しました' },
        { status: res.status }
      );
    }

    const notes = Array.isArray(data) ? data : Array.isArray(data?.notes) ? data.notes : [];
    return NextResponse.json(notes);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'サーバー通信エラー';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { apiUrl, siteKey, siteName, discordWebhookUrl, todoistToken, geminiApiKey } =
    getRequestConfig(request);

  try {
    const body = await request.json();
    const contentText = String(body.content ?? '');
    const rawImage = String(body.image ?? body.image_url ?? '');
    const csvDataText = String(body.csvData ?? body.csv_data ?? '');

    let savedNote: Record<string, unknown> = {
      id: `local_${Date.now()}`,
      content: contentText || '（画像/表のみ）',
      image_url: rawImage || null,
      csv_data: csvDataText || null,
      created_at: new Date().toISOString(),
    };

    // ① Cloudflare 同期サーバーURLが入力されている場合のみ D1 / R2 へ保存
    if (apiUrl) {
      const payload = JSON.stringify({
        content: contentText,
        image: rawImage,
        csvData: csvDataText,
      });

      let res = await fetch(`${apiUrl}/api/notes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Site-Key': siteKey,
        },
        body: payload,
      });

      if (res.status === 403) {
        await ensureSiteRegistered(apiUrl, siteKey, siteName);
        res = await fetch(`${apiUrl}/api/notes`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Site-Key': siteKey,
          },
          body: payload,
        });
      }

      const data = await res.json();
      if (!res.ok || data?.ok === false) {
        return NextResponse.json(
          { error: data?.error || 'メモの保存に失敗しました' },
          { status: res.status || 500 }
        );
      }
      savedNote = data;
    }

    // ② Discord Webhook へ画像・CSV付きで送信（ブラウザ入力URL優先）
    let discordSent = false;
    let discordError = '';
    if (discordWebhookUrl || process.env.DISCORD_WEBHOOK_URL) {
      const dRes = await sendToDiscord({
        content: contentText,
        base64Image: rawImage.startsWith('data:') ? rawImage : null,
        csvData: csvDataText || null,
        customWebhookUrl: discordWebhookUrl,
      });
      if (dRes && dRes.messageId) {
        discordSent = true;
      } else {
        discordError = 'Discord送信に失敗しました（Webhook URLを確認してください）';
      }
    }

    // ③ Gemini AI 解析 ＆ Todoist 自動登録 ＆ カレンダーリンク通知（ブラウザ入力キー優先）
    let aiAnalyzed = false;
    let aiError = '';
    if (geminiApiKey || process.env.GEMINI_API_KEY) {
      const aiContent = csvDataText
        ? `${contentText}\n\n【以下のCSV表データを読み取って集計・要約してください】\n${csvDataText}`
        : contentText;

      const analysis = await analyzeMemo(
        aiContent,
        rawImage.startsWith('data:') ? rawImage : null,
        geminiApiKey
      );
      if (analysis) {
        aiAnalyzed = true;
        await sendAiAnalysisToDiscord(analysis, {
          customWebhookUrl: discordWebhookUrl,
          customTodoistToken: todoistToken,
        });
      } else {
        aiError = 'Gemini AI解析に失敗しました（APIキーまたはモデル制限を確認してください）';
      }
    }

    return NextResponse.json({
      ...savedNote,
      cloudSynced: !!apiUrl,
      discordSent,
      discordError,
      aiAnalyzed,
      aiError,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'メモ保存中にエラーが発生しました';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const { apiUrl, siteKey } = getRequestConfig(request);
  const { searchParams } = new URL(request.url);
  const id = (searchParams.get('id') || '').trim();

  if (!id) {
    return NextResponse.json({ error: '削除対象のIDが指定されていません' }, { status: 400 });
  }

  if (!apiUrl) {
    return NextResponse.json({ ok: true, deleted: id });
  }

  try {
    const res = await fetch(`${apiUrl}/api/notes?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'X-Site-Key': siteKey },
    });

    const data = await res.json();
    if (!res.ok || data?.ok === false) {
      return NextResponse.json(
        { error: data?.error || 'メモの削除に失敗しました' },
        { status: res.status || 500 }
      );
    }

    return NextResponse.json(data);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'メモ削除中にエラーが発生しました';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}