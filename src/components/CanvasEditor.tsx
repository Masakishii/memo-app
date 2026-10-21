'use client';

import { useState, useRef, useEffect } from 'react';

// 🌟 現場専用の精密ベクターイラスト（文字スタンプを完全撤廃）
const CUSTOM_ICONS: Record<string, { label: string; svg: string }> = {
  cone: {
    label: 'カラーコーン',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <ellipse cx="50" cy="88" rx="42" ry="9" fill="#1e293b"/>
      <polygon points="50,10 24,84 76,84" fill="#f97316"/>
      <polygon points="50,10 40,40 60,40" fill="#f97316"/>
      <polygon points="40,40 33,60 67,60 60,40" fill="#ffffff"/>
      <polygon points="30,70 26,82 74,82 70,70" fill="#ffffff"/>
    </svg>`,
  },
  abarrier: {
    label: 'Aバリ',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80">
      <line x1="20" y1="75" x2="35" y2="20" stroke="#f59e0b" stroke-width="6" stroke-linecap="round"/>
      <line x1="80" y1="75" x2="65" y2="20" stroke="#f59e0b" stroke-width="6" stroke-linecap="round"/>
      <line x1="23" y1="58" x2="77" y2="58" stroke="#1e293b" stroke-width="3"/>
      <defs>
        <pattern id="stripes" width="16" height="16" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="16" stroke="#1e293b" stroke-width="8" />
          <line x1="8" y1="0" x2="8" y2="16" stroke="#facc15" stroke-width="8" />
        </pattern>
      </defs>
      <rect x="10" y="22" width="80" height="18" rx="2" fill="url(#stripes)" stroke="#1e293b" stroke-width="1.5"/>
    </svg>`,
  },
  pipe: {
    label: '単管パイプ',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40">
      <defs>
        <linearGradient id="pipeGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#94a3b8"/><stop offset="50%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#64748b"/>
        </linearGradient>
      </defs>
      <rect x="5" y="14" width="90" height="12" rx="3" fill="url(#pipeGrad)" stroke="#334155" stroke-width="1.5"/>
      <rect x="25" y="9" width="14" height="22" rx="2" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.5"/>
      <rect x="65" y="9" width="14" height="22" rx="2" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.5"/>
    </svg>`,
  },
  signal: {
    label: '信号機',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 100">
      <rect x="8" y="8" width="34" height="84" rx="10" fill="#1e293b" stroke="#475569" stroke-width="2"/>
      <path d="M12 25 A 13 13 0 0 1 38 25" fill="none" stroke="#0f172a" stroke-width="3"/>
      <circle cx="25" cy="27" r="8" fill="#ef4444"/>
      <path d="M12 50 A 13 13 0 0 1 38 50" fill="none" stroke="#0f172a" stroke-width="3"/>
      <circle cx="25" cy="52" r="8" fill="#eab308"/>
      <path d="M12 75 A 13 13 0 0 1 38 75" fill="none" stroke="#0f172a" stroke-width="3"/>
      <circle cx="25" cy="77" r="8" fill="#10b981"/>
    </svg>`,
  },
  pin: {
    label: 'ピンマーク',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 90">
      <path d="M30 85 C 30 85, 6 45, 6 28 A 24 24 0 0 1 54 28 C 54 45, 30 85, 30 85 Z" fill="#ef4444" stroke="#991b1b" stroke-width="2"/>
      <circle cx="30" cy="28" r="9" fill="#ffffff"/>
    </svg>`,
  },
};

// 🌟 Discordライクなカテゴリ別スタンプ群
const EMOJI_CATEGORIES = [
  {
    name: '現場・保安',
    items: [
      { type: 'icon', id: 'cone', label: 'コーン' },
      { type: 'icon', id: 'abarrier', label: 'Aバリ' },
      { type: 'icon', id: 'pipe', label: '単管' },
      { type: 'icon', id: 'signal', label: '信号' },
      { type: 'icon', id: 'pin', label: 'ピン' },
      { type: 'emoji', val: '🛑' }, { type: 'emoji', val: '⛔' }, { type: 'emoji', val: '🚧' },
      { type: 'emoji', val: '⚠️' }, { type: 'emoji', val: '🚷' }, { type: 'emoji', val: '👷' },
      { type: 'emoji', val: '🚗' }, { type: 'emoji', val: '🚚' }, { type: 'emoji', val: '🏗️' },
    ],
  },
  {
    name: '感情・キャラ',
    items: [
      { type: 'emoji', val: '😀' }, { type: 'emoji', val: '😎' }, { type: 'emoji', val: '🤔' },
      { type: 'emoji', val: '👀' }, { type: 'emoji', val: '👍' }, { type: 'emoji', val: '👎' },
      { type: 'emoji', val: '🔥' }, { type: 'emoji', val: '✨' }, { type: 'emoji', val: '🎉' },
      { type: 'emoji', val: '💯' }, { type: 'emoji', val: '🧍' }, { type: 'emoji', val: '🚶' },
    ],
  },
  {
    name: '自然・動物',
    items: [
      { type: 'emoji', val: '🐱' }, { type: 'emoji', val: '🦝' }, { type: 'emoji', val: '🦊' },
      { type: 'emoji', val: '🐶' }, { type: 'emoji', val: '🕊️' }, { type: 'emoji', val: '🌳' },
      { type: 'emoji', val: '🌿' }, { type: 'emoji', val: '🏞️' }, { type: 'emoji', val: '🛣️' },
      { type: 'emoji', val: '☀️' }, { type: 'emoji', val: '☁️' }, { type: 'emoji', val: '☔' },
      { type: 'emoji', val: '❄️' }, { type: 'emoji', val: '💨' },
    ],
  },
  {
    name: '記号・矢印',
    items: [
      { type: 'emoji', val: '⭕' }, { type: 'emoji', val: '❌' }, { type: 'emoji', val: '❓' },
      { type: 'emoji', val: '❗' }, { type: 'emoji', val: '🆗' }, { type: 'emoji', val: '➡️' },
      { type: 'emoji', val: '⬅️' }, { type: 'emoji', val: '⬆️' }, { type: 'emoji', val: '⬇️' },
      { type: 'emoji', val: '🔄' }, { type: 'emoji', val: '↔️' }, { type: 'emoji', val: '①' },
      { type: 'emoji', val: '②' }, { type: 'emoji', val: '③' },
    ],
  },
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
  const [mode, setMode] = useState<
    'pen' | 'line' | 'arrow' | 'rect' | 'circle' | 'triangle' | 'cross' | 'cloud' | 'hatch' | 'stamp'
  >('pen');
  const [hatchType, setHatchType] = useState<'diagonal' | 'cross' | 'dots'>('diagonal');
  const [color, setColor] = useState('#ef4444');
  const [lineWidth, setLineWidth] = useState(3);

  // 選択中スタンプ情報
  const [selectedStamp, setSelectedStamp] = useState<{ type: 'emoji' | 'icon'; val: string }>({
    type: 'icon',
    val: 'cone',
  });
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [activeCategory, setActiveCategory] = useState(0);

  const [history, setHistory] = useState<ImageData[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });

  // 仮配置スタンプ
  const [activeStamp, setActiveStamp] = useState<{
    type: 'emoji' | 'icon';
    val: string;
    x: number;
    y: number;
    size: number;
  } | null>(null);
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
      y: (clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  // ☁️ 雲マーク（改訂雲）の描画ロジック
  const drawCloud = (context: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    const w = maxX - minX;
    const h = maxY - minY;
    if (w < 15 || h < 15) return;

    const step = 22;
    const stepsX = Math.max(1, Math.round(w / step));
    const stepX = w / stepsX;
    const stepsY = Math.max(1, Math.round(h / step));
    const stepY = h / stepsY;

    context.beginPath();
    // 上辺
    for (let i = 0; i < stepsX; i++) {
      const mx = minX + i * stepX + stepX / 2;
      context.arc(mx, minY, stepX / 1.7, Math.PI, 0, false);
    }
    // 右辺
    for (let i = 0; i < stepsY; i++) {
      const my = minY + i * stepY + stepY / 2;
      context.arc(maxX, my, stepY / 1.7, -Math.PI / 2, Math.PI / 2, false);
    }
    // 下辺
    for (let i = stepsX - 1; i >= 0; i--) {
      const mx = minX + i * stepX + stepX / 2;
      context.arc(mx, maxY, stepX / 1.7, 0, Math.PI, false);
    }
    // 左辺
    for (let i = stepsY - 1; i >= 0; i--) {
      const my = minY + i * stepY + stepY / 2;
      context.arc(minX, my, stepY / 1.7, Math.PI / 2, -Math.PI / 2, false);
    }
    context.stroke();
  };

  // 🏁 ハッチング（網掛け）の描画ロジック
  const drawHatching = (
    context: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    type: 'diagonal' | 'cross' | 'dots'
  ) => {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    const w = maxX - minX;
    const h = maxY - minY;
    if (w < 5 || h < 5) return;

    context.save();
    context.beginPath();
    context.rect(minX, minY, w, h);
    context.stroke();
    context.clip();

    context.beginPath();
    const spacing = 12;
    if (type === 'diagonal' || type === 'cross') {
      for (let x = minX - h; x < maxX + h; x += spacing) {
        context.moveTo(x, minY);
        context.lineTo(x + h, maxY);
      }
    }
    if (type === 'cross') {
      for (let x = minX - h; x < maxX + h; x += spacing) {
        context.moveTo(x + h, minY);
        context.lineTo(x, maxY);
      }
    }
    if (type === 'dots') {
      for (let x = minX + 6; x < maxX; x += spacing) {
        for (let y = minY + 6; y < maxY; y += spacing) {
          context.moveTo(x, y);
          context.arc(x, y, 1.5, 0, Math.PI * 2);
        }
      }
    }
    context.stroke();
    context.restore();
  };

  const handlePointerDown = (e: any) => {
    if (activeStamp) return;
    const { x, y } = getCoords(e);

    if (mode === 'stamp') {
      setActiveStamp({
        type: selectedStamp.type,
        val: selectedStamp.val,
        x,
        y,
        size: selectedStamp.type === 'icon' ? 70 : 50,
      });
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
      case 'triangle':
        ctx.beginPath();
        ctx.moveTo(startPos.x + (x - startPos.x) / 2, startPos.y);
        ctx.lineTo(x, y);
        ctx.lineTo(startPos.x, y);
        ctx.closePath();
        ctx.stroke();
        break;
      case 'cross':
        ctx.beginPath();
        ctx.moveTo(startPos.x, startPos.y);
        ctx.lineTo(x, y);
        ctx.moveTo(x, startPos.y);
        ctx.lineTo(startPos.x, y);
        ctx.stroke();
        break;
      case 'cloud':
        drawCloud(ctx, startPos.x, startPos.y, x, y);
        break;
      case 'hatch':
        drawHatching(ctx, startPos.x, startPos.y, x, y, hatchType);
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

  // スタンプの確定焼き付け
  const commitStamp = () => {
    if (!activeStamp || !ctx || !canvasRef.current) return;

    if (activeStamp.type === 'emoji') {
      ctx.font = `${activeStamp.size}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(activeStamp.val, activeStamp.x, activeStamp.y);
      saveHistoryState(ctx, canvasRef.current);
      setActiveStamp(null);
    } else {
      // SVG アイコンをキャンバスに描画
      const iconDef = CUSTOM_ICONS[activeStamp.val];
      if (!iconDef) return;
      const svgBlob = new Blob([iconDef.svg], { type: 'image/svg+xml;charset=utf-8' });
      const URL = window.URL || window.webkitURL || window;
      const blobURL = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = () => {
        const half = activeStamp.size / 2;
        ctx.drawImage(img, activeStamp.x - half, activeStamp.y - half, activeStamp.size, activeStamp.size);
        URL.revokeObjectURL(blobURL);
        saveHistoryState(ctx, canvasRef.current!);
        setActiveStamp(null);
      };
      img.src = blobURL;
    }
  };

  const handleSave = () => {
    if (canvasRef.current) onSave(canvasRef.current.toDataURL('image/png'));
  };

  return (
    <div className="fixed inset-0 z-50 bg-gray-950 text-white flex flex-col font-sans select-none">
      {/* ツールバー最上部 */}
      <div className="p-2.5 bg-gray-900 border-b border-gray-800 flex flex-wrap items-center gap-2.5 shadow-md">
        <button onClick={onCancel} className="px-3 py-1 bg-gray-800 rounded text-xs hover:bg-gray-700">✕ 閉じる</button>
        <button onClick={undo} disabled={history.length <= 1} className="px-3 py-1 bg-gray-800 rounded text-xs hover:bg-gray-700 disabled:opacity-40">↩️ 戻す</button>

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
            setMode(e.target.value);
            if (e.target.value === 'stamp') setShowEmojiPicker(true);
          }}
          className="bg-gray-800 text-xs px-2 py-1.5 rounded outline-none border border-gray-700"
        >
          <option value="pen">✏️ ペン</option>
          <option value="line">📏 直線</option>
          <option value="arrow">↗️ 矢印</option>
          <option value="rect">🔲 四角形</option>
          <option value="circle">⭕ 丸</option>
          <option value="triangle">🔺 三角形</option>
          <option value="cross">❌ バツ</option>
          <option value="cloud">☁️ 雲マーク（改訂雲）</option>
          <option value="hatch">🏁 ハッチング（網掛け）</option>
          <option value="stamp">💮 スタンプ・イラスト</option>
        </select>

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

        {mode !== 'stamp' && (
          <div className="flex items-center gap-1.5 bg-gray-800 px-2 py-1 rounded">
            <span>太さ:</span>
            <input type="range" min="1" max="18" value={lineWidth} onChange={(e) => setLineWidth(Number(e.target.value))} className="w-16" />
          </div>
        )}

        <div className="flex gap-1.5 ml-auto">
          {['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#000000', '#ffffff'].map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              className={`w-5 h-5 rounded-full border ${color === c ? 'border-white scale-110' : 'border-transparent'}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      {/* 🌟 Discord風のスタンプ・絵文字セレクターモーダル */}
      {showEmojiPicker && (
        <div className="absolute top-28 left-4 z-40 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl p-3 w-80 max-w-[90vw] animate-in fade-in">
          <div className="flex items-center justify-between border-b border-gray-800 pb-2 mb-2">
            <span className="text-xs font-bold text-gray-300">スタンプを選択</span>
            <button onClick={() => setShowEmojiPicker(false)} className="text-gray-400 hover:text-white text-xs">✕</button>
          </div>

          {/* カテゴリタブ */}
          <div className="flex gap-1 border-b border-gray-800 pb-1.5 mb-2 overflow-x-auto text-[11px]">
            {EMOJI_CATEGORIES.map((cat, idx) => (
              <button
                key={cat.name}
                onClick={() => setActiveCategory(idx)}
                className={`px-2 py-1 rounded whitespace-nowrap ${
                  activeCategory === idx ? 'bg-blue-600 text-white font-bold' : 'text-gray-400 hover:bg-gray-800'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* スタンプ一覧グリッド */}
          <div className="grid grid-cols-5 gap-2 max-h-56 overflow-y-auto p-1">
            {EMOJI_CATEGORIES[activeCategory].items.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (item.type === 'icon') {
                    setSelectedStamp({ type: 'icon', val: item.id! });
                  } else {
                    setSelectedStamp({ type: 'emoji', val: item.val! });
                  }
                  setShowEmojiPicker(false);
                  setMode('stamp');
                }}
                className="h-10 flex flex-col items-center justify-center p-1 rounded hover:bg-gray-800 transition border border-transparent hover:border-gray-700"
                title={item.type === 'icon' ? item.label : item.val}
              >
                {item.type === 'icon' ? (
                  <span className="w-6 h-6 inline-block" dangerouslySetInnerHTML={{ __html: CUSTOM_ICONS[item.id!]?.svg || '' }} />
                ) : (
                  <span className="text-xl">{item.val}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* スタンプサイズ調整・確定バー */}
      {activeStamp && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 bg-blue-600/95 text-white px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-3 z-30">
          <span className="text-xs font-bold">サイズ:</span>
          <input
            type="range"
            min="20"
            max="180"
            value={activeStamp.size}
            onChange={(e) => setActiveStamp({ ...activeStamp, size: Number(e.target.value) })}
            className="w-28"
          />
          <button onClick={commitStamp} className="px-3 py-1 bg-white text-blue-700 font-bold text-xs rounded shadow">
            確定
          </button>
          <button onClick={() => setActiveStamp(null)} className="px-2 py-1 bg-red-500 text-xs rounded hover:bg-red-600">
            取消
          </button>
        </div>
      )}

      {/* メイン描画キャンバス */}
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
            className={`bg-white touch-none ${mode === 'stamp' && !activeStamp ? 'cursor-crosshair' : 'cursor-default'}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
          />

          {/* 仮配置中のスタンプ（ドラッグで移動可能） */}
          {activeStamp && (
            <div
              className="absolute select-none cursor-move"
              style={{
                left: activeStamp.x,
                top: activeStamp.y,
                width: activeStamp.size,
                height: activeStamp.size,
                transform: 'translate(-50%, -50%)',
                touchAction: 'none',
              }}
              onPointerDown={(e) => { e.stopPropagation(); setIsDraggingStamp(true); }}
              onPointerMove={(e) => {
                if (!isDraggingStamp) return;
                const { x, y } = getCoords(e);
                setActiveStamp({ ...activeStamp, x, y });
              }}
              onPointerUp={() => setIsDraggingStamp(false)}
            >
              {activeStamp.type === 'icon' ? (
                <div
                  className="w-full h-full drop-shadow-md pointer-events-none"
                  dangerouslySetInnerHTML={{ __html: CUSTOM_ICONS[activeStamp.val]?.svg || '' }}
                />
              ) : (
                <div
                  className="w-full h-full flex items-center justify-center pointer-events-none drop-shadow-md"
                  style={{ fontSize: `${activeStamp.size * 0.8}px` }}
                >
                  {activeStamp.val}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}