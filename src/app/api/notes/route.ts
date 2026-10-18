import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { sendToDiscord } from '@/lib/discord';

// メモ一覧の取得
export async function GET() {
  try {
    const { data, error } = await supabase
      .from('notes')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// メモの保存 ＆ Discord 送信
export async function POST(req: Request) {
  try {
    const { content, image } = await req.json();

    // 1. Discord への送信
    const discordResult = await sendToDiscord({
      content,
      base64Image: image,
    });

    // 2. Supabase への保存
    const { data, error } = await supabase
      .from('notes')
      .insert([
        {
          content: content || '（画像のみ）',
          image_url: discordResult.attachmentUrl || image || null,
          discord_message_id: discordResult.messageId || null,
        },
      ])
      .select();

    if (error) throw error;

    return NextResponse.json(data[0]);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// メモの削除
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'ID is required' }, { status: 400 });
    }

    const { error } = await supabase.from('notes').delete().eq('id', id);
    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}