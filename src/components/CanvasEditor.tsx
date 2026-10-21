'use client';

import { useState, useRef, useEffect } from 'react';

// 🌟 スタンプを大幅に追加（文字スタンプも可能）
const STAMP_GROUPS = [
  { label: '記号・強調', options: ['⭕', '❓', '❗', '🆗', '👀'] },
  { label: '矢印・方向', options: ['⬅️', '⬆️', '⬇️', '🔄', '↔️', '↕️'] },
  { label: '規制・保安', options: ['🛑', '⛔', '🚧', 'Aバリ', '単管', 'コーンバー'] },
  { label: '動物・人', options: ['🐱', '🦝', '🦊', '🧍', '🚶'] },
  { label: '自然・天気', options: ['🌳', '🌿', '🛣️', '🏞️', '☀️', '☁️', '☔', '❄️', '💨'] },
  { label: '建物・乗物', options: ['🏠', '🏗️', '🚗', '🚚'] },
  { label: '順番', options: ['①', '②', '③', '④', '⑤'] },
];

interface Props {
  baseImage?: string | null;
  onSave: (dataUrl: string) => void;
  onCancel: () => void;
}

export default function CanvasEditor({ baseImage, onSave, onCancel }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ctx, setCtx] = useState<CanvasRenderingContext2D | null>(null);

  const [zoom, setZoom] = useState(1);
  // 🌟 モードに triangle と cross を追加
  const [mode, setMode] = useState<'pen' | 'line' | 'arrow' | 'rect' | 'circle' | 'triangle' | 'cross' | 'stamp'>('pen');
  const [color, setColor] = useState('#ef4444');
  const [lineWidth, setLineWidth] = useState(3);
  const [stampText, setStampText] = useState('🛑');
  
  const [history, setHistory] = useState<ImageData[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });

  const [activeStamp, setActiveStamp] = useState<{text: string, x: number, y: number, size: number} | null>(null);
  const [isDraggingStamp, setIsDraggingStamp] = useState(false);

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
      y: (clientY - rect.top) * (canvas.height / rect.height)
    };
  };

  const handlePointerDown = (e: any) => {
    if (activeStamp) return;
    const { x, y } = getCoords(e);

    if (mode === 'stamp') {
      // テキストスタンプの場合は横長になるためデフォルトサイズを調整
      const size = stampText.length > 2 ? 30 : 60;
      setActiveStamp({ text: stampText, x, y, size });
      return;
    }

    setIsDrawing(true);
    setStartPos({ x, y });

    if (mode === 'pen') {
      ctx?.beginPath();
      ctx?.moveTo(x, y);
    }
  };

  const handlePointerMove = (e: any) => {
    if (!isDrawing || !ctx || !canvasRef.current) return;
    e.preventDefault();
    const { x, y } = getCoords(e);

    if (mode !== 'pen') {
      const lastState = history[history.length - 1];
      if (lastState) ctx.putImageData(lastState, 0, 0);
    }

    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    switch (mode) {
      case 'pen':
        ctx.lineTo(x, y);
        ctx.stroke();
        break;
      case 'line':
        ctx.beginPath();
        ctx.moveTo(startPos.x, startPos.y);
        ctx.lineTo(x, y);
        ctx.stroke();
        break;
      case 'arrow':
        drawArrow(ctx, startPos.x, startPos.y, x, y);
        break;
      case 'rect':
        ctx.beginPath();
        ctx.rect(startPos.x, startPos.y, x - startPos.x, y - startPos.y);
        ctx.stroke();
        break;
      case 'circle':
        ctx.beginPath();
        const radius = Math.sqrt(Math.pow(x - startPos.x, 2) + Math.pow(y - startPos.y, 2));
        ctx.arc(startPos.x, startPos.y, radius, 0, 2 * Math.PI);
        ctx.stroke();
        break;
      // 🌟 追加：三角形（ドラッグした領域の底辺と頂点を結ぶ）
      case 'triangle':
        ctx.beginPath();
        ctx.moveTo(startPos.x + (x - startPos.x) / 2, startPos.y); // 上部中央
        ctx.lineTo(x, y); // 右下
        ctx.lineTo(startPos.x, y); // 左下
        ctx.closePath();
        ctx.stroke();
        break;
      // 🌟 追加：バツ印（ドラッグした領域の対角線を結ぶ）
      case 'cross':
        ctx.beginPath();
        ctx.moveTo(startPos.x, startPos.y);
        ctx.lineTo(x, y);
        ctx.moveTo(x, startPos.y);
        ctx.lineTo(startPos.x, y);
        ctx.stroke();
        break;
    }
  };

  const handlePointerUp = () => {
    if (!isDrawing || !ctx || !canvasRef.current) return;
    setIsDrawing(false);
    if (mode === 'pen') ctx.closePath();
    saveHistoryState(ctx, canvasRef.current);
  };

  const drawArrow = (context: CanvasRenderingContext2D, fromX: number, fromY: number, toX: number, toY: number) => {
    const headlen = 15 + lineWidth;
    const dx = toX - fromX;
    const dy = toY - fromY;
    const angle = Math.atan2(dy, dx);
    context.beginPath();
    context.moveTo(fromX, fromY);
    context.lineTo(toX, toY);
    context.stroke();
    context.beginPath();
    context.moveTo(toX, toY);
    context.lineTo(toX - headlen * Math.cos(angle - Math.PI / 6), toY - headlen * Math.sin(angle - Math.PI / 6));
    context.lineTo(toX - headlen * Math.cos(angle + Math.PI / 6), toY - headlen * Math.sin(angle + Math.PI / 6));
    context.fill();
  };

  const handleStampPointerDown = (e: any) => {
    e.stopPropagation();
    setIsDraggingStamp(true);
  };
  const handleStampPointerMove = (e: any) => {
    if (!isDraggingStamp || !activeStamp) return;
    e.preventDefault();
    const { x, y } = getCoords(e);
    setActiveStamp({ ...activeStamp, x, y });
  };
  const handleStampPointerUp = () => {
    setIsDraggingStamp(false);
  };

  const commitStamp = () => {
    if (!activeStamp || !ctx || !canvasRef.current) return;
    
    // 文字の太さとスタイルを設定（文字スタンプの場合は太字に）
    const isTextStamp = activeStamp.text.length > 2;
    ctx.font = isTextStamp ? `bold ${activeStamp.size}px sans-serif` : `${activeStamp.size}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    
    // 文字スタンプの場合は、背景を少し白くして目立たせる（オプション）
    if (isTextStamp) {
      ctx.strokeStyle = 'white';
      ctx.lineWidth = activeStamp.size / 10;
      ctx.strokeText(activeStamp.text, activeStamp.x, activeStamp.y);
    }
    
    ctx.fillText(activeStamp.text, activeStamp.x, activeStamp.y);
    saveHistoryState(ctx, canvasRef.current);
    setActiveStamp(null);
  };

  const handleSave = () => {
    if (canvasRef.current) {
      onSave(canvasRef.current.toDataURL('image/png'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-gray-900 text-white flex flex-col">
      <div className="p-3 bg-gray-800 flex flex-wrap items-center gap-3 shadow-md z-10">
        <button onClick={onCancel} className="px-3 py-1 bg-gray-700 rounded text-sm hover:bg-gray-600">✕ 閉じる</button>
        <div className="w-px h-6 bg-gray-600 mx-1"></div>
        <button onClick={undo} disabled={history.length <= 1} className="px-3 py-1 bg-gray-700 rounded text-sm hover:bg-gray-600 disabled:opacity-50">↩️ 戻す</button>
        <div className="w-px h-6 bg-gray-600 mx-1"></div>
        
        <div className="flex items-center gap-2 text-sm bg-gray-700 px-2 py-1 rounded">
          <span>🔍 ズーム:</span>
          <input type="range" min="0.5" max="3" step="0.1" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-24" />
          <span className="w-8 text-right">{Math.round(zoom * 100)}%</span>
        </div>

        <div className="flex-grow"></div>
        <button onClick={handleSave} className="px-4 py-1.5 bg-blue-600 text-white font-bold rounded shadow hover:bg-blue-500">✅ 確定</button>
      </div>

      <div className="p-3 bg-gray-800 flex flex-wrap items-center gap-3 border-t border-gray-700 z-10">
        <select value={mode} onChange={(e: any) => setMode(e.target.value)} className="bg-gray-700 text-sm px-2 py-1.5 rounded outline-none cursor-pointer">
          <option value="pen">✏️ ペン</option>
          <option value="line">📏 直線・斜線</option>
          <option value="arrow">↗️ 矢印</option>
          <option value="rect">🔲 四角形</option>
          <option value="circle">⭕ 丸</option>
          {/* 🌟 描画ツール追加 */}
          <option value="triangle">🔺 三角形</option>
          <option value="cross">❌ バツ</option>
          <option value="stamp">💮 スタンプ配置</option>
        </select>

        {mode === 'stamp' ? (
          <select value={stampText} onChange={(e) => setStampText(e.target.value)} className="bg-gray-700 text-sm px-2 py-1.5 rounded outline-none cursor-pointer max-w-[150px]">
            {STAMP_GROUPS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
              </optgroup>
            ))}
          </select>
        ) : (
          <div className="flex items-center gap-2 bg-gray-700 px-2 py-1 rounded">
            <span>太さ:</span>
            <input type="range" min="1" max="20" value={lineWidth} onChange={(e) => setLineWidth(Number(e.target.value))} className="w-20" />
          </div>
        )}

        <div className="flex gap-2">
          {['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#000000', '#ffffff'].map(c => (
            <button key={c} onClick={() => setColor(c)} className={`w-7 h-7 rounded-full border-2 ${color === c ? 'border-white' : 'border-transparent'}`} style={{ backgroundColor: c }} />
          ))}
        </div>
      </div>

      {activeStamp && (
        <div className="absolute top-32 left-1/2 -translate-x-1/2 bg-blue-600 text-white p-3 rounded-xl shadow-xl flex items-center gap-4 z-20 animate-bounce">
          <div className="flex flex-col items-center">
            <span className="text-xs mb-1 font-bold">サイズ調整</span>
            <input type="range" min="20" max="200" value={activeStamp.size} onChange={(e) => setActiveStamp({...activeStamp, size: Number(e.target.value)})} className="w-32" />
          </div>
          <button onClick={commitStamp} className="px-4 py-2 bg-white text-blue-700 font-bold rounded shadow hover:bg-gray-100">焼き付ける</button>
          <button onClick={() => setActiveStamp(null)} className="px-3 py-2 bg-red-500 rounded shadow hover:bg-red-600">取消</button>
        </div>
      )}

      <div className="flex-grow overflow-auto bg-gray-900 flex items-center justify-center relative touch-none">
        <div 
          style={{ 
            position: 'relative', 
            transform: `scale(${zoom})`, 
            transformOrigin: 'center center',
            boxShadow: '0 0 20px rgba(0,0,0,0.5)'
          }}
        >
          <canvas
            ref={canvasRef}
            className={`bg-white touch-none ${mode === 'stamp' && !activeStamp ? 'cursor-crosshair' : 'cursor-default'}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
          />
          
          {activeStamp && (
            <div
              className="absolute select-none cursor-move font-bold"
              style={{
                left: activeStamp.x,
                top: activeStamp.y,
                transform: 'translate(-50%, -50%)',
                fontSize: `${activeStamp.size}px`,
                color: color,
                lineHeight: 1,
                touchAction: 'none',
                WebkitTextStroke: activeStamp.text.length > 2 ? '1px white' : 'none' // 文字の場合はフチ取り
              }}
              onPointerDown={handleStampPointerDown}
              onPointerMove={handleStampPointerMove}
              onPointerUp={handleStampPointerUp}
              onPointerLeave={handleStampPointerUp}
            >
              {activeStamp.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}