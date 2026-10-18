'use client';

import { useState, useEffect, useCallback } from 'react';
import DrawingCanvas from '@/components/DrawingCanvas';
import SimpleTable from '@/components/SimpleTable';
import AudioRecorder from '@/components/AudioRecorder';
import Timeline, { NoteItem } from '@/components/Timeline';

export default function MemoPage() {
  const [content, setContent] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);

  // パネル開閉
  const [showCanvas, setShowCanvas] = useState(false);
  const [canvasInitialImage, setCanvasInitialImage] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);

  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchNotes = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/notes');
      if (!res.ok) throw new Error('メモ一覧の取得に失敗しました');
      const data = await res.json();
      setNotes(data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes]);

  const handlePost = async () => {
    if (!content.trim() && !attachedImage) return;

    try {
      setIsSubmitting(true);
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: content.trim(),
          image: attachedImage,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || '保存に失敗しました');
      }

      setContent('');
      setAttachedImage(null);
      await fetchNotes();
    } catch (err: any) {
      alert(`エラー: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/notes?id=${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('削除に失敗しました');
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err: any) {
      alert(`削除エラー: ${err.message}`);
    }
  };

  const handleTranscript = (text: string) => {
    setContent((prev) => (prev ? `${prev} ${text}` : text));
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col bg-slate-50 text-slate-900 pb-12">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-bold tracking-tight text-slate-800">LogMemo</h1>
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
            {notes.length}/20件
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            document.cookie = 'app_session=; path=/; max-age=0;';
            window.location.href = '/login';
          }}
          className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800 active:scale-95 transition"
        >
          🔒 ロック
        </button>
      </header>

      <section className="border-b border-slate-200 bg-white p-4 shadow-sm">
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="思考をそのまま記録（Ctrl+Enter で送信 / 編集機能なし）..."
          rows={3}
          disabled={isSubmitting}
          className="w-full resize-none rounded-xl border border-slate-200 p-3 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500 disabled:bg-slate-50"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              handlePost();
            }
          }}
        />

        {/* 添付画像プレビュー */}
        {attachedImage && (
          <div className="mt-2 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
            <span className="text-xs font-medium text-slate-600">画像添付あり</span>
            <div className="h-10 w-16 overflow-hidden rounded border border-slate-200 bg-white">
              <img src={attachedImage} alt="プレビュー" className="h-full w-full object-contain" />
            </div>
            <div className="ml-auto flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setCanvasInitialImage(attachedImage);
                  setShowCanvas(true);
                  setShowTable(false);
                }}
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                ✏️ 再編集/加筆
              </button>
              <button
                type="button"
                onClick={() => setAttachedImage(null)}
                className="text-xs text-red-500 hover:underline"
              >
                削除
              </button>
            </div>
          </div>
        )}

        {/* 統合キャンバス展開 */}
        {showCanvas && (
          <div className="mt-3">
            <DrawingCanvas
              initialImage={canvasInitialImage}
              onSave={(dataUrl) => {
                setAttachedImage(dataUrl);
                setShowCanvas(false);
                setCanvasInitialImage(null);
              }}
              onCancel={() => {
                setShowCanvas(false);
                setCanvasInitialImage(null);
              }}
            />
          </div>
        )}

        {showTable && (
          <div className="mt-3">
            <SimpleTable
              onSave={(dataUrl) => {
                setAttachedImage(dataUrl);
                setShowTable(false);
              }}
              onCancel={() => setShowTable(false)}
            />
          </div>
        )}

        {/* アクションツールバー */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <AudioRecorder
              onTranscript={handleTranscript}
              isRecording={isRecording}
              setIsRecording={setIsRecording}
            />

            {/* 統合ボタン：手書き・スタンプ・画像読み込みを1つで起動 */}
            <button
              type="button"
              onClick={() => {
                setCanvasInitialImage(null);
                setShowCanvas(true);
                setShowTable(false);
              }}
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <span>🎨</span>
              <span>手書き / 画像加筆</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowTable(true);
                setShowCanvas(false);
              }}
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <span>📊</span>
              <span>簡易表</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handlePost}
            disabled={(!content.trim() && !attachedImage) || isSubmitting}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-40"
          >
            {isSubmitting ? '送信中...' : '送信'}
          </button>
        </div>
      </section>

      <Timeline
        notes={notes}
        onDelete={handleDelete}
        isLoading={isLoading}
      />
    </main>
  );
}