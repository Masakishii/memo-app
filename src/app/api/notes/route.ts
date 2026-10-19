import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { sendToDiscord, sendAiAnalysisToDiscord } from '@/lib/discord';
import { analyzeMemo } from '@/lib/gemini';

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

export async function POST(req: Request) {
  try {
    const { content, image, csvData } = await req.json();

    // 1. Discord に画像と CSV の両方を送信
    const discordResult = await sendToDiscord({
      content,
      base64Image: image,
      csvData,
    });

    // 2. Supabase への保存
    const { data, error } = await supabase
      .from('notes')
      .insert([
        {
          content: content || '（画像/表のみ）',
          image_url: discordResult.attachmentUrl || image || null,
          discord_message_id: discordResult.messageId || null,
        },
      ])
      .select();

    if (error) throw error;

    // 3. バックグラウンドで Gemini 解析を実行（CSVデータも合わせて解析）
    (async () => {
      try {
        const aiContent = csvData 
          ? `${content || ''}\n\n【以下のCSV表データを読み取って集計・要約してください】\n${csvData}` 
          : content;

        const analysis = await analyzeMemo(aiContent, image);
        if (analysis) {
          await sendAiAnalysisToDiscord(analysis);
        }
      } catch (aiErr) {
        console.error('バックグラウンド AI 処理エラー:', aiErr);
      }
    })();

    return NextResponse.json(data[0]);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) return NextResponse.json({ error: 'ID is required' }, { status: 400 });

    const { error } = await supabase.from('notes').delete().eq('id', id);
    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}