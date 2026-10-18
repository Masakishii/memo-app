'use client';

import React, { useRef, useState, useEffect } from 'react';

interface DrawingCanvasProps {
  initialImage?: string | null;
  onSave: (imageUrl: string) => void;
  onCancel: () => void;
}

type ToolMode = 'pen' | 'stamp';
type StampType = 'cloud' | 'hatch' | 'arrow' | 'circle' | 'cross' | 'triangle' | 'diamond';

interface ActiveStamp {
  type: StampType;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export default function DrawingCanvas({
  initialImage,
  onSave,
  onCancel,
}: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [context, setContext] = useState<CanvasRenderingContext2D | null>(null);

  const [mode, setMode] = useState<ToolMode>('pen');
  const [selectedStamp, setSelectedStamp] = useState<StampType>('cloud');
  const [strokeColor, setStrokeColor] = useState<string>('#ef4444');

  const [isDrawing, setIsDrawing] = useState(false);
  const [activeStamp, setActiveStamp] = useState<ActiveStamp | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);

  // 1つ戻る（Undo）用履歴スタック
  const [history, setHistory] = useState<ImageData[]>([]);

  // 履歴に現在の状態を保存
  const pushHistory = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
    try {
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      setHistory((prev) => [...prev.slice(-15), data]); // 最大15件
    } catch (e) {
      console.warn('History push error:', e);
    }
  };

  // 1つ戻る（Undo）
  const handleUndo = () => {
    if (!context || !canvasRef.current || history.length === 0) return;
    setActiveStamp(null);
    const newHistory = [...history];
    const previousState = newHistory.pop();
    if (previousState) {
      context.putImageData(previousState, 0, 0);
      setHistory(newHistory);
    }
  };

  // キャンバス初期化ヘルパー
  const initCanvasWithImage = (imgSrc: string | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const container = canvas.parentElement;
    if (!container) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;

    if (imgSrc) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const targetWidth = container.clientWidth;
        const aspect = img.height / img.width;
        const targetHeight = Math.max(220, Math.min(targetWidth * aspect, window.innerHeight * 0.65));

        canvas.width = targetWidth;
        canvas.height = targetHeight;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        setContext(ctx);
        setHistory([]);
      };
      img.src = imgSrc;
    } else {
      canvas.width = container.clientWidth;
      canvas.height = 340;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      setContext(ctx);
      setHistory([]);
    }
  };

  useEffect(() => {
    initCanvasWithImage(initialImage || null);
  }, [initialImage]);

  // 画像ファイル読み込み（キャンバス内から直接選択）
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      initCanvasWithImage(reader.result as string);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const getCoordinates = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  // --- スタンプ描画（正規化＋外膨らみベジェ曲線） ---
  const renderStamp = (ctx: CanvasRenderingContext2D, stamp: ActiveStamp) => {
    ctx.save();
    ctx.strokeStyle = stamp.color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // どの方向にドラッグしても左上基準・正の寸法に正規化
    const left = Math.min(stamp.x, stamp.x + stamp.width);
    const top = Math.min(stamp.y, stamp.y + stamp.height);
    const width = Math.max(10, Math.abs(stamp.width));
    const height = Math.max(10, Math.abs(stamp.height));

    switch (stamp.type) {
      case 'cloud': {
        // ベジェ曲線による外向き膨らみ保証型 雲マーク
        ctx.beginPath();
        const step = 26;
        const nx = Math.max(1, Math.round(width / step));
        const ny = Math.max(1, Math.round(height / step));
        const stepX = width / nx;
        const stepY = height / ny;
        const bulge = Math.min(step * 0.45, 14);

        // 始点（左上）
        ctx.moveTo(left, top);

        // 上辺（左 -> 右）
        for (let i = 0; i < nx; i++) {
          const x1 = left + i * stepX;
          const x2 = left + (i + 1) * stepX;
          ctx.quadraticCurveTo((x1 + x2) / 2, top - bulge, x2, top);
        }
        // 右辺（上 -> 下）
        for (let i = 0; i < ny; i++) {
          const y1 = top + i * stepY;
          const y2 = top + (i + 1) * stepY;
          ctx.quadraticCurveTo(left + width + bulge, (y1 + y2) / 2, left + width, y2);
        }
        // 下辺（右 -> 左）
        for (let i = 0; i < nx; i++) {
          const x1 = left + width - i * stepX;
          const x2 = left + width - (i + 1) * stepX;
          ctx.quadraticCurveTo((x1 + x2) / 2, top + height + bulge, x2, top + height);
        }
        // 左辺（下 -> 上）
        for (let i = 0; i < ny; i++) {
          const y1 = top + height - i * stepY;
          const y2 = top + height - (i + 1) * stepY;
          ctx.quadraticCurveTo(left - bulge, (y1 + y2) / 2, left, y2);
        }

        ctx.closePath();
        ctx.stroke();
        break;
      }
      case 'hatch': {
        ctx.beginPath();
        ctx.rect(left, top, width, height);
        ctx.stroke();

        ctx.save();
        ctx.clip();
        ctx.lineWidth = 1.5;
        const spacing = 14;
        for (let offset = -height; offset < width + height; offset += spacing) {
          ctx.moveTo(left + offset, top);
          ctx.lineTo(left + offset + height, top + height);
        }
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'arrow': {
        const fromX = stamp.x;
        const fromY = stamp.y;
        const toX = stamp.x + stamp.width;
        const toY = stamp.y + stamp.height;
        const angle = Math.atan2(toY - fromY, toX - fromX);
        const headlen = Math.min(22, Math.hypot(toX - fromX, toY - fromY) * 0.35);

        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(toX, toY);
        ctx.lineTo(toX - headlen * Math.cos(angle - Math.PI / 6), toY - headlen * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(toX, toY);
        ctx.lineTo(toX - headlen * Math.cos(angle + Math.PI / 6), toY - headlen * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
        break;
      }
      case 'circle': {
        ctx.beginPath();
        ctx.ellipse(left + width / 2, top + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'cross': {
        ctx.beginPath();
        ctx.moveTo(left, top);
        ctx.lineTo(left + width, top + height);
        ctx.moveTo(left + width, top);
        ctx.lineTo(left, top + height);
        ctx.stroke();
        break;
      }
      case 'triangle': {
        ctx.beginPath();
        ctx.moveTo(left + width / 2, top);
        ctx.lineTo(left + width, top + height);
        ctx.lineTo(left, top + height);
        ctx.closePath();
        ctx.stroke();
        break;
      }
      case 'diamond': {
        ctx.beginPath();
        ctx.moveTo(left + width / 2, top);
        ctx.lineTo(left + width, top + height / 2);
        ctx.lineTo(left + width / 2, top + height);
        ctx.lineTo(left, top + height / 2);
        ctx.closePath();
        ctx.stroke();
        break;
      }
    }
    ctx.restore();
  };

  const commitStamp = () => {
    if (!context || !canvasRef.current || !activeStamp) return;
    pushHistory(context, canvasRef.current);
    renderStamp(context, activeStamp);
    setActiveStamp(null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = getCoordinates(e);

    if (mode === 'pen') {
      if (activeStamp) commitStamp();
      if (!context || !canvasRef.current) return;
      pushHistory(context, canvasRef.current);
      context.beginPath();
      context.strokeStyle = strokeColor;
      context.lineWidth = 3;
      context.moveTo(coords.x, coords.y);
      setIsDrawing(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    } else {
      if (activeStamp) commitStamp();
      setActiveStamp({
        type: selectedStamp,
        x: coords.x,
        y: coords.y,
        width: 10,
        height: 10,
        color: strokeColor,
      });
      setIsResizing(true);
      setDragStart(coords);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = getCoordinates(e);

    if (mode === 'pen' && isDrawing && context) {
      context.lineTo(coords.x, coords.y);
      context.stroke();
    } else if (mode === 'stamp' && isResizing && activeStamp && dragStart) {
      setActiveStamp({
        ...activeStamp,
        width: coords.x - dragStart.x,
        height: coords.y - dragStart.y,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode === 'pen') {
      if (!context) return;
      context.closePath();
      setIsDrawing(false);
      e.currentTarget.releasePointerCapture(e.pointerId);
    } else if (mode === 'stamp') {
      setIsResizing(false);
      setDragStart(null);
      e.currentTarget.releasePointerCapture(e.pointerId);

      if (activeStamp && Math.abs(activeStamp.width) < 15 && Math.abs(activeStamp.height) < 15) {
        setActiveStamp({
          ...activeStamp,
          width: 80,
          height: 60,
        });
      }
    }
  };

  const handleSave = () => {
    if (!canvasRef.current) return;
    if (activeStamp) commitStamp();
    const dataUrl = canvasRef.current.toDataURL('image/png');
    onSave(dataUrl);
  };

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      {/* ツールバー */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              if (activeStamp) commitStamp();
              setMode('pen');
            }}
            className={`rounded px-2.5 py-1 text-xs font-medium transition ${
              mode === 'pen' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            ✏️ ペン
          </button>
          <button
            type="button"
            onClick={() => setMode('stamp')}
            className={`rounded px-2.5 py-1 text-xs font-medium transition ${
              mode === 'stamp' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            🏷️ スタンプ
          </button>

          {/* ↩ 1つ戻るボタン */}
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            className="flex items-center gap-1 rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-40"
            title="1つ戻る"
          >
            ↩ 戻る
          </button>
        </div>

        {/* 画像読み込み & カラーパレット */}
        <div className="flex items-center gap-2">
          {/* キャンバス内 画像読み込みボタン */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-100"
          >
            📁 画像を開く
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            className="hidden"
          />

          <div className="flex items-center gap-1">
            {[
              { label: '赤', color: '#ef4444' },
              { label: '青', color: '#2563eb' },
              { label: '黒', color: '#0f172a' },
            ].map((c) => (
              <button
                key={c.color}
                type="button"
                onClick={() => {
                  setStrokeColor(c.color);
                  if (activeStamp) setActiveStamp({ ...activeStamp, color: c.color });
                }}
                className={`h-5 w-5 rounded-full border border-slate-300 transition ${
                  strokeColor === c.color ? 'ring-2 ring-slate-400 ring-offset-1' : ''
                }`}
                style={{ backgroundColor: c.color }}
                title={c.label}
              />
            ))}
          </div>
        </div>
      </div>

      {/* スタンプ選択サブバー */}
      {mode === 'stamp' && (
        <div className="flex flex-wrap items-center gap-1 rounded bg-slate-50 p-1.5">
          <span className="text-[11px] font-semibold text-slate-400 px-1">図面・記号:</span>
          {[
            { id: 'cloud', label: '☁️ 雲マーク' },
            { id: 'hatch', label: '▦ 斜線' },
            { id: 'arrow', label: '➔ 矢印' },
            { id: 'circle', label: '〇 丸' },
            { id: 'cross', label: '✕ バツ' },
            { id: 'triangle', label: '△ 三角' },
            { id: 'diamond', label: '◇ 菱形' },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                if (activeStamp) commitStamp();
                setSelectedStamp(s.id as StampType);
              }}
              className={`rounded px-2 py-0.5 text-xs font-medium transition ${
                selectedStamp === s.id ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      {/* キャンバス */}
      <div className="relative w-full overflow-hidden rounded border border-slate-200 bg-white touch-none">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full cursor-crosshair touch-none"
        />

        {activeStamp && (
          <div
            className="pointer-events-none absolute border-2 border-dashed border-indigo-500 bg-indigo-50/20"
            style={{
              left: `${Math.min(activeStamp.x, activeStamp.x + activeStamp.width) / (canvasRef.current?.width || 1) * 100}%`,
              top: `${Math.min(activeStamp.y, activeStamp.y + activeStamp.height) / (canvasRef.current?.height || 1) * 100}%`,
              width: `${Math.abs(activeStamp.width) / (canvasRef.current?.width || 1) * 100}%`,
              height: `${Math.abs(activeStamp.height) / (canvasRef.current?.height || 1) * 100}%`,
            }}
          >
            <span className="absolute -top-5 left-0 rounded bg-indigo-600 px-1 py-0.2 text-[9px] text-white">
              配置中
            </span>
          </div>
        )}
      </div>

      {/* フッター操作部 */}
      <div className="flex items-center justify-between pt-1">
        <div>
          {activeStamp && (
            <button
              type="button"
              onClick={commitStamp}
              className="rounded bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700"
            >
              ✓ スタンプを確定
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
          >
            画像を添付
          </button>
        </div>
      </div>
    </div>
  );
}