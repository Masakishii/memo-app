'use client';

import { useState, useEffect } from 'react';

interface TodoistTask {
  id: string;
  content: string;
  created_at?: string;
  due?: {
    date: string;
  };
}

export default function TodoistPanel() {
  const [isOpen, setIsOpen] = useState(false);
  const [tasks, setTasks] = useState<TodoistTask[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

// タスク一覧を取得（全レスポンス形式対応＋デバッグログ付き）
  const fetchTasks = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/todoist');
      const data = await res.json();

      // コンソールに生データを出力して確認可能にする
      console.log('📦 Todoist API 生レスポンス:', data);

      if (!res.ok) {
        throw new Error(data?.error || `HTTPエラー [${res.status}]`);
      }

      // 配列そのまま、または各プロパティ（items / tasks / results）に包まれていても抽出
      let taskList: TodoistTask[] = [];
      if (Array.isArray(data)) {
        taskList = data;
      } else if (Array.isArray(data?.items)) {
        taskList = data.items;
      } else if (Array.isArray(data?.tasks)) {
        taskList = data.tasks;
      } else if (Array.isArray(data?.results)) {
        taskList = data.results;
      } else {
        throw new Error(`予期しないデータ形式です: ${JSON.stringify(data).slice(0, 100)}`);
      }

      setTasks(taskList);
      setSelectedIds([]);
    } catch (err: any) {
      console.error('Todoist 取得エラー:', err);
      setError(err.message || 'タスクを取得できませんでした');
      setTasks([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAll = () => {
    if (!Array.isArray(tasks)) return;
    if (selectedIds.length === tasks.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(tasks.map((t) => t.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleBatchAction = async (action: 'close' | 'delete') => {
    if (selectedIds.length === 0) return;
    const actionLabel = action === 'close' ? '完了' : '削除';
    if (!confirm(`選択した ${selectedIds.length} 件のタスクを${actionLabel}にしますか？`)) {
      return;
    }

    setProcessing(true);
    try {
      const res = await fetch('/api/todoist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskIds: selectedIds, action }),
      });

      if (!res.ok) throw new Error(`一括${actionLabel}に失敗しました`);
      await fetchTasks();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const safeTasks = Array.isArray(tasks) ? tasks : [];

  return (
    <div className="mt-6 rounded-xl overflow-hidden shadow-sm border border-slate-700 bg-white">
      {/* 画像1通りのダークネイビーのアコーディオンバー */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-5 py-3.5 flex items-center justify-between text-left font-semibold text-white bg-[#253243] hover:bg-[#1e2938] transition"
      >
        <span className="flex items-center gap-2 text-sm tracking-wide">
          <span>📋</span>
          <span>Todoist タスク一括整理</span>
          {safeTasks.length > 0 && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-red-500 text-white font-bold ml-1">
              {safeTasks.length}件
            </span>
          )}
        </span>
        <span className="text-gray-300 text-xs font-normal">
          {isOpen ? '▲ 閉じる' : '▼ 開く'}
        </span>
      </button>

      {/* 開いた時の中身 */}
      {isOpen && (
        <div className="p-4 border-t border-gray-200 bg-gray-50/50">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                disabled={safeTasks.length === 0}
                className="text-xs px-3 py-1.5 rounded bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 transition"
              >
                {selectedIds.length === safeTasks.length && safeTasks.length > 0 ? '全解除' : '全選択'}
              </button>
              <button
                type="button"
                onClick={fetchTasks}
                disabled={loading}
                className="text-xs px-3 py-1.5 rounded bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 transition flex items-center gap-1"
              >
                🔄 再読み込み
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleBatchAction('close')}
                disabled={selectedIds.length === 0 || processing}
                className="text-xs px-3 py-1.5 rounded bg-emerald-600 text-white font-medium hover:bg-emerald-700 disabled:opacity-40 transition shadow-sm"
              >
                ✅ 選択分を一括完了 ({selectedIds.length})
              </button>
              <button
                type="button"
                onClick={() => handleBatchAction('delete')}
                disabled={selectedIds.length === 0 || processing}
                className="text-xs px-3 py-1.5 rounded bg-rose-600 text-white font-medium hover:bg-rose-700 disabled:opacity-40 transition shadow-sm"
              >
                🗑️ 削除
              </button>
            </div>
          </div>

          {error && (
            <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 p-2.5 rounded-lg mb-3">
              ⚠️ {error}
            </div>
          )}

          {loading ? (
            <div className="text-center py-6 text-xs text-gray-500">Todoistからタスクを取得中...</div>
          ) : safeTasks.length === 0 ? (
            <div className="text-center py-6 text-xs text-gray-400">未完了タスクはありません</div>
          ) : (
            <ul className="divide-y divide-gray-200 bg-white rounded-lg border border-gray-200 max-h-72 overflow-y-auto">
              {safeTasks.map((task) => (
                <li
                  key={task.id}
                  onClick={() => toggleSelect(task.id)}
                  className={`py-2 px-3 flex items-center justify-between cursor-pointer transition text-sm ${
                    selectedIds.includes(task.id) ? 'bg-blue-50 text-blue-900 font-medium' : 'hover:bg-gray-50 text-gray-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(task.id)}
                      onChange={() => {}}
                      className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>{task.content}</span>
                  </div>
                  {task.due?.date && (
                    <span className="text-[11px] text-gray-400 shrink-0 ml-2">
                      📅 {task.due.date}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}