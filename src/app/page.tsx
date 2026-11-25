'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import TodoistPanel from '@/components/TodoistPanel';
import CanvasEditor from '@/components/CanvasEditor';

interface Note {
  id: string;
  content: string;
  image_url: string | null;
  csv_data?: string | null;
  created_at: string;
}

interface SharedMediaItem {
  media_id: string;
  media_type: string;
  storage_url: string;
  taken_at?: string;
}

const STORAGE_KEY_LOGMEMO_CFG = 'logmemo_cloudflare_cfg_v1';
const DEFAULT_SYNC_URL = 'https://genba-sync.thanksadd.workers.dev';

function parseTableData(text: string): string[][] | null {
  if (!text) return null;
  const lines = text.trim().split('\n').filter((l) => l.trim().length > 0);
  if (lines.length < 2) return null;
  const rows = lines.map((line) => line.split(/,|\t/).map((cell) => cell.trim()));
  const colCount = rows[0].length;
  if (colCount >= 2 && rows.every((r) => r.length === colCount)) return rows;
  return null;
}

export default function Home() {
  // Cloudflare D1/R2 現場キー設定
  const [syncUrl, setSyncUrl] = useState(DEFAULT_SYNC_URL);
  const [siteKey, setSiteKey] = useState('site_demo_2026');
  const [showSiteModal, setShowSiteModal] = useState(false);

  // メモ・表・画像入力ステート
  const [notes, setNotes] = useState<Note[]>([]);
  const [content, setContent] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // エディタ・豆図モーダル管理
  const [showTableEditor, setShowTableEditor] = useState(false);
  const [showCanvasEditor, setShowCanvasEditor] = useState(false);
  const [showMamezuModal, setShowMamezuModal] = useState(false);
  const [mamezuList, setMamezuList] = useState<SharedMediaItem[]>([]);
  const [loadingMamezu, setLoadingMamezu] = useState(false);

  const [tableRows, setTableRows] = useState<string[][]>([
    ['振り分け', '仕様 / 内容', '備考', '入力...'],
    ['', '', '', ''],
    ['', '', '', ''],
  ]);

  // 初回マウント時に他アプリと共通の現場キーがあれば自動読み込み
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LOGMEMO_CFG);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.syncUrl) setSyncUrl(parsed.syncUrl);
        if (parsed.siteKey) setSiteKey(parsed.siteKey);
        return;
      }
      for (const k of ['mamezu_studio_cloud_cfg_v1', 'genba_cloud_sync_config_v1', 'genba_fieldnote_cloud_sync_v1']) {
        const raw = localStorage.getItem(k);
        if (raw) {
          const p = JSON.parse(raw);
          const u = p.apiUrl || p.activeUrl;
          const sk = p.siteKey || p.activeSiteKey;
          if (u) setSyncUrl(u);
          if (sk) setSiteKey(sk);
          break;
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchNotes = useCallback(async (targetSiteKey?: string) => {
    const activeKey = (targetSiteKey ?? siteKey).trim() || 'site_demo_2026';
    setFetching(true);
    try {
      const res = await fetch('/api/notes', {
        headers: { 'X-Site-Key': activeKey },
        cache: 'no-store',
      });
      const data = await res.json();
      if (Array.isArray(data)) setNotes(data);
    } catch (err) {
      console.error(err);
    } finally {
      setFetching(false);
    }
  }, [siteKey]);

  useEffect(() => {
    fetchNotes(siteKey);
  }, [fetchNotes, siteKey]);

  const handleSaveSiteConfig = () => {
    const cleanUrl = syncUrl.trim().replace(/\/+$/, '') || DEFAULT_SYNC_URL;
    const cleanKey = siteKey.trim() || 'site_demo_2026';
    setSyncUrl(cleanUrl);
    setSiteKey(cleanKey);
    try {
      localStorage.setItem(
        STORAGE_KEY_LOGMEMO_CFG,
        JSON.stringify({ syncUrl: cleanUrl, siteKey: cleanKey })
      );
    } catch {
      // ignore
    }
    setShowSiteModal(false);
    fetchNotes(cleanKey);
  };

  const openMamezuPicker = async () => {
    setShowMamezuModal(true);
    setLoadingMamezu(true);
    try {
      const base = syncUrl.trim().replace(/\/+$/, '') || DEFAULT_SYNC_URL;
      const res = await fetch(`${base}/api/media`, {
        headers: { 'X-Site-Key': siteKey.trim() || 'site_demo_2026' },
      });
      const data = await res.json();
      setMamezuList(Array.isArray(data?.media) ? data.media : []);
    } catch {
      setMamezuList([]);
    } finally {
      setLoadingMamezu(false);
    }
  };

  const startListening = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return alert('音声入力に非対応です。');
    const recognition = new SpeechRecognition();
    recognition.lang = 'ja-JP';
    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (e: any) => setContent((prev) => (prev ? prev + '\n' + e.results[0][0].transcript : e.results[0][0].transcript));
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => setImage(reader.result as string);
    reader.readAsDataURL(file);
  };

  // 表エディタ操作
  const updateCell = (rIdx: number, cIdx: number, val: string) => {
    setTableRows(tableRows.map((row, r) => (r === rIdx ? row.map((cell, c) => (c === cIdx ? val : cell)) : row)));
  };
  const addTableRow = () => setTableRows([...tableRows, Array(tableRows[0].length).fill('')]);
  const removeTableRow = () => {
    if (tableRows.length > 1) setTableRows(tableRows.slice(0, -1));
  };
  const addTableCol = () => setTableRows(tableRows.map((row) => [...row, '']));
  const removeTableCol = () => {
    if (tableRows[0].length > 1) setTableRows(tableRows.map((row) => row.slice(0, -1)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let csvPayload = null;
    if (showTableEditor) {
      const filledRows = tableRows.filter((r) => r.some((c) => c.trim().length > 0));
      if (filledRows.length > 0) csvPayload = filledRows.map((r) => r.join(',')).join('\n');
    }
    if (!content.trim() && !image && !csvPayload) return;

    setLoading(true);
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Site-Key': siteKey.trim() || 'site_demo_2026',
        },
        body: JSON.stringify({ content: content.trim(), image, csvData: csvPayload }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || '保存失敗');
      }

      setContent('');
      setImage(null);
      setShowTableEditor(false);
      setTableRows([
        ['振り分け', '仕様 / 内容', '備考', '入力...'],
        ['', '', '', ''],
        ['', '', '', ''],
      ]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await fetchNotes(siteKey);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    if (!confirm('削除しますか？')) return;
    try {
      const res = await fetch(`/api/notes?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'X-Site-Key': siteKey.trim() || 'site_demo_2026' },
      });
      if (res.ok) setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err) {
      console.error(err);
    }
  };

  const safeNotes = Array.isArray(notes) ? notes : [];

  return (
    <main className="max-w-2xl mx-auto px-4 py-8 min-h-screen text-gray-800 bg-white">
      {/* 高機能キャンバスエディタを開く（全画面表示） */}
      {showCanvasEditor && (
        <CanvasEditor
          baseImage={image}
          onSave={(dataUrl) => {
            setImage(dataUrl);
            setShowCanvasEditor(false);
          }}
          onCancel={() => setShowCanvasEditor(false)}
        />
      )}

      <header className="mb-6 flex items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">LogMemo</h1>
          <p className="text-xs text-gray-500 mt-0.5">現場・業務メモ ＆ AIタスク抽出ハブ（Cloudflare D1/R2）</p>
        </div>
        <button
          type="button"
          onClick={() => setShowSiteModal(true)}
          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold text-slate-700 flex items-center gap-1 shrink-0"
        >
          <span>☁️</span>
          <span className="max-w-[120px] truncate">{siteKey}</span>
          <span>⚙️</span>
        </button>
      </header>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-200 space-y-3">
        <div className="relative">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="メモを入力..."
            rows={3}
            className="w-full p-3 pr-11 rounded-xl border border-gray-100 bg-gray-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 resize-none text-sm placeholder:text-gray-400"
          />
          <button
            type="button"
            onClick={startListening}
            className={`absolute bottom-3 right-3 w-7 h-7 flex items-center justify-center rounded-full shadow-sm transition border ${
              isListening ? 'bg-red-500 text-white border-red-600 animate-pulse' : 'bg-white border-gray-200 text-gray-500 hover:text-gray-700'
            }`}
          >
            <span className="text-xs">{isListening ? '🔴' : '🎤'}</span>
          </button>
        </div>

        {showTableEditor && (
          <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
            <div className="flex justify-between text-xs text-gray-600 font-medium">
              <span>📊 テーブル入力</span>
              <button type="button" onClick={() => setShowTableEditor(false)} className="text-gray-400 hover:text-gray-600">
                ✕ 閉じる
              </button>
            </div>
            <div className="flex gap-2 mb-2">
              <button type="button" onClick={addTableRow} className="px-2 py-1 text-[11px] bg-white border border-gray-300 rounded hover:bg-gray-100">
                行＋
              </button>
              <button type="button" onClick={removeTableRow} className="px-2 py-1 text-[11px] bg-white border border-gray-300 rounded hover:bg-gray-100">
                行－
              </button>
              <button type="button" onClick={addTableCol} className="px-2 py-1 text-[11px] bg-white border border-gray-300 rounded ml-4 hover:bg-gray-100">
                列＋
              </button>
              <button type="button" onClick={removeTableCol} className="px-2 py-1 text-[11px] bg-white border border-gray-300 rounded hover:bg-gray-100">
                列－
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
                            className={`w-full p-1 outline-none text-xs ${rIdx === 0 ? 'font-semibold bg-gray-50' : ''}`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {image && (
          <div className="relative inline-block mt-2">
            <img src={image} alt="プレビュー" className="h-20 w-auto rounded-lg border border-gray-200 object-cover" />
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

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="cursor-pointer text-xs px-2.5 py-1.5 rounded-lg border bg-white text-gray-700 flex items-center gap-1 shadow-2xs hover:bg-gray-50">
              <span>📷 写真</span>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
            </label>
            <button
              type="button"
              onClick={openMamezuPicker}
              className="text-xs px-2.5 py-1.5 rounded-lg border border-cyan-200 bg-cyan-50/70 hover:bg-cyan-100 text-cyan-800 flex items-center gap-1 shadow-2xs"
            >
              <span>📐 豆図読込</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCanvasEditor(true);
                setShowTableEditor(false);
              }}
              className="text-xs px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 flex items-center gap-1 shadow-2xs"
            >
              <span>✍️ {image ? '写真に書込' : '描画'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowTableEditor(!showTableEditor);
              }}
              className={`text-xs px-2.5 py-1.5 rounded-lg border flex gap-1 shadow-2xs ${
                showTableEditor ? 'border-blue-400 bg-blue-50 text-blue-700' : 'bg-white hover:bg-gray-50'
              }`}
            >
              <span>📊 表入力</span>
            </button>
          </div>
          <button
            type="submit"
            disabled={loading || (!content.trim() && !image && !showTableEditor)}
            className="px-4 py-1.5 text-sm font-semibold rounded-lg bg-[#537cf4] text-white hover:bg-[#436ce0] disabled:opacity-40 transition"
          >
            {loading ? '保存中...' : 'メモ保存'}
          </button>
        </div>
      </form>

      <TodoistPanel />

      <section className="mt-8 space-y-4">
        <div className="flex justify-between text-xs text-gray-400">
          <span className="font-medium text-gray-500">直近のメモ履歴（Cloudflare D1/R2）</span>
          <button type="button" onClick={() => fetchNotes(siteKey)} className="text-blue-600 hover:underline">
            🔄 再読込
          </button>
        </div>
        {fetching ? (
          <div className="text-center py-8 text-xs text-gray-400">読み込み中...</div>
        ) : (
          <div className="space-y-3">
            {safeNotes.map((note) => {
              const tableData = parseTableData(note.content || note.csv_data || '');
              return (
                <div key={note.id} className="p-4 bg-white rounded-xl border border-gray-200/90 shadow-2xs space-y-2.5">
                  <div className="flex justify-between gap-2">
                    <div className="space-y-2 w-full">
                      {note.content && !tableData && (
                        <p className="text-sm whitespace-pre-wrap leading-relaxed text-gray-800">{note.content}</p>
                      )}
                      {tableData && (
                        <div className="space-y-1.5">
                          {note.content && note.csv_data && <p className="text-sm font-medium">{note.content}</p>}
                          <div className="overflow-x-auto">
                            <table className="w-full border-collapse border border-gray-300 text-xs">
                              <thead>
                                <tr>
                                  {tableData[0].map((th, i) => (
                                    <th key={i} className="border border-gray-300 bg-gray-50/80 p-2 text-left font-semibold">
                                      {th}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {tableData.slice(1).map((row, rIdx) => (
                                  <tr key={rIdx}>
                                    {row.map((td, cIdx) => (
                                      <td key={cIdx} className="border border-gray-300 p-2">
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
                    <button onClick={() => handleDeleteNote(note.id)} className="text-xs text-gray-300 hover:text-rose-500 p-1">
                      🗑️
                    </button>
                  </div>
                  {note.image_url && (
                    <div className="pt-1">
                      <img
                        src={note.image_url}
                        alt="添付"
                        className="max-h-48 rounded-lg border border-gray-200 object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    </div>
                  )}
                  <div className="text-[11px] text-gray-400">{new Date(note.created_at).toLocaleString('ja-JP')}</div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 現場キー設定モーダル */}
      {showSiteModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 pb-2">
              <h3 className="font-bold text-sm text-gray-900">⚙️ Cloudflare D1/R2 現場キー設定</h3>
              <button type="button" onClick={() => setShowSiteModal(false)} className="text-gray-400 hover:text-gray-700 px-2">
                ✕
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-gray-600 mb-1">現場キー（豆図スタジオ・写真台帳・野帳と共通）</label>
                <input
                  type="text"
                  value={siteKey}
                  onChange={(e) => setSiteKey(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 font-mono font-bold text-gray-900"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-600 mb-1">同期サーバーURL</label>
                <input
                  type="url"
                  value={syncUrl}
                  onChange={(e) => setSyncUrl(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 font-mono text-gray-700"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowSiteModal(false)} className="px-4 py-2 rounded-xl bg-gray-100 text-xs font-bold">
                キャンセル
              </button>
              <button type="button" onClick={handleSaveSiteConfig} className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">
                保存して切替
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 豆図スタジオ・クラウド共有プール読込モーダル */}
      {showMamezuModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm">📐 クラウド写真・豆図プールから読込（現場: {siteKey}）</h3>
              <button type="button" onClick={() => setShowMamezuModal(false)} className="text-slate-300 hover:text-white px-2">
                ✕
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1">
              {loadingMamezu ? (
                <div className="text-center py-10 text-xs text-gray-400">読み込み中...</div>
              ) : mamezuList.length === 0 ? (
                <div className="text-center py-10 text-xs text-gray-400">
                  この現場キーで共有されている豆図・写真はまだありません
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {mamezuList.map((item) => (
                    <button
                      key={item.media_id}
                      type="button"
                      onClick={() => {
                        setImage(item.storage_url);
                        setShowMamezuModal(false);
                      }}
                      className="border border-gray-200 hover:border-blue-500 rounded-xl p-2 bg-gray-50 text-left space-y-1.5"
                    >
                      <img src={item.storage_url} alt={item.media_id} className="w-full h-28 object-contain bg-white rounded border" />
                      <div className="text-[10px] font-bold text-gray-700 truncate">
                        {item.media_type === 'mamezu' ? '📐 豆図' : '📷 現場写真'} {item.taken_at || ''}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}