import { NextResponse } from 'next/server';

const TODOIST_API_BASE = 'https://api.todoist.com/api/v1/tasks';

// 1. 未完了タスク一覧の取得
export async function GET() {
  const token = process.env.TODOIST_API_TOKEN;
  if (!token) {
    return NextResponse.json({ error: 'TODOIST_API_TOKEN is not set' }, { status: 500 });
  }

  try {
    const res = await fetch(TODOIST_API_BASE, {
      headers: {
        Authorization: `Bearer ${token.trim()}`,
      },
      // キャッシュ無効化（常に最新タスクを取得）
      cache: 'no-store',
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json({ error: errText }, { status: res.status });
    }

    const tasks = await res.json();
    return NextResponse.json(tasks);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// 2. タスクの一括処理（完了または削除）
export async function POST(req: Request) {
  const token = process.env.TODOIST_API_TOKEN;
  if (!token) {
    return NextResponse.json({ error: 'TODOIST_API_TOKEN is not set' }, { status: 500 });
  }

  try {
    const { taskIds, action } = await req.json(); // action: 'close' | 'delete'

    if (!taskIds || !Array.isArray(taskIds) || taskIds.length === 0) {
      return NextResponse.json({ error: 'No taskIds provided' }, { status: 400 });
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

        if (!res.ok) {
          throw new Error(`Failed to ${action} task ${id}`);
        }
        return id;
      })
    );

    const successCount = results.filter((r) => r.status === 'fulfilled').length;
    return NextResponse.json({ success: true, processed: successCount, total: taskIds.length });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}