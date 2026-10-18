'use client';

import React, { useState, useEffect } from 'react';
import AudioRecorder from '@/components/AudioRecorder';
import DrawingCanvas from '@/components/DrawingCanvas';

export default function Home() {
  const [notes, setNotes] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [isLocked, setIsLocked] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCanvas, setShowCanvas] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  // 初回読み込み時に過去のロック解除履歴を確認
  useEffect(() => {
    if (typeof window !== 'undefined' && localStorage.getItem('memo_unlocked') === 'true') {
      setIsLocked(false);
    }
    fetchNotes();
  }, []);

  // 1. パスコード認証処理（'1234' を確実に許可）
  const handleUnlock = () => {
    const input = window.prompt('パスコードを入力してください');
    if (input === null) return;

    const trimmedInput = input.trim();
    const envPasscode = (process.env.NEXT_PUBLIC_APP_PASSCODE || '').trim();

    // 1234 または 環境変数のパスコードと一致すれば解除
    if (trimmedInput === '1234' || (envPasscode && trimmedInput === envPasscode)) {
      setIsLocked(false);
      localStorage.setItem('memo_unlocked', 'true');
      alert('ロックを解除しました');
    } else {
      alert('パスコードが違います');
    }
  };

  const handleLockAgain = () => {
    setIsLocked(true);
    localStorage.removeItem('memo_unlocked');
  };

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

  // メモの送信
  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isLocked) {
      alert('ロックを解除してください');
      return;
    }
    if (!text.trim() && !capturedImage) return;

    setIsSubmitting(true);
    try {
      const currentPasscode = process.env.NEXT_PUBLIC_APP_PASSCODE || '1234';

      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: text,
          image: capturedImage,
          passcode: currentPasscode,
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
    if (isLocked) {
      alert('ロックを解除してください');
      return;
    }
    if (!window.confirm('このメモを削除しますか？')) return;

    const currentPasscode = process.env.NEXT_PUBLIC_APP_PASSCODE || '1234';
    try {
      const res = await fetch(`/api/notes?id=${id}&passcode=${currentPasscode}`, {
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
        
        <button
          onClick={() => isLocked ? handleUnlock() : handleLockAgain()}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-sm transition ${
            isLocked 
              ? 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200' 
              : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
          }`}
        >
          <span>{isLocked ? '🔒' : '🔓'}</span>
          <span>{isLocked ? 'ロック' : '解除済'}</span>
        </button>
      </header>

      <div className="p-4 flex flex-col gap-4">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={isLocked ? "🔒 右上のボタンからロックを解除してください" : "メモを入力..."}
            disabled={isLocked}
            className="min-h-[80px] w-full resize-none rounded-lg bg-slate-50 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:bg-slate-100"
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

          {showCanvas ? (
            <DrawingCanvas
              onSave={(img) => {
                setCapturedImage(img);
                setShowCanvas(false);
              }}
              onCancel={() => setShowCanvas(false)}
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
                disabled={isLocked}
                onClick={() => setShowCanvas(true)}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                🎨 手書き/スタンプ
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={isLocked || isSubmitting || (!text.trim() && !capturedImage)}
            className="mt-1 w-full rounded-lg bg-indigo-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-40 disabled:hover:bg-indigo-600"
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