import { NextResponse } from 'next/server';

const TODOIST_API_BASE = 'https://api.todoist.com/api/v1/tasks';

export async function GET() {
  const token = process.env.TODOIST_API_TOKEN;
  
  // 1. トークンが設定されていない場合
  if (!token) {
    return NextResponse.json(
      { error: 'Vercelの環境変数に TODOIST_API_TOKEN が設定されていません。' },
      { status: 500 }
    );
  }

  try {
    const res = await fetch(TODOIST_API_BASE, {
      headers: {
        Authorization: `Bearer ${token.trim()}`,
      },
      cache: 'no-store',
    });

    // 2. Todoist 側で認証エラー等の HTTP エラーが出た場合
    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: `Todoist API エラー [${res.status}]: ${errText}` },
        { status: res.status }
      );
    }

    const tasks = await res.json();
    return NextResponse.json(tasks);
  } catch (error: any) {
    // 3. ネットワーク例外エラー
    return NextResponse.json(
      { error: `通信エラー: ${error.message}` },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const token = process.env.TODOIST_API_TOKEN;
  if (!token) {
    return NextResponse.json({ error: 'TODOIST_API_TOKEN が設定されていません' }, { status: 500 });
  }

  try {
    const { taskIds, action } = await req.json();

    if (!taskIds || !Array.isArray(taskIds) || taskIds.length === 0) {
      return NextResponse.json({ error: 'taskIds が指定されていません' }, { status: 400 });
    }

    const results = await Promise.allSettled(
      taskIds.map(async (id: string) => {
        const url = action === 'delete' 
          ? `${TODOIST_API_BASE}/${id}` 
          : `${TODOIST_API_BASE}/${id}/close`;

        const method = action === 'delete' ? 'DELETE' : 'POST';

        const res = await fetch(url, {
          method,
          headers: {
            Authorization: `Bearer ${token.trim()}`,
          },
        });

        if (!res.ok) throw new Error(`Failed to ${action} task ${id}`);
        return id;
      })
    );

    const successCount = results.filter((r) => r.status === 'fulfilled').length;
    return NextResponse.json({ success: true, processed: successCount });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}