'use client';

import { useState, useEffect, useRef } from 'react';
import TodoistPanel from '@/components/TodoistPanel';

interface Note {
  id: string;
  content: string;
  image_url: string | null;
  csv_data?: string | null;
  created_at: string;
}

// CSV/TSVテキストを表データ（行と列）にパースするヘルパー関数
function parseTableData(text: string): string[][] | null {
  if (!text) return null;
  const lines = text.trim().split('\n').filter((l) => l.trim().length > 0);
  if (lines.length < 2) return null; // 2行以上あるものを表と判定

  // カンマまたはタブ区切りで分割
  const rows = lines.map((line) => line.split(/,|\t/).map((cell) => cell.trim()));
  const colCount = rows[0].length;
  if (colCount >= 2 && rows.every((r) => r.length === colCount)) {
    return rows;
  }
  return null;
}

export default function Home() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [content, setContent] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 表入力用のグリッドステート
  const [showTableEditor, setShowTableEditor] = useState(false);
  const [tableRows, setTableRows] = useState<string[][]>([
    ['振り分け', '仕様 / 内容', '備考', '入力...'],
    ['', '', '', ''],
    ['', '', '', ''],
  ]);

  // 1. メモ履歴取得（配列チェック付き）
  const fetchNotes = async () => {
    try {
      const res = await fetch('/api/notes');
      const data = await res.json();
      if (Array.isArray(data)) {
        setNotes(data);
      } else {
        console.warn('API returned non-array:', data);
        setNotes([]);
      }
    } catch (err) {
      console.error('メモ取得エラー:', err);
      setNotes([]);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    fetchNotes();
  }, []);

  // 2. 音声入力（Web Speech API）
  const startListening = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('お使いのブラウザは音声入力に対応していません。');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'ja-JP';
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setContent((prev) => (prev ? prev + '\n' + transcript : transcript));
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  // 3. 画像ファイルの処理
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => setImage(reader.result as string);
    reader.readAsDataURL(file);
  };

  // 4. 表エディタのセル操作
  const updateCell = (rowIndex: number, colIndex: number, val: string) => {
    const updated = tableRows.map((row, rIdx) =>
      rIdx === rowIndex ? row.map((cell, cIdx) => (cIdx === colIndex ? val : cell)) : row
    );
    setTableRows(updated);
  };

  const addTableRow = () => {
    const colCount = tableRows[0]?.length || 4;
    setTableRows([...tableRows, Array(colCount).fill('')]);
  };

  // 5. メモ送信
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // 表エディタに入力がある場合はCSV形式に変換
    let csvPayload: string | null = null;
    if (showTableEditor) {
      const filledRows = tableRows.filter((r) => r.some((c) => c.trim().length > 0));
      if (filledRows.length > 0) {
        csvPayload = filledRows.map((r) => r.join(',')).join('\n');
      }
    }

    if (!content.trim() && !image && !csvPayload) return;

    setLoading(true);
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: content.trim(),
          image,
          csvData: csvPayload,
        }),
      });

      if (!res.ok) throw new Error('メモの保存に失敗しました');

      setContent('');
      setImage(null);
      setShowTableEditor(false);
      setTableRows([
        ['振り分け', '仕様 / 内容', '備考', '入力...'],
        ['', '', '', ''],
        ['', '', '', ''],
      ]);
      if (fileInputRef.current) fileInputRef.current.value = '';

      await fetchNotes();
    } catch (err: any) {
      alert(err.message || '送信エラーが発生しました');
    } finally {
      setLoading(false);
    }
  };

  // 6. メモ削除
  const handleDeleteNote = async (id: string) => {
    if (!confirm('このメモを削除しますか？')) return;
    try {
      const res = await fetch(`/api/notes?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        setNotes((prev) => prev.filter((note) => note.id !== id));
      }
    } catch (err) {
      console.error('メモ削除エラー:', err);
    }
  };

  const safeNotes = Array.isArray(notes) ? notes : [];

  return (
    <main className="max-w-2xl mx-auto px-4 py-8 min-h-screen text-gray-800 bg-white">
      {/* ヘッダー */}
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">LogMemo</h1>
        <p className="text-xs text-gray-500 mt-0.5">現場・業務メモ ＆ AIタスク抽出ハブ</p>
      </header>

      {/* メモ投稿カード */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl p-4 shadow-sm border border-gray-200 space-y-3"
      >
        <div className="relative">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="メモを入力（例: 明日の19時にタイヤ交換、配管発注など）..."
            rows={3}
            className="w-full p-3 pr-11 rounded-xl border border-gray-100 bg-gray-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 resize-none text-sm placeholder:text-gray-400 transition"
          />

          {/* 音声入力マイクボタン */}
          <button
            type="button"
            onClick={startListening}
            className={`absolute bottom-3 right-3 w-7 h-7 flex items-center justify-center rounded-full shadow-sm transition border ${
              isListening
                ? 'bg-red-500 text-white border-red-600 animate-pulse'
                : 'bg-white border-gray-200 text-gray-500 hover:text-gray-700 hover:bg-gray-50'
            }`}
            title="音声入力"
          >
            <span className="text-xs">{isListening ? '🔴' : '🎤'}</span>
          </button>
        </div>

        {/* 表入力エディタ（トグル開閉） */}
        {showTableEditor && (
          <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
            <div className="flex items-center justify-between text-xs text-gray-600 font-medium">
              <span>📊 現場・作業テーブル入力:</span>
              <button
                type="button"
                onClick={() => setShowTableEditor(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕ 閉じる
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-gray-300 text-xs bg-white">
                <tbody>
                  {tableRows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="border border-gray-300 p-1">
                          <input
                            type="text"
                            value={cell}
                            placeholder={rIdx === 0 ? `列${cIdx + 1}` : ''}
                            onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                            className={`w-full p-1 outline-none text-xs ${
                              rIdx === 0 ? 'font-semibold bg-gray-50 text-gray-700' : 'text-gray-800'
                            }`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={addTableRow}
              className="text-[11px] text-blue-600 hover:underline font-medium"
            >
              ＋ 行を追加
            </button>
          </div>
        )}

        {/* 画像プレビュー */}
        {image && (
          <div className="relative inline-block mt-2">
            <img
              src={image}
              alt="プレビュー"
              className="h-20 w-auto rounded-lg border border-gray-200 object-cover"
            />
            <button
              type="button"
              onClick={() => {
                setImage(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="absolute -top-1.5 -right-1.5 bg-gray-700 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px] hover:bg-black"
            >
              ✕
            </button>
          </div>
        )}

        {/* アクションボタンバー */}
        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2">
            <label className="cursor-pointer text-xs px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 flex items-center gap-1.5 transition shadow-2xs">
              <span>📷 画像</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => setShowTableEditor(!showTableEditor)}
              className={`text-xs px-3 py-1.5 rounded-lg border flex items-center gap-1.5 transition shadow-2xs ${
                showTableEditor
                  ? 'border-blue-400 bg-blue-50 text-blue-700 font-medium'
                  : 'border-gray-200 bg-white hover:bg-gray-50 text-gray-700'
              }`}
            >
              <span>📊 表入力</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={loading || (!content.trim() && !image && !showTableEditor)}
            className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#537cf4] text-white hover:bg-[#436ce0] disabled:opacity-40 transition shadow-sm"
          >
            {loading ? '保存中...' : 'メモを保存'}
          </button>
        </div>
      </form>

      {/* Todoist 一括管理パネル */}
      <TodoistPanel />

      {/* 直近のメモ履歴 */}
      <section className="mt-8 space-y-4">
        <div className="flex items-center justify-between text-xs text-gray-400">
          <span className="font-medium text-gray-500">直近のメモ履歴（最新20件）</span>
          <span>{safeNotes.length} 件</span>
        </div>

        {fetching ? (
          <div className="text-center py-8 text-xs text-gray-400">読み込み中...</div>
        ) : safeNotes.length === 0 ? (
          <div className="text-center py-8 text-xs text-gray-400 bg-gray-50/50 rounded-xl border border-dashed border-gray-200">
            まだメモがありません
          </div>
        ) : (
          <div className="space-y-3">
            {safeNotes.map((note) => {
              const tableData = parseTableData(note.content || note.csv_data || '');
              return (
                <div
                  key={note.id}
                  className="p-4 bg-white rounded-xl border border-gray-200/90 shadow-2xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-2 w-full">
                      {/* メモテキスト */}
                      {note.content && !tableData && (
                        <p className="text-sm whitespace-pre-wrap leading-relaxed text-gray-800">
                          {note.content}
                        </p>
                      )}

                      {/* 表データ（画像1通りの枠線付きテーブル表示） */}
                      {tableData && (
                        <div className="space-y-1.5">
                          {note.content && note.csv_data && (
                            <p className="text-sm font-medium text-gray-800">{note.content}</p>
                          )}
                          <div className="overflow-x-auto">
                            <table className="w-full border-collapse border border-gray-300 text-xs">
                              <thead>
                                <tr>
                                  {tableData[0].map((th, i) => (
                                    <th
                                      key={i}
                                      className="border border-gray-300 bg-gray-50/80 p-2 text-left font-semibold text-gray-700"
                                    >
                                      {th}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {tableData.slice(1).map((row, rIdx) => (
                                  <tr key={rIdx}>
                                    {row.map((td, cIdx) => (
                                      <td
                                        key={cIdx}
                                        className="border border-gray-300 p-2 text-gray-800"
                                      >
                                        {td}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => handleDeleteNote(note.id)}
                      className="text-xs text-gray-300 hover:text-rose-500 shrink-0 p-1 transition"
                      title="削除"
                    >
                      🗑️
                    </button>
                  </div>

                  {note.image_url && (
                    <div className="pt-1">
                      <img
                        src={note.image_url}
                        alt="添付画像"
                        className="max-h-48 rounded-lg border border-gray-200 object-cover"
                      />
                    </div>
                  )}

                  <div className="text-[11px] text-gray-400">
                    {new Date(note.created_at).toLocaleString('ja-JP')}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}