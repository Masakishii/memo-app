'use client';

import React, { useState, useEffect } from 'react';
import AudioRecorder from '@/components/AudioRecorder';
import DrawingCanvas from '@/components/DrawingCanvas';
import SimpleTable from '@/components/SimpleTable';

export default function Home() {
  const [notes, setNotes] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCanvas, setShowCanvas] = useState(false);
  const [showTable, setShowTable] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  // メモ一覧の取得
  const fetchNotes = async () => {
    try {
      const res = await fetch('/api/notes');
      if (res.ok) {
        const data = await res.json();
        setNotes(data);
      }
    } catch (error) {
      console.error('取得エラー:', error);
    }
  };

  useEffect(() => {
    fetchNotes();
  }, []);

  // メモの送信
  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!text.trim() && !capturedImage) return;

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: text,
          image: capturedImage,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || '送信に失敗しました');
      }

      setText('');
      setCapturedImage(null);
      fetchNotes();
    } catch (error: any) {
      alert(`エラー: ${error.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // メモの削除
  const handleDelete = async (id: number) => {
    if (!window.confirm('このメモを削除しますか？')) return;

    try {
      const res = await fetch(`/api/notes?id=${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        fetchNotes();
      } else {
        const err = await res.json();
        alert(`削除エラー: ${err.error}`);
      }
    } catch (error) {
      console.error('削除エラー:', error);
    }
  };

  return (
    <main className="mx-auto max-w-md bg-slate-50 min-h-screen text-slate-800 pb-20">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/80 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-bold text-slate-800">LogMemo</h1>
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
            {notes.length}件
          </span>
        </div>
      </header>

      <div className="p-4 flex flex-col gap-4">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="メモを入力..."
            className="min-h-[80px] w-full resize-none rounded-lg bg-slate-50 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />

          {capturedImage && (
            <div className="relative inline-block w-fit">
              <img 
                src={capturedImage} 
                alt="添付画像" 
                className="max-h-40 rounded-lg border border-slate-200 object-contain shadow-sm" 
              />
              <button
                type="button"
                onClick={() => setCapturedImage(null)}
                className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-700 text-white shadow-md hover:bg-slate-800 transition"
              >
                ✕
              </button>
            </div>
          )}

          {/* 描画 / 表エディタ / ツールバー の表示切替 */}
          {showCanvas ? (
            <DrawingCanvas
              onSave={(img) => {
                setCapturedImage(img);
                setShowCanvas(false);
              }}
              onCancel={() => setShowCanvas(false)}
            />
          ) : showTable ? (
            <SimpleTable
              onSave={(img) => {
                setCapturedImage(img);
                setShowTable(false);
              }}
              onCancel={() => setShowTable(false)}
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              <AudioRecorder
                isRecording={isRecording}
                setIsRecording={setIsRecording}
                onTranscript={(newText) => {
                  setText((prev) => prev ? `${prev}\n${newText}` : newText);
                }}
              />
              <button
                type="button"
                onClick={() => setShowCanvas(true)}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
              >
                🎨 手書き/スタンプ
              </button>
              <button
                type="button"
                onClick={() => setShowTable(true)}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
              >
                📊 表作成
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || (!text.trim() && !capturedImage)}
            className="mt-1 w-full rounded-lg bg-indigo-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-40"
          >
            {isSubmitting ? '送信中...' : '送信する'}
          </button>
        </form>

        <div className="flex flex-col gap-3">
          {notes.map((note) => (
            <div key={note.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <p className="whitespace-pre-wrap text-sm text-slate-700 leading-relaxed">{note.content}</p>
              
              {note.image_url && (
                <img 
                  src={note.image_url} 
                  alt="添付画像" 
                  className="mt-3 max-h-60 rounded-lg border border-slate-100 object-contain bg-slate-50 w-full" 
                />
              )}
              
              <div className="mt-3 flex items-center justify-between border-t border-slate-50 pt-2">
                <span className="text-[10px] text-slate-400">
                  {new Date(note.created_at).toLocaleString('ja-JP')}
                </span>
                <button
                  onClick={() => handleDelete(note.id)}
                  className="rounded px-2 py-1 text-[10px] font-medium text-slate-400 transition hover:bg-red-50 hover:text-red-500"
                >
                  削除
                </button>
              </div>
            </div>
          ))}
          {notes.length === 0 && (
            <div className="text-center py-10 text-xs text-slate-400">
              メモがありません。
            </div>
          )}
        </div>
      </div>
    </main>
  );
}