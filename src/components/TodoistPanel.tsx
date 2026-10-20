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

  // タスク一覧を取得
  const fetchTasks = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/todoist');
      if (!res.ok) throw new Error('タスクの取得に失敗しました');
      const data = await res.json();
      setTasks(data);
      setSelectedIds([]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // パネルを開いた初回のみ自動取得
  useEffect(() => {
    if (isOpen && tasks.length === 0) {
      fetchTasks();
    }
  }, [isOpen]);

  // 全選択 / 全解除
  const handleSelectAll = () => {
    if (selectedIds.length === tasks.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(tasks.map((t) => t.id));
    }
  };

  // 個別選択
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // 一括処理の実行（close: 完了 / delete: 削除）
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

      // 成功後にリスト再取得
      await fetchTasks();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="mt-8 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden shadow-sm bg-white dark:bg-gray-800">
      {/* アコーディオンヘッダー */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-5 py-4 flex items-center justify-between text-left font-semibold text-gray-800 dark:text-gray-100 bg-gray-50 dark:bg-gray-700/50 hover:bg-gray-100 dark:hover:bg-gray-700 transition"
      >
        <span className="flex items-center gap-2">
          <span>📋</span>
          <span>Todoist タスク一括整理</span>
          {tasks.length > 0 && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-300 font-bold">
              {tasks.length}件
            </span>
          )}
        </span>
        <span className="text-gray-400 text-sm">{isOpen ? '▲ 閉じる' : '▼ 開く'}</span>
      </button>

      {/* アコーディオン中身 */}
      {isOpen && (
        <div className="p-5 border-t border-gray-200 dark:border-gray-700">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                disabled={tasks.length === 0}
                className="text-xs px-3 py-1.5 rounded border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
              >
                {selectedIds.length === tasks.length && tasks.length > 0 ? '全解除' : '全選択'}
              </button>
              <button
                type="button"
                onClick={fetchTasks}
                disabled={loading}
                className="text-xs px-3 py-1.5 rounded border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 flex items-center gap-1"
              >
                🔄 再読み込み
              </button>
            </div>

            {/* 一括アクションボタン */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleBatchAction('close')}
                disabled={selectedIds.length === 0 || processing}
                className="text-xs px-3 py-1.5 rounded bg-emerald-600 text-white font-medium hover:bg-emerald-700 disabled:opacity-50 transition"
              >
                ✅ 選択分を一括完了 ({selectedIds.length})
              </button>
              <button
                type="button"
                onClick={() => handleBatchAction('delete')}
                disabled={selectedIds.length === 0 || processing}
                className="text-xs px-3 py-1.5 rounded bg-rose-600 text-white font-medium hover:bg-rose-700 disabled:opacity-50 transition"
              >
                🗑️ 削除
              </button>
            </div>
          </div>

          {error && (
            <div className="text-sm text-red-500 bg-red-50 dark:bg-red-900/20 p-3 rounded mb-3">
              {error}
            </div>
          )}

          {loading ? (
            <div className="text-center py-8 text-sm text-gray-500">Todoist からタスクを取得中...</div>
          ) : tasks.length === 0 ? (
            <div className="text-center py-8 text-sm text-gray-400">未完了タスクはありません 🎉</div>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-700 max-h-96 overflow-y-auto">
              {tasks.map((task) => (
                <li
                  key={task.id}
                  onClick={() => toggleSelect(task.id)}
                  className={`py-2.5 px-3 rounded flex items-center justify-between cursor-pointer transition ${
                    selectedIds.includes(task.id)
                      ? 'bg-blue-50 dark:bg-blue-900/30'
                      : 'hover:bg-gray-50 dark:hover:bg-gray-700/30'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(task.id)}
                      onChange={() => {}} // liクリック側で制御
                      className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span className="text-sm text-gray-800 dark:text-gray-200">
                      {task.content}
                    </span>
                  </div>
                  {task.due?.date && (
                    <span className="text-xs text-gray-400 shrink-0 ml-2">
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