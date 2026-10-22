'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { ActiveShape, CUSTOM_ICONS } from './canvas/constants';
import { applyLineDash, renderShape } from './canvas/drawUtils';
import EmojiPickerModal from './canvas/EmojiPickerModal';

interface Props {
  baseImage?: string | null;
  onSave: (dataUrl: string) => void;
  onCancel: () => void;
}

export default function CanvasEditor({ baseImage, onSave, onCancel }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ctx, setCtx] = useState<CanvasRenderingContext2D | null>(null);

  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<
    'pen' | 'line' | 'arrow' | 'rect' | 'circle' | 'triangle' | 'cross' | 'cloud' | 'hatch' | 'stamp' | 'text'
  >('pen');

  const [lineStyle, setLineStyle] = useState<'solid' | 'dashed' | 'dotted'>('solid');
  const [arrowStyle, setArrowStyle] = useState<'single' | 'double' | 'dimension'>('single');
  const [hatchType, setHatchType] = useState<'diagonal' | 'cross' | 'dots'>('diagonal');
  const [color, setColor] = useState('#ef4444');
  const [lineWidth, setLineWidth] = useState(3);

  const [selectedStamp, setSelectedStamp] = useState<{ type: 'emoji' | 'icon'; val: string }>({
    type: 'icon',
    val: 'cone',
  });
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  const [history, setHistory] = useState<ImageData[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });

  const [activeShape, setActiveShape] = useState<ActiveShape | null>(null);
  const [isDraggingShape, setIsDraggingShape] = useState(false);
  const [dragOffsetStart, setDragOffsetStart] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return;
    setCtx(context);

    canvas.width = 800;
    canvas.height = 600;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);

    if (baseImage) {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        const dx = (canvas.width - w) / 2;
        const dy = (canvas.height - h) / 2;
        context.drawImage(img, dx, dy, w, h);
        saveHistoryState(context, canvas);
      };
      img.src = baseImage;
    } else {
      saveHistoryState(context, canvas);
    }
  }, [baseImage]);

  const saveHistoryState = (context: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
    const imgData = context.getImageData(0, 0, canvas.width, canvas.height);
    setHistory((prev) => [...prev, imgData]);
  };

  const undo = () => {
    if (activeShape) {
      cancelActiveShape();
      return;
    }
    if (history.length <= 1) return;
    const newHistory = [...history];
    newHistory.pop();
    const prevData = newHistory[newHistory.length - 1];
    ctx?.putImageData(prevData, 0, 0);
    setHistory(newHistory);
  };

  const getCoords = (e: any) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const handlePointerDown = (e: any) => {
    if (activeShape) return;
    const { x, y } = getCoords(e);

    if (mode === 'text') {
      setActiveShape({
        type: 'text',
        color,
        lineWidth,
        lineStyle: 'solid',
        arrowStyle: 'single',
        hatchType: 'diagonal',
        rotation: 0,
        textData: { text: 'メモ入力', fontSize: 32 },
        x0: x,
        y0: y,
        x1: x,
        y1: y,
      });
      return;
    }

    if (mode === 'stamp') {
      const size = selectedStamp.type === 'icon' ? 70 : 50;
      setActiveShape({
        type: 'stamp',
        color,
        lineWidth,
        lineStyle: 'solid',
        arrowStyle: 'single',
        hatchType: 'diagonal',
        rotation: 0,
        stampData: { type: selectedStamp.type, val: selectedStamp.val, size },
        x0: x,
        y0: y,
        x1: x,
        y1: y,
      });
      return;
    }

    setIsDrawing(true);
    setStartPos({ x, y });
    if (mode === 'pen') {
      if (!ctx) return;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      applyLineDash(ctx, lineStyle, lineWidth);
    }
  };

  const handlePointerMove = (e: any) => {
    if (!isDrawing || !ctx || !canvasRef.current) return;
    e.preventDefault();
    const { x, y } = getCoords(e);

    if (mode === 'pen') {
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      const last = history[history.length - 1];
      if (last) ctx.putImageData(last, 0, 0);

      const previewShape: ActiveShape = {
        type: mode,
        color,
        lineWidth,
        lineStyle,
        arrowStyle,
        hatchType,
        rotation: 0,
        x0: startPos.x,
        y0: startPos.y,
        x1: x,
        y1: y,
      };
      renderShape(ctx, previewShape);
    }
  };

  const handlePointerUp = (e: any) => {
    if (!isDrawing || !ctx || !canvasRef.current) return;
    setIsDrawing(false);
    const { x, y } = getCoords(e);

    if (mode === 'pen') {
      ctx.closePath();
      saveHistoryState(ctx, canvasRef.current);
    } else {
      if (Math.abs(x - startPos.x) < 5 && Math.abs(y - startPos.y) < 5) {
        const last = history[history.length - 1];
        if (last) ctx.putImageData(last, 0, 0);
        return;
      }

      const newShape: ActiveShape = {
        type: mode,
        color,
        lineWidth,
        lineStyle,
        arrowStyle,
        hatchType,
        rotation: 0,
        x0: startPos.x,
        y0: startPos.y,
        x1: x,
        y1: y,
      };

      setActiveShape(newShape);
      const last = history[history.length - 1];
      if (last) ctx.putImageData(last, 0, 0);
      renderShape(ctx, newShape);
    }
  };

  const handleActiveShapeDragStart = (e: any) => {
    e.stopPropagation();
    setIsDraggingShape(true);
    const { x, y } = getCoords(e);
    setDragOffsetStart({ x, y });
  };

  const handleActiveShapeDragMove = (e: any) => {
    if (!isDraggingShape || !activeShape || !ctx) return;
    e.preventDefault();
    const { x, y } = getCoords(e);
    const dx = x - dragOffsetStart.x;
    const dy = y - dragOffsetStart.y;

    const updatedShape: ActiveShape = {
      ...activeShape,
      x0: activeShape.x0 + dx,
      y0: activeShape.y0 + dy,
      x1: activeShape.x1 + dx,
      y1: activeShape.y1 + dy,
    };

    setActiveShape(updatedShape);
    setDragOffsetStart({ x, y });

    if (updatedShape.type !== 'stamp' && updatedShape.type !== 'text') {
      const last = history[history.length - 1];
      if (last) ctx.putImageData(last, 0, 0);
      renderShape(ctx, updatedShape);
    }
  };

  const handleActiveShapeDragEnd = () => {
    setIsDraggingShape(false);
  };

  const commitActiveShape = () => {
    if (!activeShape || !ctx || !canvasRef.current) return;

    if (activeShape.type === 'text' && activeShape.textData) {
      const { text, fontSize } = activeShape.textData;
      ctx.save();
      ctx.translate(activeShape.x0, activeShape.y0);
      ctx.rotate((activeShape.rotation * Math.PI) / 180);

      ctx.font = `bold ${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const outlineColor = activeShape.color.toLowerCase() === '#ffffff' ? '#000000' : '#ffffff';
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = Math.max(3, fontSize / 7);
      ctx.lineJoin = 'round';
      ctx.strokeText(text, 0, 0);

      ctx.fillStyle = activeShape.color;
      ctx.fillText(text, 0, 0);
      ctx.restore();

      saveHistoryState(ctx, canvasRef.current);
      setActiveShape(null);
      return;
    }

    if (activeShape.type === 'stamp' && activeShape.stampData) {
      const stamp = activeShape.stampData;
      if (stamp.type === 'emoji') {
        ctx.save();
        ctx.translate(activeShape.x0, activeShape.y0);
        ctx.rotate((activeShape.rotation * Math.PI) / 180);

        ctx.font = `${stamp.size}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(stamp.val, 0, 0);
        ctx.restore();

        saveHistoryState(ctx, canvasRef.current);
        setActiveShape(null);
      } else {
        const iconDef = CUSTOM_ICONS[stamp.val];
        if (!iconDef) return;
        const svgBlob = new Blob([iconDef.svg], { type: 'image/svg+xml;charset=utf-8' });
        const URL = window.URL || window.webkitURL || window;
        const blobURL = URL.createObjectURL(svgBlob);
        const img = new Image();
        img.onload = () => {
          ctx.save();
          ctx.translate(activeShape.x0, activeShape.y0);
          ctx.rotate((activeShape.rotation * Math.PI) / 180);
          const half = stamp.size / 2;
          ctx.drawImage(img, -half, -half, stamp.size, stamp.size);
          ctx.restore();

          URL.revokeObjectURL(blobURL);
          saveHistoryState(ctx, canvasRef.current!);
          setActiveShape(null);
        };
        img.src = blobURL;
      }
      return;
    }

    const last = history[history.length - 1];
    if (last) ctx.putImageData(last, 0, 0);
    renderShape(ctx, activeShape);
    saveHistoryState(ctx, canvasRef.current);
    setActiveShape(null);
  };

  const cancelActiveShape = () => {
    if (!ctx) return;
    const last = history[history.length - 1];
    if (last) ctx.putImageData(last, 0, 0);
    setActiveShape(null);
  };

  const handleSave = () => {
    if (activeShape) commitActiveShape();
    if (canvasRef.current) onSave(canvasRef.current.toDataURL('image/png'));
  };

  const getBounds = () => {
    if (!activeShape) return null;
    if (activeShape.type === 'stamp' && activeShape.stampData) {
      const s = activeShape.stampData.size;
      return { left: activeShape.x0 - s / 2, top: activeShape.y0 - s / 2, width: s, height: s };
    }
    const minX = Math.min(activeShape.x0, activeShape.x1);
    const minY = Math.min(activeShape.y0, activeShape.y1);
    const maxX = Math.max(activeShape.x0, activeShape.x1);
    const maxY = Math.max(activeShape.y0, activeShape.y1);
    const pad = Math.max(12, activeShape.lineWidth * 2);
    return {
      left: minX - pad,
      top: minY - pad,
      width: Math.max(24, maxX - minX + pad * 2),
      height: Math.max(24, maxY - minY + pad * 2),
    };
  };

  const bounds = getBounds();

  return (
    <div className="fixed inset-0 z-50 bg-gray-950 text-white flex flex-col font-sans select-none">
      {/* ツールバー最上部 */}
      <div className="p-2.5 bg-gray-900 border-b border-gray-800 flex flex-wrap items-center gap-2.5 shadow-md">
        <button onClick={onCancel} className="px-3 py-1 bg-gray-800 rounded text-xs hover:bg-gray-700">✕ 閉じる</button>
        <button onClick={undo} disabled={history.length <= 1 && !activeShape} className="px-3 py-1 bg-gray-800 rounded text-xs hover:bg-gray-700 disabled:opacity-40">
          ↩️ 戻す
        </button>

        <div className="flex items-center gap-2 text-xs bg-gray-800 px-2 py-1 rounded">
          <span>🔍 ズーム:</span>
          <input type="range" min="0.5" max="2.5" step="0.1" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-20" />
          <span className="w-7 text-right">{Math.round(zoom * 100)}%</span>
        </div>

        <div className="flex-grow"></div>
        <button onClick={handleSave} className="px-4 py-1.5 bg-blue-600 text-white font-bold text-xs rounded-lg shadow hover:bg-blue-500">
          ✅ 画像を確定
        </button>
      </div>

      {/* 描画ツール選択バー */}
      <div className="p-2 bg-gray-900 flex flex-wrap items-center gap-2 border-b border-gray-800 text-xs">
        <select
          value={mode}
          onChange={(e: any) => {
            if (activeShape) commitActiveShape();
            setMode(e.target.value);
            if (e.target.value === 'stamp') setShowEmojiPicker(true);
          }}
          className="bg-gray-800 text-xs px-2 py-1.5 rounded outline-none border border-gray-700"
        >
          <option value="pen">✏️ ペン</option>
          <option value="text">🔤 文字入力</option>
          <option value="line">📏 直線</option>
          <option value="arrow">↗️ 矢印</option>
          <option value="rect">🔲 四角形</option>
          <option value="circle">⭕ 丸</option>
          <option value="triangle">🔺 三角形</option>
          <option value="cross">❌ バツ</option>
          <option value="cloud">☁️ 雲マーク</option>
          <option value="hatch">🏁 ハッチング</option>
          <option value="stamp">💮 スタンプ・イラスト</option>
        </select>

        {mode !== 'stamp' && mode !== 'hatch' && mode !== 'text' && (
          <select
            value={lineStyle}
            onChange={(e: any) => setLineStyle(e.target.value)}
            className="bg-gray-800 text-xs px-2 py-1.5 rounded outline-none border border-gray-700"
          >
            <option value="solid">実線 ――</option>
            <option value="dashed">破線 ╌╌</option>
            <option value="dotted">点線 ┈┈</option>
          </select>
        )}

        {mode === 'arrow' && (
          <select
            value={arrowStyle}
            onChange={(e: any) => setArrowStyle(e.target.value)}
            className="bg-gray-800 text-xs px-2 py-1.5 rounded outline-none border border-gray-700"
          >
            <option value="single">片矢印 ➡️</option>
            <option value="double">両矢印 ↔️</option>
            <option value="dimension">寸法線 |⟷|</option>
          </select>
        )}

        {mode === 'hatch' && (
          <select
            value={hatchType}
            onChange={(e: any) => setHatchType(e.target.value)}
            className="bg-gray-800 text-xs px-2 py-1.5 rounded outline-none border border-gray-700"
          >
            <option value="diagonal">斜線（45°）</option>
            <option value="cross">クロス（格子）</option>
            <option value="dots">ドット（点）</option>
          </select>
        )}

        {mode === 'stamp' && (
          <button
            type="button"
            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
            className="px-2.5 py-1.5 bg-blue-600/80 rounded border border-blue-400 flex items-center gap-1.5 text-xs font-medium"
          >
            <span>選択中:</span>
            {selectedStamp.type === 'icon' ? (
              <span className="w-4 h-4 inline-block" dangerouslySetInnerHTML={{ __html: CUSTOM_ICONS[selectedStamp.val]?.svg || '' }} />
            ) : (
              <span>{selectedStamp.val}</span>
            )}
            <span>▼</span>
          </button>
        )}

        {mode !== 'stamp' && mode !== 'text' && (
          <div className="flex items-center gap-1.5 bg-gray-800 px-2 py-1 rounded">
            <span>太さ:</span>
            <input type="range" min="1" max="18" value={lineWidth} onChange={(e) => setLineWidth(Number(e.target.value))} className="w-16" />
          </div>
        )}

        <div className="flex gap-1.5 ml-auto">
          {['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#000000', '#ffffff'].map((c) => (
            <button
              key={c}
              onClick={() => {
                setColor(c);
                if (activeShape) setActiveShape({ ...activeShape, color: c });
              }}
              className={`w-5 h-5 rounded-full border ${color === c ? 'border-white scale-110' : 'border-transparent'}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      <EmojiPickerModal
        isOpen={showEmojiPicker}
        onClose={() => setShowEmojiPicker(false)}
        onSelect={(stamp) => {
          setSelectedStamp(stamp);
          setShowEmojiPicker(false);
          setMode('stamp');
        }}
      />

      {/* 仮配置操作バー */}
      {activeShape && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 bg-gray-900/95 border border-blue-500/80 text-white px-4 py-2 rounded-xl shadow-2xl flex flex-wrap items-center gap-3 z-30 animate-in fade-in max-w-[95vw]">
          {activeShape.type === 'text' && activeShape.textData && (
            <input
              type="text"
              value={activeShape.textData.text}
              placeholder="文字を入力..."
              onChange={(e) =>
                setActiveShape({
                  ...activeShape,
                  textData: { ...activeShape.textData!, text: e.target.value },
                })
              }
              className="bg-gray-800 border border-gray-600 rounded px-2 py-1 text-xs text-white outline-none focus:border-blue-400 w-32 sm:w-44"
            />
          )}

          {activeShape.type === 'text' && activeShape.textData && (
            <div className="flex items-center gap-1.5 text-xs text-gray-300">
              <span>サイズ:</span>
              <input
                type="range"
                min="16"
                max="96"
                value={activeShape.textData.fontSize}
                onChange={(e) =>
                  setActiveShape({
                    ...activeShape,
                    textData: { ...activeShape.textData!, fontSize: Number(e.target.value) },
                  })
                }
                className="w-16"
              />
            </div>
          )}

          {activeShape.type === 'stamp' && activeShape.stampData && (
            <div className="flex items-center gap-1.5 text-xs text-gray-300">
              <span>サイズ:</span>
              <input
                type="range"
                min="20"
                max="180"
                value={activeShape.stampData.size}
                onChange={(e) =>
                  setActiveShape({
                    ...activeShape,
                    stampData: { ...activeShape.stampData!, size: Number(e.target.value) },
                  })
                }
                className="w-16"
              />
            </div>
          )}

          {(activeShape.type === 'text' || activeShape.type === 'stamp') && (
            <div className="flex items-center gap-1.5 text-xs text-gray-300 border-l border-gray-700 pl-2">
              <span>🔄 角度:</span>
              <input
                type="range"
                min="-180"
                max="180"
                step="5"
                value={activeShape.rotation}
                onChange={(e) =>
                  setActiveShape({
                    ...activeShape,
                    rotation: Number(e.target.value),
                  })
                }
                className="w-20"
              />
              <span className="w-8 text-[11px] text-right font-mono">{activeShape.rotation}°</span>
              {activeShape.rotation !== 0 && (
                <button
                  type="button"
                  onClick={() => setActiveShape({ ...activeShape, rotation: 0 })}
                  className="text-[10px] bg-gray-800 hover:bg-gray-700 px-1.5 py-0.5 rounded text-gray-400 hover:text-white"
                >
                  0°
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5 ml-auto">
            <button onClick={commitActiveShape} className="px-3 py-1 bg-blue-600 text-white font-bold text-xs rounded shadow hover:bg-blue-500 transition">
              ✅ 確定
            </button>
            <button onClick={cancelActiveShape} className="px-2 py-1 bg-rose-600 text-xs rounded hover:bg-rose-700 transition">
              取消
            </button>
          </div>
        </div>
      )}

      {/* メイン描画キャンバスエリア */}
      <div className="flex-grow overflow-auto bg-gray-950 flex items-center justify-center relative touch-none">
        <div
          style={{
            position: 'relative',
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
            boxShadow: '0 0 30px rgba(0,0,0,0.8)',
          }}
        >
          <canvas
            ref={canvasRef}
            className={`bg-white touch-none ${
              (mode === 'stamp' || mode === 'text') && !activeShape ? 'cursor-crosshair' : 'cursor-default'
            }`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
          />

          {activeShape && activeShape.type === 'text' && activeShape.textData && (
            <div
              className="absolute cursor-move select-none flex items-center justify-center p-1.5 border-2 border-dashed border-blue-400 bg-blue-500/10 rounded shadow-sm"
              style={{
                left: activeShape.x0,
                top: activeShape.y0,
                transform: `translate(-50%, -50%) rotate(${activeShape.rotation}deg)`,
                touchAction: 'none',
              }}
              onPointerDown={handleActiveShapeDragStart}
              onPointerMove={handleActiveShapeDragMove}
              onPointerUp={handleActiveShapeDragEnd}
            >
              <span
                style={{
                  fontSize: `${activeShape.textData.fontSize}px`,
                  fontWeight: 'bold',
                  color: activeShape.color,
                  WebkitTextStroke: `${Math.max(2, activeShape.textData.fontSize / 7)}px ${
                    activeShape.color.toLowerCase() === '#ffffff' ? '#000000' : '#ffffff'
                  }`,
                  paintOrder: 'stroke fill',
                  whiteSpace: 'nowrap',
                  lineHeight: 1,
                }}
              >
                {activeShape.textData.text || '文字入力'}
              </span>
            </div>
          )}

          {activeShape && activeShape.type === 'stamp' && activeShape.stampData && (
            <div
              className="absolute cursor-move select-none flex items-center justify-center border-2 border-dashed border-blue-400 bg-blue-500/10 rounded-sm"
              style={{
                left: activeShape.x0,
                top: activeShape.y0,
                width: activeShape.stampData.size,
                height: activeShape.stampData.size,
                transform: `translate(-50%, -50%) rotate(${activeShape.rotation}deg)`,
                touchAction: 'none',
              }}
              onPointerDown={handleActiveShapeDragStart}
              onPointerMove={handleActiveShapeDragMove}
              onPointerUp={handleActiveShapeDragEnd}
            >
              {activeShape.stampData.type === 'icon' ? (
                <div
                  className="w-full h-full drop-shadow-md pointer-events-none"
                  dangerouslySetInnerHTML={{ __html: CUSTOM_ICONS[activeShape.stampData.val]?.svg || '' }}
                />
              ) : (
                <div
                  className="text-center drop-shadow-md select-none pointer-events-none"
                  style={{ fontSize: `${activeShape.stampData.size * 0.8}px` }}
                >
                  {activeShape.stampData.val}
                </div>
              )}
            </div>
          )}

          {activeShape && activeShape.type !== 'stamp' && activeShape.type !== 'text' && bounds && (
            <div
              className="absolute cursor-move border-2 border-dashed border-blue-500 bg-blue-500/10 rounded-sm"
              style={{
                left: bounds.left,
                top: bounds.top,
                width: bounds.width,
                height: bounds.height,
                touchAction: 'none',
              }}
              onPointerDown={handleActiveShapeDragStart}
              onPointerMove={handleActiveShapeDragMove}
              onPointerUp={handleActiveShapeDragEnd}
            />
          )}
        </div>
      </div>
    </div>
  );
}