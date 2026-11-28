import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { sendToDiscord } from '@/lib/discord';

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

  return { apiUrl, siteKey, siteName, discordWebhookUrl };
}

async function safeJson(res: Response) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { error: text };
  }
}

async function fetchGenbaSync(path: string, apiUrl: string, init?: RequestInit): Promise<Response | null> {
  try {
    const { env } = getCloudflareContext();
    const binding = (env as { GENBA_SYNC?: { fetch: typeof fetch } })?.GENBA_SYNC;
    if (binding) {
      return await binding.fetch(`https://genba-sync.internal${path}`, init);
    }
  } catch {
    // ignore
  }

  if (!apiUrl) return null;
  return await fetch(`${apiUrl}${path}`, init);
}

async function ensureSiteRegistered(apiUrl: string, siteKey: string, siteName: string) {
  try {
    await fetchGenbaSync('/api/sites/register', apiUrl, {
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

function normalizeNoteImages(note: Record<string, unknown>): Record<string, unknown> {
  const raw = note.image_url;
  let imageUrls: string[] = [];

  if (Array.isArray(raw)) {
    imageUrls = raw.filter((x): x is string => typeof x === 'string' && x.length > 0);
  } else if (typeof raw === 'string' && raw.trim().length > 0) {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          imageUrls = parsed.filter((x): x is string => typeof x === 'string' && x.length > 0);
        }
      } catch {
        imageUrls = [trimmed];
      }
    } else {
      imageUrls = [trimmed];
    }
  }

  return {
    ...note,
    image_url: imageUrls[0] || null,
    image_urls: imageUrls,
  };
}

export async function GET(request: NextRequest) {
  const { apiUrl, siteKey, siteName } = getRequestConfig(request);

  try {
    let res = await fetchGenbaSync('/api/notes', apiUrl, {
      method: 'GET',
      headers: { 'X-Site-Key': siteKey },
      cache: 'no-store',
    });

    if (!res) return NextResponse.json([]);

    if (res.status === 403) {
      await ensureSiteRegistered(apiUrl, siteKey, siteName);
      res = await fetchGenbaSync('/api/notes', apiUrl, {
        method: 'GET',
        headers: { 'X-Site-Key': siteKey },
        cache: 'no-store',
      });
    }

    if (!res || !res.ok) return NextResponse.json([]);

    const data = await safeJson(res);
    const rawNotes = Array.isArray(data) ? data : Array.isArray(data?.notes) ? data.notes : [];
    const normalized = rawNotes.map((n: Record<string, unknown>) => normalizeNoteImages(n));
    return NextResponse.json(normalized);
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(request: NextRequest) {
  const totalStart = Date.now();
  const { apiUrl, siteKey, siteName, discordWebhookUrl } = getRequestConfig(request);

  try {
    const body = await request.json();
    const contentText = String(body.content ?? '');
    const csvDataText = String(body.csvData ?? body.csv_data ?? '');
    const highResImages: string[] = Array.isArray(body.images)
      ? body.images.filter((x: unknown) => typeof x === 'string' && x.length > 0)
      : body.image
        ? [String(body.image)]
        : [];
    const liteImages: string[] = Array.isArray(body.liteImages)
      ? body.liteImages.filter((x: unknown) => typeof x === 'string' && x.length > 0)
      : body.litePreview
        ? [String(body.litePreview)]
        : highResImages;

    // 複数枚ある場合はJSON配列文字列で保存し、1枚の場合はそのまま保存
    const storedImageField =
      liteImages.length > 1 ? JSON.stringify(liteImages) : liteImages[0] || '';

    let savedNote: Record<string, unknown> = normalizeNoteImages({
      id: `local_${Date.now()}`,
      content: contentText || (highResImages.length > 0 ? `（写真 ${highResImages.length}枚）` : '（表データ）'),
      image_url: storedImageField || null,
      csv_data: csvDataText || null,
      created_at: new Date().toISOString(),
    });

    // ① D1クラウド同期
    let cloudSynced = false;
    let syncError = '';
    const syncStart = Date.now();
    try {
      const payload = JSON.stringify({
        content: contentText,
        image: storedImageField,
        csvData: csvDataText,
      });

      let res = await fetchGenbaSync('/api/notes', apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Site-Key': siteKey,
        },
        body: payload,
      });

      if (res && res.status === 403) {
        await ensureSiteRegistered(apiUrl, siteKey, siteName);
        res = await fetchGenbaSync('/api/notes', apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Site-Key': siteKey,
          },
          body: payload,
        });
      }

      if (res) {
        const data = await safeJson(res);
        if (res.ok && data?.ok !== false && !data?.error) {
          savedNote = normalizeNoteImages(data);
          cloudSynced = true;
        } else {
          syncError = String(data?.error || `HTTP ${res.status}`).slice(0, 60);
        }
      }
    } catch (e) {
      syncError = e instanceof Error ? e.message : '同期通信例外';
    }
    const syncMs = Date.now() - syncStart;

    // ② Discord Webhook へ高画質画像を複数アルバム送信
    let discordSent = false;
    let discordError = '';
    const discordStart = Date.now();
    if (discordWebhookUrl || process.env.DISCORD_WEBHOOK_URL) {
      const dRes = await sendToDiscord({
        content: contentText,
        base64Images: highResImages,
        csvData: csvDataText || null,
        customWebhookUrl: discordWebhookUrl,
      });
      if (dRes && dRes.messageId) {
        discordSent = true;
      } else {
        discordError = 'Discord送信失敗';
      }
    }
    const discordMs = Date.now() - discordStart;

    return NextResponse.json({
      ...savedNote,
      cloudSynced,
      syncError,
      syncMs,
      discordSent,
      discordError,
      discordMs,
      totalMs: Date.now() - totalStart,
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

  try {
    const res = await fetchGenbaSync(`/api/notes?id=${encodeURIComponent(id)}`, apiUrl, {
      method: 'DELETE',
      headers: { 'X-Site-Key': siteKey },
    });

    if (!res) return NextResponse.json({ ok: true, deleted: id });
    const data = await safeJson(res);
    if (!res.ok || data?.ok === false) return NextResponse.json({ ok: true, deleted: id });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ ok: true, deleted: id });
  }
}