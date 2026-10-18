import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { sendToDiscord } from '@/lib/discord';

// 1. 最新20件の取得
export async function GET() {
  try {
    const { data, error } = await supabase
      .from('notes')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) throw error;

    return NextResponse.json(data);
  } catch (error: any) {
    console.error('メモ取得エラー:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// 2. 新規メモ作成 & Discord連携 & 20件自動パージ
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { content = '', image = '' } = body;

    if (!content.trim() && !image) {
      return NextResponse.json({ error: '本文または画像が必要です。' }, { status: 400 });
    }

    // A. Discord Webhookへ送信（画像実体を直接添付）
    let discordMessageId: string | undefined;
    let persistentImageUrl = image;

    try {
      const discordRes = await sendToDiscord({
        content: content.trim(),
        base64Image: image || undefined,
      });
      discordMessageId = discordRes.messageId;
      // Discord側にアップロードされた永続URLがあればDB保存用に採用（容量節約）
      if (discordRes.attachmentUrl) {
        persistentImageUrl = discordRes.attachmentUrl;
      }
    } catch (discordErr) {
      console.error('Discord送信に失敗しましたが処理を継続します:', discordErr);
    }

    // B. Supabaseへ挿入
    const { data: newNote, error: insertError } = await supabase
      .from('notes')
      .insert([
        {
          content: content.trim(),
          image_url: persistentImageUrl || null,
          discord_message_id: discordMessageId || null,
        },
      ])
      .select()
      .single();

    if (insertError) throw insertError;

    // C. 20件超過分の自動パージ（古い順に削除）
    const { data: existingNotes } = await supabase
      .from('notes')
      .select('id, created_at')
      .order('created_at', { ascending: false });

    if (existingNotes && existingNotes.length > 20) {
      const idsToDelete = existingNotes.slice(20).map((n) => n.id);
      await supabase.from('notes').delete().in('id', idsToDelete);
    }

    return NextResponse.json(newNote);
  } catch (error: any) {
    console.error('メモ保存エラー:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// 3. メモ削除
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'IDが指定されていません。' }, { status: 400 });
    }

    const { error } = await supabase.from('notes').delete().eq('id', id);
    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('メモ削除エラー:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}