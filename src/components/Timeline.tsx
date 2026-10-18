'use client';

import React, { useState } from 'react';

export interface NoteItem {
  id: string;
  content: string | null;
  image_url: string | null;
  discord_message_id: string | null;
  created_at: string;
}

interface TimelineProps {
  notes: NoteItem[];
  onDelete: (id: string) => Promise<void>;
  isLoading: boolean;
}

export default function Timeline({ notes, onDelete, isLoading }: TimelineProps) {
  const [modalImage, setModalImage] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDeleteClick = async (id: string) => {
    if (!window.confirm('このログを削除しますか？（Supabaseから完全に削除されます）')) {
      return;
    }
    setDeletingId(id);
    try {
      await onDelete(id);
    } finally {
      setDeletingId(null);
    }
  };

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleString('ja-JP', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <section className="flex-1 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
          最新ログ（キャッシュ最大20件・編集不可）
        </h2>
        {isLoading && (
          <span className="text-[11px] text-slate-400 animate-pulse">更新中...</span>
        )}
      </div>

      {notes.length === 0 && !isLoading ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
          記録されたメモはまだありません。
        </div>
      ) : (
        <div className="space-y-3">
          {notes.map((note) => (
            <article
              key={note.id}
              className="group rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-slate-300"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 text-xs text-slate-400">
                <time>{formatDate(note.created_at)}</time>
                <div className="flex items-center gap-2">
                  {note.discord_message_id && (
                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600">
                      Discord送信済
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteClick(note.id)}
                    disabled={deletingId === note.id}
                    className="rounded p-1 text-slate-400 hover:text-red-500 active:scale-95 transition disabled:opacity-50"
                    title="削除"
                  >
                    {deletingId === note.id ? '⏳' : '🗑️'}
                  </button>
                </div>
              </div>

              {note.content && (
                <p className="mt-2 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {note.content}
                </p>
              )}

              {note.image_url && (
                <div className="mt-2.5 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                  <img
                    src={note.image_url}
                    alt="添付画像"
                    onClick={() => setModalImage(note.image_url)}
                    className="h-auto w-full max-h-64 cursor-pointer object-contain transition hover:opacity-95"
                    loading="lazy"
                  />
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* 画像拡大モーダル */}
      {modalImage && (
        <div
          onClick={() => setModalImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 cursor-pointer backdrop-blur-sm"
        >
          <img
            src={modalImage}
            alt="拡大画像"
            className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
          />
        </div>
      )}
    </section>
  );
}