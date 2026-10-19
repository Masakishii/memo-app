import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { sendToDiscord, sendAiAnalysisToDiscord } from '@/lib/discord';
import { analyzeMemo } from '@/lib/gemini';

// メモ一覧の取得（最大20件）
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
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// メモの保存 ＆ 20件超過分の自動削除 ＆ Discord送信 ＆ AI解析
export async function POST(req: Request) {
  try {
    const { content, image, csvData } = await req.json();

    // 1. 通常の Discord 送信（メモ本体）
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

    // 3. 20件を超えた古いメモを Supabase から削除
    try {
      const { data: allNotes } = await supabase
        .from('notes')
        .select('id')
        .order('created_at', { ascending: false });

      if (allNotes && allNotes.length > 20) {
        const idsToDelete = allNotes.slice(20).map((n) => n.id);
        await supabase.from('notes').delete().in('id', idsToDelete);
      }
    } catch (cleanupErr) {
      console.error('古いメモの削除処理エラー:', cleanupErr);
    }

    // 4. Gemini 解析と Discord 送信（完了まで待機）
    try {
      const aiContent = csvData 
        ? `${content || ''}\n\n【以下のCSV表データを読み取って集計・要約してください】\n${csvData}` 
        : content;

      const analysis = await analyzeMemo(aiContent, image);
      if (analysis) {
        await sendAiAnalysisToDiscord(analysis);
      }
    } catch (aiErr) {
      console.error('AI 処理エラー:', aiErr);
    }

    return NextResponse.json(data[0]);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// 手動での個別メモ削除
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