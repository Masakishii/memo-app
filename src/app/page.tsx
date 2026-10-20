'use client';

import { useState, useEffect, useRef } from 'react';
import TodoistPanel from '@/components/TodoistPanel';

interface Note {
  id: string;
  content: string;
  image_url: string | null;
  created_at: string;
}

export default function Home() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [content, setContent] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [csvData, setCsvData] = useState('');
  const [showCsvInput, setShowCsvInput] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1. メモ一覧の取得
  const fetchNotes = async () => {
    try {
      const res = await fetch('/api/notes');
      if (res.ok) {
        const data = await res.json();
        setNotes(data);
      }
    } catch (err) {
      console.error('メモ取得エラー:', err);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    fetchNotes();
  }, []);

  // 2. 音声入力（Web Speech API）
  const startListening = () => {
    // サーバーサイドレンダリング時のエラーを防ぐためのチェック
    if (typeof window === 'undefined') return;

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('お使いのブラウザは音声入力に対応していません。（Chrome等をご利用ください）');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'ja-JP';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setContent((prev) => (prev ? prev + '\n' + transcript : transcript));
    };

    recognition.onerror = (event: any) => {
      console.error('音声認識エラー:', event.error);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.start();
  };

  // 3. 画像ファイルの Base64 変換
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      setImage(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setImage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // 4. メモの送信
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !image && !csvData.trim()) return;

    setLoading(true);
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: content.trim(),
          image,
          csvData: csvData.trim() || null,
        }),
      });

      if (!res.ok) throw new Error('メモの保存に失敗しました');

      setContent('');
      setImage(null);
      setCsvData('');
      setShowCsvInput(false);
      if (fileInputRef.current) fileInputRef.current.value = '';

      await fetchNotes();
    } catch (err: any) {
      alert(err.message || '送信エラーが発生しました');
    } finally {
      setLoading(false);
    }
  };

  // 5. メモの手動削除
  const handleDeleteNote = async (id: string) => {
    if (!confirm('このメモを削除しますか？')) return;

    try {
      const res = await fetch(`/api/notes?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        setNotes((prev) => prev.filter((note) => note.id !== id));
      } else {
        alert('削除に失敗しました');
      }
    } catch (err) {
      console.error('メモ削除エラー:', err);
    }
  };

  return (
    <main className="max-w-2xl mx-auto px-4 py-8 min-h-screen text-gray-800 bg-gray-50">
      {/* ヘッダー */}
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">LogMemo</h1>
        <p className="text-xs text-gray-500 mt-1">
          現場・業務メモ ＆ AIタスク抽出ハブ
        </p>
      </header>

      {/* メモ投稿フォーム */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl p-4 shadow-sm border border-gray-200 space-y-3"
      >
        <div className="relative">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="メモを入力（例: 明日の19時にタイヤ交換、配管発注など）..."
            rows={3}
            className="w-full p-3 rounded-lg border border-gray-200 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none text-sm"
          />
          {/* 音声入力ボタン */}
          <button
            type="button"
            onClick={startListening}
            className={`absolute bottom-3 right-3 p-2 rounded-full shadow-sm transition ${
              isListening ? 'bg-red-500 text-white animate-pulse' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-100'
            }`}
            title="音声で入力"
          >
            {isListening ? '🎙️' : '🎤'}
          </button>
        </div>

        {/* CSV/表データ入力エリア（開閉式） */}
        {showCsvInput && (
          <div className="space-y-1 pt-2 border-t border-gray-100">
            <div className="flex justify-between items-center text-xs text-gray-500">
              <span>CSV/表データ入力（カンマ区切り または コピー＆ペースト）:</span>
              <button
                type="button"
                onClick={() => {
                  setShowCsvInput(false);
                  setCsvData('');
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕ 閉じる
              </button>
            </div>
            <textarea
              value={csvData}
              onChange={(e) => setCsvData(e.target.value)}
              placeholder={`品名,数量,単価\n50Aバルブ,2,12000`}
              rows={4}
              className="w-full p-2.5 font-mono text-xs rounded-lg border border-gray-200 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>
        )}

        {/* 画像プレビュー */}
        {image && (
          <div className="relative inline-block mt-2">
            <img
              src={image}
              alt="プレビュー"
              className="h-24 w-auto rounded-lg border border-gray-200 object-cover"
            />
            <button
              type="button"
              onClick={handleRemoveImage}
              className="absolute -top-2 -right-2 bg-red-600 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs shadow hover:bg-red-700"
            >
              ✕
            </button>
          </div>
        )}

        {/* 下部アクションバー */}
        <div className="flex items-center justify-between pt-2 border-t border-gray-100">
          <div className="flex items-center gap-2">
            <label className="cursor-pointer text-xs px-3 py-1.5 rounded-lg border border-gray-300 hover:bg-gray-100 flex items-center gap-1.5 transition">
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
              onClick={() => setShowCsvInput(!showCsvInput)}
              className="text-xs px-3 py-1.5 rounded-lg border border-gray-300 hover:bg-gray-100 flex items-center gap-1.5 transition text-gray-700"
            >
              <span>📊 表入力</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={loading || (!content.trim() && !image && !csvData.trim())}
            className="px-5 py-2 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition shadow-sm"
          >
            {loading ? '送信中...' : 'メモを保存'}
          </button>
        </div>
      </form>

      {/* 🌟 Todoist 一括管理パネル */}
      <TodoistPanel />

      {/* 過去のメモ一覧 */}
      <section className="mt-8 space-y-4">
        <div className="flex items-center justify-between text-xs text-gray-500">
          <span className="font-semibold text-gray-600">直近のメモ履歴（最新20件）</span>
          <span>{notes.length} 件</span>
        </div>

        {fetching ? (
          <div className="text-center py-8 text-sm text-gray-400">読み込み中...</div>
        ) : notes.length === 0 ? (
          <div className="text-center py-8 text-sm text-gray-400 bg-white rounded-xl border border-dashed border-gray-200">
            まだメモがありません
          </div>
        ) : (
          <div className="space-y-3">
            {notes.map((note) => (
              <div
                key={note.id}
                className="p-4 bg-white rounded-xl border border-gray-200 shadow-sm space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm whitespace-pre-wrap leading-relaxed text-gray-800">
                    {note.content}
                  </p>
                  <button
                    onClick={() => handleDeleteNote(note.id)}
                    className="text-xs text-gray-400 hover:text-red-500 shrink-0 p-1"
                    title="削除"
                  >
                    🗑️
                  </button>
                </div>

                {note.image_url && (
                  <div className="pt-2">
                    <img
                      src={note.image_url}
                      alt="添付画像"
                      className="max-h-48 rounded-lg border border-gray-100 object-cover"
                    />
                  </div>
                )}

                <div className="text-[11px] text-gray-400 pt-1">
                  {new Date(note.created_at).toLocaleString('ja-JP')}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}