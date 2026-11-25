import { NextRequest, NextResponse } from 'next/server';
import { analyzeMemo } from '@/lib/gemini';
import { sendToDiscord, sendAiAnalysisToDiscord } from '@/lib/discord';

const DEFAULT_SYNC_URL = 'https://genba-sync.thanksadd.workers.dev';

function getSyncConfig(request: NextRequest) {
  const apiUrl = (process.env.GENBA_SYNC_URL || DEFAULT_SYNC_URL).replace(/\/+$/, '');
  const url = new URL(request.url);
  const siteKey = (
    request.headers.get('X-Site-Key') ||
    url.searchParams.get('site_key') ||
    process.env.GENBA_SITE_KEY ||
    'site_demo_2026'
  ).trim();
  const siteName = (process.env.GENBA_SITE_NAME || 'LogMemo 現場メモ').trim();
  return { apiUrl, siteKey, siteName };
}

// 現場キーが共通サーバー側に未登録だった場合の自動登録ヘルパー
async function ensureSiteRegistered(apiUrl: string, siteKey: string, siteName: string) {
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
    // ネットワークエラー時は呼び出し元でハンドリング
  }
}

// 1. メモ履歴一覧の取得（GET /api/notes -> Cloudflare D1）
export async function GET(request: NextRequest) {
  const { apiUrl, siteKey, siteName } = getSyncConfig(request);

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

// 2. 新規メモ・CSV表・描画画像の保存（POST /api/notes -> Cloudflare D1/R2 + Discord + Gemini）
export async function POST(request: NextRequest) {
  const { apiUrl, siteKey, siteName } = getSyncConfig(request);

  try {
    const body = await request.json();
    const contentText = String(body.content ?? '');
    const rawImage = String(body.image ?? body.image_url ?? '');
    const csvDataText = String(body.csvData ?? body.csv_data ?? '');

    const payload = JSON.stringify({
      content: contentText,
      image: rawImage,
      csvData: csvDataText,
    });

    // ① Cloudflare D1 / R2 へ保存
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

    // ② Discord Webhook へ画像・CSV付きで送信
    await sendToDiscord({
      content: contentText,
      base64Image: rawImage.startsWith('data:') ? rawImage : null,
      csvData: csvDataText || null,
    });

    // ③ Gemini AI 解析 ＆ Todoist 自動登録 ＆ カレンダーリンク通知
    const aiContent = csvDataText
      ? `${contentText}\n\n【以下のCSV表データを読み取って集計・要約してください】\n${csvDataText}`
      : contentText;

    const analysis = await analyzeMemo(
      aiContent,
      rawImage.startsWith('data:') ? rawImage : null
    );
    if (analysis) {
      await sendAiAnalysisToDiscord(analysis);
    }

    return NextResponse.json({
      ...data,
      aiAnalyzed: !!analysis,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'メモ保存中にエラーが発生しました';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// 3. メモの削除（DELETE /api/notes?id=xxx -> Cloudflare D1）
export async function DELETE(request: NextRequest) {
  const { apiUrl, siteKey } = getSyncConfig(request);
  const { searchParams } = new URL(request.url);
  const id = (searchParams.get('id') || '').trim();

  if (!id) {
    return NextResponse.json({ error: '削除対象のIDが指定されていません' }, { status: 400 });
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