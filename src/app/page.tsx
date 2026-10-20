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
  const [notes, setNotes] = useState<Note[]>([]);
  const [content, setContent] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 表エディタ用ステート
  const [showTableEditor, setShowTableEditor] = useState(false);
  const [tableRows, setTableRows] = useState<string[][]>([
    ['振り分け', '仕様 / 内容', '備考', '入力...'],
    ['', '', '', ''],
    ['', '', '', ''],
  ]);

  // 手書き・スタンプ用ステート
  const [showCanvas, setShowCanvas] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [stampMode, setStampMode] = useState<string | null>(null);
  const [brushColor, setBrushColor] = useState('#ef4444');

  const fetchNotes = async () => {
    try {
      const res = await fetch('/api/notes');
      const data = await res.json();
      if (Array.isArray(data)) setNotes(data);
    } catch (err) {
      console.error('メモ取得エラー:', err);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    fetchNotes();
  }, []);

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

  // --- 表の行列操作 ---
  const updateCell = (rIdx: number, cIdx: number, val: string) => {
    const updated = tableRows.map((row, r) => r === rIdx ? row.map((cell, c) => (c === cIdx ? val : cell)) : row);
    setTableRows(updated);
  };
  const addTableRow = () => setTableRows([...tableRows, Array(tableRows[0].length).fill('')]);
  const removeTableRow = () => {
    if (tableRows.length > 1) setTableRows(tableRows.slice(0, -1));
  };
  const addTableCol = () => setTableRows(tableRows.map((row) => [...row, '']));
  const removeTableCol = () => {
    if (tableRows[0].length > 1) setTableRows(tableRows.map((row) => row.slice(0, -1)));
  };

  // --- 手書き・スタンプ操作 ---
  useEffect(() => {
    if (showCanvas && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
    }
  }, [showCanvas]);

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (stampMode) return;
    setIsDrawing(true);
    draw(e);
  };
  const stopDrawing = () => {
    setIsDrawing(false);
    if (canvasRef.current?.getContext('2d')) {
      canvasRef.current.getContext('2d')!.beginPath();
    }
  };
  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || stampMode || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = ('touches' in e) ? e.touches[0].clientX - rect.left : (e as React.MouseEvent).clientX - rect.left;
    const y = ('touches' in e) ? e.touches[0].clientY - rect.top : (e as React.MouseEvent).clientY - rect.top;

    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = brushColor;
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!stampMode || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    ctx.font = '24px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(stampMode, x, y);
  };

  const saveCanvasAsImage = () => {
    if (canvasRef.current) {
      setImage(canvasRef.current.toDataURL('image/png'));
      setShowCanvas(false);
    }
  };

  const clearCanvas = () => {
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
    }
  };

  // --- 送信・削除 ---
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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: content.trim(), image, csvData: csvPayload }),
      });
      if (!res.ok) throw new Error('保存に失敗しました');

      setContent('');
      setImage(null);
      setShowTableEditor(false);
      setTableRows([['振り分け', '仕様 / 内容', '備考', '入力...'], ['', '', '', ''], ['', '', '', '']]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await fetchNotes();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    if (!confirm('削除しますか？')) return;
    try {
      const res = await fetch(`/api/notes?id=${id}`, { method: 'DELETE' });
      if (res.ok) setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err) {
      console.error(err);
    }
  };

  const safeNotes = Array.isArray(notes) ? notes : [];

  return (
    <main className="max-w-2xl mx-auto px-4 py-8 min-h-screen text-gray-800 bg-white">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">LogMemo</h1>
        <p className="text-xs text-gray-500 mt-0.5">現場・業務メモ ＆ AIタスク抽出ハブ</p>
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
              isListening ? 'bg-red-500 text-white border-red-600 animate-pulse' : 'bg-white border-gray-200 text-gray-500 hover:text-gray-700 hover:bg-gray-50'
            }`}
          >
            <span className="text-xs">{isListening ? '🔴' : '🎤'}</span>
          </button>
        </div>

        {/* 表エディタ */}
        {showTableEditor && (
          <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
            <div className="flex items-center justify-between text-xs text-gray-600 font-medium">
              <span>📊 テーブル入力</span>
              <button type="button" onClick={() => setShowTableEditor(false)} className="text-gray-400 hover:text-gray-600">✕ 閉じる</button>
            </div>
            <div className="flex gap-2 mb-2">
              <button type="button" onClick={addTableRow} className="px-2 py-1 text-[11px] bg-white border border-gray-300 rounded hover:bg-gray-100">行＋</button>
              <button type="button" onClick={removeTableRow} className="px-2 py-1 text-[11px] bg-white border border-gray-300 rounded hover:bg-gray-100">行－</button>
              <button type="button" onClick={addTableCol} className="px-2 py-1 text-[11px] bg-white border border-gray-300 rounded hover:bg-gray-100 ml-4">列＋</button>
              <button type="button" onClick={removeTableCol} className="px-2 py-1 text-[11px] bg-white border border-gray-300 rounded hover:bg-gray-100">列－</button>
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
                            className={`w-full p-1 outline-none text-xs ${rIdx === 0 ? 'font-semibold bg-gray-50 text-gray-700' : 'text-gray-800'}`}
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

        {/* 手書き・スタンプキャンバス */}
        {showCanvas && (
          <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
            <div className="flex items-center justify-between text-xs text-gray-600 font-medium">
              <span>✍️ 手描きメモ / スタンプ</span>
              <button type="button" onClick={() => setShowCanvas(false)} className="text-gray-400 hover:text-gray-600">✕ 閉じる</button>
            </div>
            <div className="flex gap-2 mb-2 items-center flex-wrap">
              <button type="button" onClick={() => { setStampMode(null); setBrushColor('#000000'); }} className={`px-2 py-1 text-[11px] rounded border ${!stampMode && brushColor==='#000000' ? 'bg-black text-white' : 'bg-white'}`}>黒ペン</button>
              <button type="button" onClick={() => { setStampMode(null); setBrushColor('#ef4444'); }} className={`px-2 py-1 text-[11px] rounded border ${!stampMode && brushColor==='#ef4444' ? 'bg-red-500 text-white' : 'bg-white'}`}>赤ペン</button>
              <button type="button" onClick={() => setStampMode('✅')} className={`px-2 py-1 text-[11px] rounded border ${stampMode==='✅' ? 'bg-blue-100 border-blue-400' : 'bg-white'}`}>✅</button>
              <button type="button" onClick={() => setStampMode('❌')} className={`px-2 py-1 text-[11px] rounded border ${stampMode==='❌' ? 'bg-blue-100 border-blue-400' : 'bg-white'}`}>❌</button>
              <button type="button" onClick={() => setStampMode('⚠️')} className={`px-2 py-1 text-[11px] rounded border ${stampMode==='⚠️' ? 'bg-blue-100 border-blue-400' : 'bg-white'}`}>⚠️</button>
              <div className="flex-grow"></div>
              <button type="button" onClick={clearCanvas} className="px-2 py-1 text-[11px] text-gray-500 hover:text-red-500">クリア</button>
            </div>
            <canvas
              ref={canvasRef}
              width={500}
              height={300}
              className="w-full bg-white border border-gray-300 rounded cursor-crosshair touch-none"
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={stopDrawing}
              onMouseOut={stopDrawing}
              onTouchStart={startDrawing}
              onTouchMove={draw}
              onTouchEnd={stopDrawing}
              onClick={handleCanvasClick}
            />
            <button type="button" onClick={saveCanvasAsImage} className="w-full mt-2 py-1.5 text-xs bg-blue-100 text-blue-700 font-medium rounded hover:bg-blue-200">
              画像を添付に確定する
            </button>
          </div>
        )}

        {image && !showCanvas && (
          <div className="relative inline-block mt-2">
            <img src={image} alt="プレビュー" className="h-20 w-auto rounded-lg border border-gray-200 object-cover" />
            <button type="button" onClick={() => { setImage(null); if (fileInputRef.current) fileInputRef.current.value = ''; }} className="absolute -top-1.5 -right-1.5 bg-gray-700 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px] hover:bg-black">✕</button>
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2">
            <label className="cursor-pointer text-xs px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 flex items-center gap-1 transition shadow-2xs">
              <span>📷 写真</span>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
            </label>
            <button type="button" onClick={() => { setShowCanvas(true); setShowTableEditor(false); }} className="text-xs px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 flex items-center gap-1 transition shadow-2xs">
              <span>✍️ 描画</span>
            </button>
            <button type="button" onClick={() => { setShowTableEditor(!showTableEditor); setShowCanvas(false); }} className={`text-xs px-2.5 py-1.5 rounded-lg border flex items-center gap-1 transition shadow-2xs ${showTableEditor ? 'border-blue-400 bg-blue-50 text-blue-700' : 'border-gray-200 bg-white hover:bg-gray-50 text-gray-700'}`}>
              <span>📊 表入力</span>
            </button>
          </div>
          <button type="submit" disabled={loading || (!content.trim() && !image && !showTableEditor)} className="px-4 py-1.5 text-sm font-semibold rounded-lg bg-[#537cf4] text-white hover:bg-[#436ce0] disabled:opacity-40 transition shadow-sm">
            {loading ? '保存中...' : 'メモ保存'}
          </button>
        </div>
      </form>

      <TodoistPanel />

      <section className="mt-8 space-y-4">
        <div className="flex items-center justify-between text-xs text-gray-400">
          <span className="font-medium text-gray-500">直近のメモ履歴</span>
        </div>

        {fetching ? (
          <div className="text-center py-8 text-xs text-gray-400">読み込み中...</div>
        ) : (
          <div className="space-y-3">
            {safeNotes.map((note) => {
              const tableData = parseTableData(note.content || note.csv_data || '');
              return (
                <div key={note.id} className="p-4 bg-white rounded-xl border border-gray-200/90 shadow-2xs space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-2 w-full">
                      {note.content && !tableData && <p className="text-sm whitespace-pre-wrap leading-relaxed text-gray-800">{note.content}</p>}
                      {tableData && (
                        <div className="space-y-1.5">
                          {note.content && note.csv_data && <p className="text-sm font-medium text-gray-800">{note.content}</p>}
                          <div className="overflow-x-auto">
                            <table className="w-full border-collapse border border-gray-300 text-xs">
                              <thead><tr>{tableData[0].map((th, i) => <th key={i} className="border border-gray-300 bg-gray-50/80 p-2 text-left font-semibold text-gray-700">{th}</th>)}</tr></thead>
                              <tbody>{tableData.slice(1).map((row, rIdx) => <tr key={rIdx}>{row.map((td, cIdx) => <td key={cIdx} className="border border-gray-300 p-2 text-gray-800">{td}</td>)}</tr>)}</tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                    <button onClick={() => handleDeleteNote(note.id)} className="text-xs text-gray-300 hover:text-rose-500 shrink-0 p-1" title="削除">🗑️</button>
                  </div>
                  {/* 画像URLが supabase の private バケットなどで読み込めない場合を考慮し、通常表示 */}
                  {note.image_url && (
                    <div className="pt-1">
                      <img src={note.image_url} alt="添付画像" className="max-h-48 rounded-lg border border-gray-200 object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                    </div>
                  )}
                  <div className="text-[11px] text-gray-400">{new Date(note.created_at).toLocaleString('ja-JP')}</div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}